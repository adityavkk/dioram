/**
 * Emits a Draft 2020-12 JSON Schema for SceneSpec so IDEs and AI agents can author
 * valid Dioram diagrams without consulting TypeScript internals.
 */
export function buildSceneJsonSchema(): Record<string, unknown> {
  const tone = { type: 'string', enum: ['neutral', 'muted', 'accent', 'alert', 'series3', 'series4'] };
  const state = { type: 'string', enum: ['idle', 'active', 'dim', 'fault'] };
  const portSide = { type: 'string', enum: ['top', 'right', 'bottom', 'left'] };

  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: 'https://adityavkk.github.io/dioram/dioram.schema.json',
    title: 'Dioram SceneSpec',
    description: 'Declarative animated SVG system diagram in the Longhand monograph grammar.',
    $ref: '#/$defs/SceneSpec',
    $defs: {
      Tone: tone,
      ElementState: state,
      NodeWidgetSpec: {
        oneOf: [
          {
            type: 'object',
            required: ['kind', 'capacity', 'filled'],
            properties: {
              kind: { const: 'slots' },
              capacity: { type: 'integer', minimum: 1 },
              filled: { type: 'integer', minimum: 0 },
              tone,
            },
          },
          {
            type: 'object',
            required: ['kind', 'status', 'label', 'progress'],
            properties: {
              kind: { const: 'timer' },
              status: { type: 'string' },
              label: { type: 'string' },
              progress: { type: 'number', minimum: 0, maximum: 1 },
              tone,
            },
          },
          {
            type: 'object',
            required: ['kind', 'count', 'filled'],
            properties: {
              kind: { const: 'logCells' },
              count: { type: 'integer', minimum: 1 },
              filled: { type: 'integer', minimum: 0 },
              cursor: { type: 'integer', minimum: 0 },
            },
          },
          {
            type: 'object',
            required: ['kind', 'variant', 'label'],
            properties: {
              kind: { const: 'status' },
              variant: { enum: ['ok', 'no'] },
              label: { type: 'string' },
            },
          },
          {
            type: 'object',
            required: ['kind', 'label', 'value'],
            properties: {
              kind: { const: 'counter' },
              label: { type: 'string' },
              value: { type: ['string', 'number'] },
            },
          },
        ],
      },
      NodeSpec: {
        type: 'object',
        required: ['id', 'label'],
        properties: {
          id: { type: 'string', minLength: 1 },
          label: { type: 'string' },
          sublabel: { type: 'string' },
          kind: {
            enum: ['box', 'composite', 'diamond', 'agent', 'person', 'system', 'doc', 'sandbox', 'log', 'state', 'initial', 'final'],
          },
          tone,
          state,
          variant: { enum: ['solid', 'outline'] },
          actions: { type: 'array', items: { type: 'string' } },
          widget: { $ref: '#/$defs/NodeWidgetSpec' },
          w: { type: 'number', minimum: 24 },
          h: { type: 'number', minimum: 24 },
          x: { type: 'number' },
          y: { type: 'number' },
          at: { type: 'array', items: { type: 'integer' }, minItems: 2, maxItems: 2 },
          span: { type: 'array', items: { type: 'integer', minimum: 1 }, minItems: 2, maxItems: 2 },
          rank: { type: 'integer' },
          lane: { type: 'number' },
          subgraph: { $ref: '#/$defs/SceneSpec' },
        },
      },
      EdgeSpec: {
        type: 'object',
        required: ['id', 'from', 'to'],
        properties: {
          id: { type: 'string', minLength: 1 },
          from: { type: 'string', minLength: 1 },
          to: { type: 'string', minLength: 1 },
          fromPort: portSide,
          toPort: portSide,
          label: { type: 'string' },
          guard: { type: 'string' },
          action: { type: 'string' },
          labelSide: { enum: ['above', 'below', 'right', 'left'] },
          kind: { enum: ['directed', 'bidirectional', 'undirected', 'loop'] },
          route: { enum: ['straight', 'ortho', 'curve', 'arc', 'loop'] },
          bow: { type: 'number' },
          tone,
          state,
          dashed: { type: 'boolean' },
          loopSide: { enum: ['top', 'bottom', 'right', 'left'] },
          crowFrom: { enum: ['one', 'many', 'zmany', 'zone'] },
          crowTo: { enum: ['one', 'many', 'zmany', 'zone'] },
        },
      },
      ZoneSpec: {
        type: 'object',
        required: ['id', 'members'],
        properties: {
          id: { type: 'string', minLength: 1 },
          label: { type: 'string' },
          members: { type: 'array', items: { type: 'string' } },
          variant: { enum: ['dashed', 'solid', 'wall', 'muted', 'superstate'] },
          pad: { type: 'number', minimum: 4 },
        },
      },
      FlowSpec: {
        type: 'object',
        required: ['edge', 'token'],
        properties: {
          edge: { type: 'string', minLength: 1 },
          token: { enum: ['pulse', 'pill'] },
          label: { type: 'string' },
          mono: { type: 'boolean' },
          direction: { enum: ['forward', 'reverse'] },
          start: { type: 'number', minimum: 0, maximum: 1 },
          end: { type: 'number', minimum: 0, maximum: 1 },
          tone,
          ease: { enum: ['linear', 'easeInOut', 'easeOut'] },
        },
      },
      StepSpec: {
        type: 'object',
        required: ['id', 'narrative'],
        properties: {
          id: { type: 'string', minLength: 1 },
          duration: { type: 'number', minimum: 100 },
          narrative: { type: 'string' },
          flows: { type: 'array', items: { $ref: '#/$defs/FlowSpec' } },
          nodes: { type: 'object' },
          edges: { type: 'object' },
          widgets: { type: 'object' },
          meters: { type: 'object' },
        },
      },
      SceneSpec: {
        type: 'object',
        required: ['id', 'title', 'layout'],
        properties: {
          id: { type: 'string', minLength: 1 },
          title: { type: 'string', minLength: 1 },
          subtitle: { type: 'string' },
          layout: {
            type: 'object',
            required: ['kind'],
            properties: {
              kind: { enum: ['row', 'column', 'branch', 'grid', 'table', 'sequence', 'manual'] },
              dir: { enum: ['LR', 'TB'] },
              gapX: { type: 'number' },
              gapY: { type: 'number' },
              cols: { type: 'integer', minimum: 1 },
              equalize: { type: 'boolean' },
              width: { type: 'number' },
              table: { type: 'object' },
              sequence: { type: 'object' },
            },
          },
          nodes: { type: 'array', items: { $ref: '#/$defs/NodeSpec' } },
          edges: { type: 'array', items: { $ref: '#/$defs/EdgeSpec' } },
          zones: { type: 'array', items: { $ref: '#/$defs/ZoneSpec' } },
          steps: { type: 'array', items: { $ref: '#/$defs/StepSpec' } },
          tour: { type: 'array', items: { type: 'object' } },
          settledStep: { type: 'integer', minimum: 0 },
          settledProgress: { type: 'number', minimum: 0, maximum: 1 },
          hint: { type: 'string' },
        },
      },
    },
  };
}
