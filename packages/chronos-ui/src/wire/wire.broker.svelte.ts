import { createMultiTabChannel } from './wire.channel';
import { createFifoDispatchQueue, createMicrotaskCoalescer, executeMiddlewareChain, makeEnvelope, recordTrace, runBatchReduction, scheduleEffect, type BatchIntentInput, type DagEnvelope, type IntentHandler, type IntentKind, type TimerMap, type WireMiddleware, type WireTraceRecord } from './core';
import { WireTelemetryRing } from './wire.ring';

export interface UiWireBroker<S> {
	readonly state: S;
	readonly traces: readonly WireTraceRecord[];
	register: <P = Record<string, unknown>>(kind: IntentKind, handler: IntentHandler<S, P>) => void;
	use: (mw: WireMiddleware<S>) => void;
	dispatch: <P = Record<string, unknown>>(kind: IntentKind, payload: P, origin?: DagEnvelope['origin']) => boolean;
	dispatchBatch: (envelopes: readonly BatchIntentInput[]) => number;
	enqueueCoalescedIntent: <P = Record<string, unknown>>(kind: IntentKind, payload: P, key?: string, origin?: DagEnvelope['origin']) => void;
	patchState: (updater: (prev: S) => S) => void;
	ingestServerTraces: (records: readonly WireTraceRecord[]) => void;
	clearTraces: () => void;
	notifyTokenRotated: () => void;
	isWithinRefreshGrace: () => boolean;
	destroy: () => void;
}

function runHandlerStage<S>(
	handlers: Map<IntentKind, IntentHandler<S, unknown>>, ring: WireTelemetryRing, pending: TimerMap,
	envelope: DagEnvelope, getState: () => S, commit: (nextState: S, traces: readonly WireTraceRecord[]) => void
): boolean {
	const handler = handlers.get(envelope.kind);
	if (!handler) return false;
	const t0 = performance.now();
	const prev = getState();
	if (handler.validate && !handler.validate(prev, envelope)) { commit(prev, recordTrace(ring, envelope, t0, false, 'Validation rejected')); return false; }
	const nextState = handler.reduce(prev, envelope);
	const note = handler.summarize ? handler.summarize(envelope) : envelope.kind;
	commit(nextState, recordTrace(ring, envelope, t0, true, note));
	scheduleEffect(handler, nextState, envelope, pending);
	return true;
}

export function createUiWireBroker<S>(initialState: S, channelName = 'chronos-ui-wire'): UiWireBroker<S> {
	let current = $state.raw<S>(initialState); let traceList = $state.raw<readonly WireTraceRecord[]>([]);
	const handlers = new Map<IntentKind, IntentHandler<S, unknown>>(); const middlewares: WireMiddleware<S>[] = [];
	const ring = new WireTelemetryRing(); const pending: TimerMap = new Map();
	const execute = (env: DagEnvelope): boolean => runHandlerStage(handlers, ring, pending, env, () => current, (s, t) => { current = s; traceList = t; });
	const channel = createMultiTabChannel(channelName, execute);
	const processEnvelope = (env: DagEnvelope): boolean => {
		let ok = false; executeMiddlewareChain(middlewares, env, current, () => { ok = execute(env); });
		if (ok && env.tier !== 'TIER_0_LOCAL_UI') channel.postIntent(env);
		return ok;
	};
	const runner = createFifoDispatchQueue(processEnvelope, (envelopes) => {
		const res = runBatchReduction(handlers, ring, pending, envelopes, current);
		current = res.nextState; traceList = res.traces;
		for (const env of res.envelopes) if (env.tier !== 'TIER_0_LOCAL_UI') channel.postIntent(env);
		return res.applied;
	});
	const coalescer = createMicrotaskCoalescer((batch) => { runner.dispatchBatch(batch); });
	return {
		get state(): S { return current; }, get traces(): readonly WireTraceRecord[] { return traceList; },
		register<P>(kind: IntentKind, h: IntentHandler<S, P>): void { handlers.set(kind, h as IntentHandler<S, unknown>); },
		use(mw: WireMiddleware<S>): void { middlewares.push(mw); },
		patchState(updater: (prev: S) => S): void { current = updater(current); },
		dispatch<P>(kind: IntentKind, payload: P, origin: DagEnvelope['origin'] = 'USER'): boolean {
			const env = makeEnvelope(kind, handlers.get(kind)?.tier ?? 'TIER_0_LOCAL_UI', payload, origin) as DagEnvelope;
			return runner.enqueueOrRun(env);
		},
		dispatchBatch: runner.dispatchBatch, enqueueCoalescedIntent: coalescer.enqueue,
		ingestServerTraces(records: readonly WireTraceRecord[]): void { ring.mergeExternal(records); traceList = ring.snapshot(); },
		clearTraces(): void { ring.clear(); traceList = []; },
		notifyTokenRotated(): void { channel.notifyTokenRotated(Date.now()); },
		isWithinRefreshGrace(): boolean { return channel.isWithinRefreshGrace(); },
		destroy(): void { runner.clear(); coalescer.clear(); for (const timer of pending.values()) clearTimeout(timer); pending.clear(); channel.destroy(); }
	};
}

