# Chapter 1: Architecture & Humble Views

`@chronos-ui/svelte` (`v0.1.3`, MIT License) enforces a strict firewall between presentation components and host application state. Presentation components receive reactive Svelte 5 rune props and emit typed `DagEnvelope` intents through `createUiWireBroker`, which drains re-entrant middleware/effect dispatches via a bounded FIFO queue.

## Discipline Matrix

- **Bounded Contexts:** `packages/chronos-ui/` carries `0` runtime dependencies, exposes granular library barrels (`./tokens`, `./wire`, `./machines`, `./motion`, `./input`, `./graph`, `./atoms`, `./molecules`, `./organisms`, `./modals`, `./hud`, `./assistant`, `./canvas`, `./cursor`) plus `.`, `./manifest`, and `./styles.css`, and never imports from `studio/`.
- **Humble Views:** `.svelte` files perform zero `fetch()`, storage writes, or domain calculations, and zero `<svelte:component>` legacy syntax.
- **SVG-Native 5-State Cornered Controls & Shortcuts:** `UiVectorBorder` renders `inactive`, `hover`, `active`, `focus-visible`, and `disabled` states exclusively inside parametric SVG contours (`0px` rectangular CSS borders/outlines), while `shortcuts.registry.ts` binds 13 zero-collision chords (`Ctrl/Cmd+K` Global Search, `Ctrl/Cmd+Shift+H` Studio HUD).
- **21-State Frameless Silhouettes:** `cursor.silhouettes.ts` synthesizes clean `32×32` concrete-hex CSS UI Level 4 cursors across 4 curated packs with calibrated hotspots and live polarity recoloring.
- **IndexedDB History & Zero-Blackout Staged Motion:** Permanent disabled-aware `[ Undo ]` / `[ Redo ]` controls persist in browser IndexedDB (`default: 5`, `max: 128`); modals run a 4-phase `OPENING -> OPEN -> CLOSING -> CLOSED` FSM; Studio HUD reveals `TOP_CENTER` immediately at `0ms` followed by remaining perimeter zones (`250ms` ASC first run, immediate synchronous reveal on return visits).
- **Unified Fold-Overlay & Caps:** `createFoldOverlayMachine` drives `UiEdgeDrawer` and `UiAssistantDock` as `OVERLAY_HOVER` panels ($0\text{px}$ canvas shrinkage). Functions stay at $\le 42\text{ LoC}$, code files at $\le 150\text{ LoC}$, docs at $\le 100\text{ LoC}$, and folders strictly $< 10$ files (`100%` `index.ts` barrels).
