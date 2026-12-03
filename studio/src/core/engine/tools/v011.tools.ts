import {
	GRAPH_EDGE_ROUTINGS, HISTORY_LIMIT_BOUNDS, HUD_STAGGER_BOUNDS, SEARCH_CATEGORY_IDS,
	STUDIO_KNOB_BOUNDS, TOOLTIP_LEVEL_BOUNDS, WIRE_TIME_SCALE_CURVES
} from '@chronos-ui/svelte';
import { CAPABILITY_BITS } from '@studio/config';
import type { StudioToolDescriptor } from '../tool.registry';

const RO = { readOnlyHint: true, idempotentHint: true, destructiveHint: false } as const;
const IDEM = { readOnlyHint: false, idempotentHint: true, destructiveHint: false } as const;
const MUT = { readOnlyHint: false, idempotentHint: false, destructiveHint: false } as const;

export const V011_TOOL_DESCRIPTORS: readonly StudioToolDescriptor[] = [
	{
		name: 'ui_configure_controls',
		description: 'Configure global or per-surface button and form control visual tokens.',
		humanTitle: 'Configure Controls',
		plainDescription: 'Customize button density, variant, hover feedback, and form styling.',
		category: 'CUSTOMIZE',
		icon: 'settings',
		intentKind: 'UI_SET_CONTROL_CONFIG',
		requiredCapabilityBit: CAPABILITY_BITS.WRITE_THEMES,
		inputSchema: { type: 'object', properties: { projectId: { type: 'string' }, buttonConfig: { type: 'object' }, formConfig: { type: 'object' } } },
		outputSchema: { type: 'object', properties: { controlConfig: { type: 'object' }, project: { type: 'object' } } },
		annotations: IDEM
	},
	{
		name: 'ui_set_history_limit',
		description: `Configure IndexedDB-backed Undo/Redo ring depth (default ${HISTORY_LIMIT_BOUNDS.defaultLimit}, bounded ${HISTORY_LIMIT_BOUNDS.minLimit}..${HISTORY_LIMIT_BOUNDS.maxLimit}).`,
		humanTitle: 'Set History Limit',
		plainDescription: 'Set how many undoable workspace revisions remain in browser IndexedDB.',
		category: 'CUSTOMIZE',
		icon: 'reset',
		intentKind: 'UI_SET_HISTORY_LIMIT',
		requiredCapabilityBit: CAPABILITY_BITS.WRITE_BLUEPRINTS,
		inputSchema: { type: 'object', properties: { projectId: { type: 'string' }, limit: { type: 'number', minimum: HISTORY_LIMIT_BOUNDS.minLimit, maximum: HISTORY_LIMIT_BOUNDS.maxLimit } }, required: ['limit'] },
		outputSchema: { type: 'object', properties: { historyLimit: { type: 'number' }, project: { type: 'object' } } },
		annotations: IDEM
	},
	{
		name: 'ui_undo',
		description: 'Step backward one revision in the workspace undo ring.',
		humanTitle: 'Undo Change',
		plainDescription: 'Revert the latest canvas edit cleanly without losing redo history.',
		category: 'BUILD',
		icon: 'reset',
		intentKind: 'UI_UNDO_REVISION',
		requiredCapabilityBit: CAPABILITY_BITS.WRITE_BLUEPRINTS,
		inputSchema: { type: 'object', properties: { projectId: { type: 'string' } } },
		outputSchema: { type: 'object', properties: { dispatched: { type: 'boolean' } } },
		annotations: MUT
	},
	{
		name: 'ui_redo',
		description: 'Step forward one revision in the workspace redo ring.',
		humanTitle: 'Redo Change',
		plainDescription: 'Re-apply the most recently undone canvas edit.',
		category: 'BUILD',
		icon: 'reset',
		intentKind: 'UI_REDO_REVISION',
		requiredCapabilityBit: CAPABILITY_BITS.WRITE_BLUEPRINTS,
		inputSchema: { type: 'object', properties: { projectId: { type: 'string' } } },
		outputSchema: { type: 'object', properties: { dispatched: { type: 'boolean' } } },
		annotations: MUT
	},
	{
		name: 'ui_replay_hud_sequence',
		description: `Replay the sequential ${HUD_STAGGER_BOUNDS.defaultMs}ms ASC Studio HUD perimeter reveal choreography.`,
		humanTitle: 'Replay HUD Sequence',
		plainDescription: 'Re-run the staged perimeter reveal sequence across all HUD zones.',
		category: 'CUSTOMIZE',
		icon: 'star',
		intentKind: 'UI_REPLAY_HUD_SEQUENCE',
		requiredCapabilityBit: CAPABILITY_BITS.READ_BLUEPRINTS,
		inputSchema: { type: 'object', properties: { intervalMs: { type: 'number', minimum: HUD_STAGGER_BOUNDS.minMs, maximum: HUD_STAGGER_BOUNDS.maxMs } } },
		outputSchema: { type: 'object', properties: { replayed: { type: 'boolean' }, intervalMs: { type: 'number' } } },
		annotations: IDEM
	},
	{
		name: 'ui_set_tooltip_info_level',
		description: `Set global tooltip detail priority filter threshold (${TOOLTIP_LEVEL_BOUNDS.minLevel} Silent .. ${TOOLTIP_LEVEL_BOUNDS.maxLevel} Verbose).`,
		humanTitle: 'Set Tooltip Detail',
		plainDescription: 'Control how much contextual guidance tooltips show across controls.',
		category: 'CUSTOMIZE',
		icon: 'help',
		intentKind: 'UI_SET_TOOLTIP_INFO_LEVEL',
		requiredCapabilityBit: CAPABILITY_BITS.WRITE_THEMES,
		inputSchema: { type: 'object', properties: { projectId: { type: 'string' }, infoLevel: { type: 'number', minimum: TOOLTIP_LEVEL_BOUNDS.minLevel, maximum: TOOLTIP_LEVEL_BOUNDS.maxLevel } }, required: ['infoLevel'] },
		outputSchema: { type: 'object', properties: { tooltipInfoLevel: { type: 'number' }, tier: { type: 'string' } } },
		annotations: IDEM
	},
	{
		name: 'ui_configure_graph',
		description: 'Configure UiEventGraph edge routing, packet size, and optional node overrides.',
		humanTitle: 'Configure Event Graph',
		plainDescription: `Switch live event graph routing (${GRAPH_EDGE_ROUTINGS.join(', ')}) and packet diameter.`,
		category: 'CUSTOMIZE',
		icon: 'wire',
		intentKind: 'UI_CONFIGURE_GRAPH',
		requiredCapabilityBit: CAPABILITY_BITS.WRITE_BLUEPRINTS,
		inputSchema: { type: 'object', properties: { projectId: { type: 'string' }, nodeId: { type: 'string' }, routing: { type: 'string', enum: [...GRAPH_EDGE_ROUTINGS] }, packetSizePx: { type: 'number', minimum: STUDIO_KNOB_BOUNDS.graphPacketSizeMin, maximum: STUDIO_KNOB_BOUNDS.graphPacketSizeMax } } },
		outputSchema: { type: 'object', properties: { graphRouting: { type: 'string' }, graphPacketSizePx: { type: 'number' } } },
		annotations: IDEM
	},
	{
		name: 'ui_set_wire_timescale',
		description: `Configure Human Time-Scale slow-motion multiplier (${STUDIO_KNOB_BOUNDS.wireTimeScaleMin}x..${STUDIO_KNOB_BOUNDS.wireTimeScaleMax}x) and curve (${WIRE_TIME_SCALE_CURVES.join(' | ')}).`,
		humanTitle: 'Set Wire Time-Scale',
		plainDescription: 'Scale real microsecond wire durations into human-visible signal packets.',
		category: 'CUSTOMIZE',
		icon: 'wire',
		intentKind: 'UI_SET_WIRE_TIMESCALE',
		requiredCapabilityBit: CAPABILITY_BITS.WRITE_THEMES,
		inputSchema: { type: 'object', properties: { projectId: { type: 'string' }, multiplier: { type: 'number', minimum: STUDIO_KNOB_BOUNDS.wireTimeScaleMin, maximum: STUDIO_KNOB_BOUNDS.wireTimeScaleMax }, curve: { type: 'string', enum: [...WIRE_TIME_SCALE_CURVES] } } },
		outputSchema: { type: 'object', properties: { wireTimeScaleMultiplier: { type: 'number' }, wireTimeScaleCurve: { type: 'string' } } },
		annotations: IDEM
	},
	{
		name: 'ui_list_shortcuts',
		description: 'Return canonical keyboard shortcuts, effective overrides, and collision validation.',
		humanTitle: 'List Keyboard Shortcuts',
		plainDescription: 'Inspect all registered keyboard bindings and any custom project chord overrides.',
		category: 'CUSTOMIZE',
		icon: 'help',
		intentKind: 'UI_REBIND_SHORTCUT',
		requiredCapabilityBit: CAPABILITY_BITS.READ_BLUEPRINTS,
		inputSchema: { type: 'object', properties: { projectId: { type: 'string' } } },
		outputSchema: { type: 'object', properties: { canonicalShortcuts: { type: 'array' }, effectiveShortcuts: { type: 'array' }, validation: { type: 'object' } } },
		annotations: RO
	},
	{
		name: 'ui_open_global_search',
		description: 'Open the Ctrl/Cmd+K Global Search & Command Palette modal with an optional query or category.',
		humanTitle: 'Open Global Search Palette',
		plainDescription: 'Launch the unified search palette filtered by query or category.',
		category: 'CUSTOMIZE',
		icon: 'spotlight',
		intentKind: 'UI_OPEN_MODAL',
		requiredCapabilityBit: CAPABILITY_BITS.READ_BLUEPRINTS,
		inputSchema: { type: 'object', properties: { query: { type: 'string' }, category: { type: 'string', enum: [...SEARCH_CATEGORY_IDS] } } },
		outputSchema: { type: 'object', properties: { opened: { type: 'boolean' }, query: { type: 'string' }, category: { type: 'string' } } },
		annotations: IDEM
	}
];
