import { TIME_SCALE_MATH, WIRE_LIMITS } from '@ui/tokens';
import { WireTelemetryRing } from '../wire.ring';
import type { BatchIntentInput, DagEnvelope, IntentHandler, IntentKind, RoutingTier, WireMiddleware, WireTraceRecord } from './wire.types';

export type TimerMap = Map<IntentKind, ReturnType<typeof setTimeout>>;

export function makeEnvelope<P>(kind: IntentKind, tier: RoutingTier, payload: P, origin: DagEnvelope['origin']): DagEnvelope<P> {
	const rand = Math.random().toString(36).slice(2, 7);
	return { id: `${Date.now().toString(36)}-${rand}`, kind, tier, origin, timestamp: Date.now(), payload };
}

export function scheduleEffect<S>(handler: IntentHandler<S, unknown>, nextState: S, envelope: DagEnvelope, pending: TimerMap): void {
	if (!handler.effect) return;
	if (handler.tier !== 'TIER_1_COALESCED_PERSIST') { void handler.effect(nextState, envelope); return; }
	const prev = pending.get(envelope.kind);
	if (prev) clearTimeout(prev);
	const timer = setTimeout(() => { pending.delete(envelope.kind); void handler.effect?.(nextState, envelope); }, WIRE_LIMITS.coalesceDebounceMs);
	pending.set(envelope.kind, timer);
}

export function recordTrace(ring: WireTelemetryRing, envelope: DagEnvelope, t0: number, ok: boolean, summary: string): readonly WireTraceRecord[] {
	const now = performance.now();
	const realDurationMs = Math.max(TIME_SCALE_MATH.minRealMs, Number((now - t0).toFixed(3)));
	ring.push({
		spine: 'CLIENT_DAG', envelopeId: envelope.id, kind: envelope.kind, tier: envelope.tier, origin: envelope.origin,
		stageMs: realDurationMs, realDurationMs, observedAtMs: Number(now.toFixed(3)), ok, summary, timestamp: envelope.timestamp
	});
	return ring.snapshot();
}

export function executeMiddlewareChain<S>(middlewares: readonly WireMiddleware<S>[], envelope: DagEnvelope, state: S, onTerminal: () => void): void {
	const step = (idx: number): void => {
		if (idx < middlewares.length) { middlewares[idx](envelope, state, () => step(idx + 1)); return; }
		onTerminal();
	};
	step(0);
}

export function runBatchReduction<S>(
	handlers: Map<IntentKind, IntentHandler<S, unknown>>,
	ring: WireTelemetryRing,
	pending: TimerMap,
	inputs: readonly BatchIntentInput[],
	initialState: S
): { nextState: S; applied: number; traces: readonly WireTraceRecord[]; envelopes: DagEnvelope[] } {
	const t0 = performance.now();
	let state = initialState;
	let applied = 0;
	const envelopes: DagEnvelope[] = [];
	let lastEnv: DagEnvelope | null = null;
	for (const item of inputs) {
		const handler = handlers.get(item.kind);
		if (!handler) continue;
		const env = makeEnvelope(item.kind, handler.tier, item.payload, item.origin ?? 'USER') as DagEnvelope;
		if (handler.validate && !handler.validate(state, env)) continue;
		state = handler.reduce(state, env);
		scheduleEffect(handler, state, env, pending);
		envelopes.push(env);
		lastEnv = env;
		applied += 1;
	}
	const traces = lastEnv
		? recordTrace(ring, lastEnv, t0, applied > 0, `BATCH(${applied}/${inputs.length}) ${lastEnv.kind}`)
		: ring.snapshot();
	return { nextState: state, applied, traces, envelopes };
}

export function createMicrotaskCoalescer(onFlush: (batch: readonly BatchIntentInput[]) => void) {
	const queued = new Map<string, BatchIntentInput>();
	let scheduled = false;
	const flush = (): void => {
		scheduled = false;
		if (queued.size === 0) return;
		const batch = [...queued.values()];
		queued.clear();
		onFlush(batch);
	};
	return {
		enqueue<P>(kind: IntentKind, payload: P, key = 'global', origin: DagEnvelope['origin'] = 'USER'): void {
			queued.set(`${kind}:${key}`, { kind, payload: payload as Record<string, unknown>, origin });
			if (!scheduled) { scheduled = true; queueMicrotask(flush); }
		},
		flush,
		clear(): void { queued.clear(); scheduled = false; }
	};
}

export function createFifoDispatchQueue(
	processEnvelope: (env: DagEnvelope) => boolean,
	runBatch: (envelopes: readonly BatchIntentInput[]) => number
) {
	let dispatching = false;
	const queue: DagEnvelope[] = [];
	const drainQueue = (initialSteps = 1): void => {
		let steps = initialSteps;
		while (queue.length > 0 && steps < WIRE_LIMITS.maxDispatchDepth) { processEnvelope(queue.shift()!); steps += 1; }
		queue.length = 0;
	};
	const enqueueOrRun = (env: DagEnvelope): boolean => {
		if (dispatching) { if (queue.length >= WIRE_LIMITS.maxDispatchDepth) return false; queue.push(env); return true; }
		dispatching = true;
		try { const ok = processEnvelope(env); drainQueue(1); return ok; } finally { dispatching = false; }
	};
	const dispatchBatch = (envelopes: readonly BatchIntentInput[]): number => {
		if (dispatching || envelopes.length === 0) return 0;
		dispatching = true;
		try { const applied = runBatch(envelopes); drainQueue(0); return applied; } finally { dispatching = false; }
	};
	return { enqueueOrRun, dispatchBatch, clear: () => { queue.length = 0; } };
}

export function createHeadlessWireBroker<S>(initialState: S) {
	let current = initialState; let traceList: readonly WireTraceRecord[] = [];
	const handlers = new Map<IntentKind, IntentHandler<S, unknown>>(); const middlewares: WireMiddleware<S>[] = [];
	const ring = new WireTelemetryRing(); const pending: TimerMap = new Map();
	const execOne = (env: DagEnvelope): boolean => {
		const h = handlers.get(env.kind);
		if (!h) return false;
		const t0 = performance.now();
		if (h.validate && !h.validate(current, env)) { traceList = recordTrace(ring, env, t0, false, 'Validation rejected'); return false; }
		current = h.reduce(current, env);
		traceList = recordTrace(ring, env, t0, true, h.summarize ? h.summarize(env) : env.kind);
		scheduleEffect(h, current, env, pending);
		return true;
	};
	const runEnv = (env: DagEnvelope): boolean => { let ok = false; executeMiddlewareChain(middlewares, env, current, () => { ok = execOne(env); }); return ok; };
	const runner = createFifoDispatchQueue(runEnv, (inputs) => { const res = runBatchReduction(handlers, ring, pending, inputs, current); current = res.nextState; traceList = res.traces; return res.applied; });
	const coalescer = createMicrotaskCoalescer((batch) => { runner.dispatchBatch(batch); });
	return {
		get state(): S { return current; }, get traces(): readonly WireTraceRecord[] { return traceList; },
		register<P>(kind: IntentKind, h: IntentHandler<S, P>): void { handlers.set(kind, h as IntentHandler<S, unknown>); },
		use(mw: WireMiddleware<S>): void { middlewares.push(mw); }, patchState(updater: (prev: S) => S): void { current = updater(current); },
		dispatch<P>(kind: IntentKind, payload: P, origin: DagEnvelope['origin'] = 'USER'): boolean { return runner.enqueueOrRun(makeEnvelope(kind, handlers.get(kind)?.tier ?? 'TIER_0_LOCAL_UI', payload, origin) as DagEnvelope); },
		dispatchBatch: runner.dispatchBatch, enqueueCoalescedIntent: coalescer.enqueue, flushCoalesced: coalescer.flush,
		ingestServerTraces(records: readonly WireTraceRecord[]): void { ring.mergeExternal(records); traceList = ring.snapshot(); },
		clearTraces(): void { ring.clear(); traceList = []; }, notifyTokenRotated(): void {}, isWithinRefreshGrace(): boolean { return false; },
		destroy(): void { runner.clear(); coalescer.clear(); for (const t of pending.values()) clearTimeout(t); pending.clear(); }
	};
}

