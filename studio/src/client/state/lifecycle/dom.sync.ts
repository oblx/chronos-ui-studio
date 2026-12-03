import {
	applyAccessibilityPrefs, applyControlConfigToRoot, applyCursorPackToDocument, applySafeCorridorCssVars,
	applyStudioDefaults, applyThemeToRoot, BUILTIN_CURSOR_PACKS, clampHistoryLimit, computeSafeCorridorFromRects,
	DEFAULT_CONTROL_CONFIG, DEFAULT_VIEWPORT, findThemePack, measureActivePerimeterRects,
	resetActiveStudioDefaults, resetCursorPackOnDocument, resolveThemeCursorPalette, ROOT_FONT_PX,
	setActiveStudioDefaults, type StudioDefaultsConfig, type ThemePack, type UiNodeTree, type UiProjectDefinition
} from '@chronos-ui/svelte';
import { historyIdbStore } from '@studio/lib/history.idb';
import type { StudioState } from '../studio.types';
import { apiPatchProjectStudioDefaults } from './lifecycle.api';

export function resolveRootFontPx(): number {
	return typeof window !== 'undefined'
		? (parseFloat(getComputedStyle(document.documentElement).fontSize) || ROOT_FONT_PX)
		: ROOT_FONT_PX;
}

export function resolveActiveProject(s: StudioState): UiProjectDefinition | undefined {
	return s.projects.find((p) => p.id === s.activeProjectId) ?? s.projects[0];
}

export function resolveActiveTheme(s: StudioState): ThemePack {
	return s.themes.find((t) => t.id === s.activeThemeId) ?? findThemePack(s.activeThemeId);
}

export function pushUndoSnapshot(s: StudioState, prevNodes: UiNodeTree): Pick<StudioState, 'undoStack' | 'redoStack'> {
	const cap = clampHistoryLimit(s.studioDefaults.historyLimit);
	return { undoStack: [...s.undoStack, prevNodes].slice(-cap), redoStack: [] };
}

export function replaceActiveProjectNodes(
	s: StudioState,
	nextNodes: UiNodeTree,
	pushUndo = true,
	extraProjectPatch?: Partial<UiProjectDefinition>
): StudioState {
	const cur = resolveActiveProject(s);
	if (!cur) return s;
	return {
		...s,
		projectPersistence: { ...s.projectPersistence, isDirty: true, status: 'DIRTY' },
		...(pushUndo ? pushUndoSnapshot(s, cur.nodes) : {}),
		projects: s.projects.map((p) => (p.id === cur.id ? { ...p, ...extraProjectPatch, nodes: nextNodes, updatedAt: Date.now() } : p))
	};
}

export function applyStudioDefaultsState(s: StudioState, next: StudioDefaultsConfig): StudioState {
	return {
		...s,
		studioDefaults: next,
		accessibility: { ...s.accessibility, cornerRadiusRem: next.baseCornerCutRem },
		globalEmbellishmentConfig: { offsetRem: next.ornamentOffsetRem, amplitudeRem: next.ornamentDriftAmpRem, periodMs: next.ornamentPeriodMs },
		projects: s.projects.map((p) => (p.id === s.activeProjectId ? { ...p, cornerRadiusRem: next.baseCornerCutRem, studioDefaults: next } : p)),
		projectPersistence: { ...s.projectPersistence, autoSave: next.autoSaveMode !== 'OFF', isDirty: true, status: 'DIRTY' }
	};
}

export function commitStudioDefaultsEffect(s: StudioState, opts: { reset?: boolean; syncCursor?: boolean; persist?: boolean } = {}): void {
	if (opts.reset) resetActiveStudioDefaults();
	else setActiveStudioDefaults(s.studioDefaults);
	applyStudioDefaults(s.studioDefaults);
	applyControlConfigToRoot(s.studioDefaults.controlConfig ?? DEFAULT_CONTROL_CONFIG);
	applyAccessibilityPrefs(s.accessibility);
	if (opts.syncCursor !== false) syncThemeAndCursor(s);
	if (opts.persist !== false && typeof window !== 'undefined') void apiPatchProjectStudioDefaults(s.activeProjectId, s.studioDefaults);
}

export function persistActiveHistory(s: StudioState): void {
	if (typeof window === 'undefined') return;
	const proj = resolveActiveProject(s);
	if (!proj) return;
	const historyLimit = clampHistoryLimit(s.studioDefaults.historyLimit);
	void historyIdbStore.save(proj.id, { undoStack: s.undoStack, redoStack: s.redoStack, historyLimit });
}

export function syncThemeAndCursor(s: StudioState, resetIfNull = false): void {
	const theme = resolveActiveTheme(s);
	applyThemeToRoot(theme);
	if (s.activeCursorPackId !== null) {
		const pack = s.cursorPacks.find((c) => c.uuid === s.activeCursorPackId || c.slug === s.activeCursorPackId) ?? BUILTIN_CURSOR_PACKS[0];
		applyCursorPackToDocument(pack, { ...resolveThemeCursorPalette(theme), dragTargetFrames: s.studioDefaults.cursorDragTargetFrames ?? true });
	} else if (resetIfNull) {
		resetCursorPackOnDocument();
	}
}

export function syncCorridorForState(s: StudioState): void {
	const w = typeof window !== 'undefined' ? window.innerWidth : DEFAULT_VIEWPORT.width;
	const h = typeof window !== 'undefined' ? window.innerHeight : DEFAULT_VIEWPORT.height;
	applySafeCorridorCssVars(computeSafeCorridorFromRects(w, h, s.studioChromeVisible, measureActivePerimeterRects(), resolveRootFontPx(), {
		leftOpen: s.leftDrawer.open,
		leftFloating: s.leftDrawer.floating,
		rightOpen: s.rightDrawer.open,
		rightFloating: s.rightDrawer.floating,
		assistantExpanded: false
	}));
}
