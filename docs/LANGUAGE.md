# Dioram Design & Primitive Language Specification

Dioram is a composable, zero-dependency SVG diagram language built for technical talks, research monographs, and interactive documentation. It fuses three foundations into one coherent grammar:

1. **Longhand Monograph Spread** (palette, typography, line discipline, and settled-frame-first print safety).
2. **Dynamic Systems Interaction** (continuous scrubbing, Z-order border-clipped tokens, live embedded telemetry widgets, and multi-level semantic FLIP drill-down).
3. **Explanatory Diagram Archetypes** (agents, durable logs, enforcement walls, swimlane fences, entity models, and process strips).

---

## 1. Visual Grammar & Semantic Tokens

Every figure reads its surface, ink, and accent from CSS custom properties using native `light-dark()`. No primitive accepts raw hex colors.

### Palette (OKLCH Hue 159)

| Token | Light | Dark | Semantic Role |
|---|---|---|---|
| `--paper` | `#f4f9f6` | `#0e1310` | Canvas ground and opaque node fill (occludes tokens sliding through borders) |
| `--paper-2` | `#e8f0eb` | `#151c18` | Quiet secondary surface (header/footer mats, controls) |
| `--paper-3` | `#dae5de` | `#1f2923` | Active surface hover and progress tracks |
| `--ink` | `#111d16` | `#e2ece6` | Primary text, structural strokes, neutral tokens, `.o-ok` marks |
| `--ink-2` | `#3d4e44` | `#b2c2b8` | Narrative subtitles, glosses, secondary labels, code text |
| `--ink-3` | `#57695f` | `#8ea196` | Notes, captions, quiet boxes, table column headers |
| `--rule` | `#c8d6ce` | `#2c3831` | Hairline dividers, ring tracks, inactive meters |
| `--rule-strong` | `#111d16` | `#e2ece6` | Strong structural dividers |
| `--signal` | `#186138` | `#6ec993` | **Operables only**: radial drag-scrub active state, clickable drill-down hover, breadcrumb links, focus rings. **Never static figure ink.** |
| `--data-2` | `#1f5a78` | `#74bbd9` | **Primary figure accent**: active routes, active/gateway nodes, composite containers, agents, durable logs, enforcement boundaries |
| `--alert` | `#b5241e` | `#f2857b` | **Faults only**: errors, refusals, retry failures, stale writes, dropped tokens (always paired with text or shape) |
| `--data-3` | `#865313` | `#dfb770` | Secondary categorical series (raw umber) |
| `--data-4` | `#434982` | `#a8b2eb` | Tertiary categorical series (slate indigo) |
| `--data-5` | `#5c611a` | `#bfc472` | Quaternary categorical series (olive brass) |

Derived OKLab figure mixes:
- `--fig-accent-70`: `color-mix(in oklab, var(--data-2) 70%, var(--paper))`
- `--fig-accent-45`: `color-mix(in oklab, var(--data-2) 45%, var(--paper))`
- `--fig-tint`: `color-mix(in oklab, var(--data-2) 10%, var(--paper))`
- `--fig-surface`: `color-mix(in oklab, var(--data-2) 4%, var(--paper))`
- `--fig-alert-tint`: `color-mix(in oklab, var(--alert) 9%, var(--paper))`
- `--fig-dim`: `0.4`

### Typography

- **Prose & Diagrams:** Self-hosted variable `'Piazzolla'` (`size-adjust: 106%`) for titles, breadcrumbs, narrative subtitles, node labels, and edge verbs.
- **Code & Technical Readouts:** Self-hosted `'Go Mono'` strictly for identifiers, keys, paths, and payload codes (`.t-code`).
- **Numerals:** `font-variant-numeric: lining-nums tabular-nums` inside every figure, counter, timer, and meter table so live updates never jitter horizontally.

### Hard Refusals

- Zero drop shadows, box shadows, gradients, or neon glows.
- Zero uppercase tracked kickers (table headers use quiet sentence-case `--ink-3`).
- Zero green "ok" hue inside resting figures (`.o-ok` is drawn in `--ink`; botanical spruce `--signal` is reserved strictly for interactive operables).
- Zero bounce or overshoot easing (`--ease: cubic-bezier(0.2, 0.7, 0.2, 1)`).
- Settled-frame-first invariant: every scene renders a complete, legible final state with zero JS, under `@media print`, `?still`, static SVG SSR, and `prefers-reduced-motion: reduce`.

---

## 2. Seven Orthogonal Composable Primitives

Every diagram composes from seven orthogonal, declarative layers compiled into one JSON-serializable `SceneSpec`:

### 1. Graph & Hybrid Layout (`layout`)
- `row` / `column`: Linear flows with automatic sibling height/width equalization.
- `branch` / `dag`: Topological layered placement with clean horizontal/vertical branches (decisions, fan-out, fan-in).
- `grid`: Explicit `[col, row]` and `span` grids for multi-layer architectures and replica fleets.
- `table`: Standalone hairline telemetry tables (or paired alongside a graph).
- `manual`: Direct `{ x, y }` coordinates, mixable per-node inside any automatic layout.

### 2. Node Shapes (`kind`)
All nodes fill with opaque `--paper` (or `--fig-surface` / `--fig-tint` / `--fig-alert-tint`) and render above tokens so moving payloads clip effortlessly behind borders.
- `box`: Standard rounded rectangle (`rx = 4px`), sharp technical monograph proportions.
- `composite`: **Double-bordered drill-down box** (outer frame + `4.5px` inset inner frame, transitions to `--signal` on hover/focus) signifying an interactive child `SceneSpec`.
- `diamond`: 4-vertex decision rhombus (`~1.85:1` ratio) with cardinal N/E/S/W ports.
- `agent`: Longhand hexagon + center dot (solid `--data-2`, outlined, quiet, or fault-dashed).
- `person`: Head-and-shoulders monograph silhouette.
- `system`: Rounded rectangle with three internal rule lines.
- `doc`: Folded-corner document with content lines.
- `sandbox`: Dashed execution enclosure.
- `log`: Durable append-only cell strip with animated cursor indicator.
- `zone`: Grouping boundary (`dashed`, `solid`, or `wall` enforcement boundary) that auto-wraps its `members`.

### 3. Edges & Ports (`edges`)
- `directed`: Single arrowhead terminating cleanly at target perimeter.
- `bidirectional`: Matched arrowheads at both ends for shared request/response hops.
- `self-loop`: Symmetric top/bottom stadium U-arch (`retry`, `poll`, `backoff`) with clockwise token traversal.
- `boundary`: Virtual container perimeter anchors (`in:left`, `out:right`, `in:top`, `out:bottom`) flush to the innermost active drill-down frame.
- Routing modes: `straight`, `ortho` (rounded `10px` fillets), `curve` (horizontal-tangent cubic fan), `loop`.
- Cardinality ends: optional `crow` (`one`, `many`, `zmany`, `zone`) for entity-relationship figures.
- Haloed edge labels: centered above horizontal wires (`12px` clearance so tokens glide underneath without colliding) and to the right of vertical wires.

### 4. Tokens & Flows (`flows`)
- `pulse`: Rounded square (`13x13px, rx = 3px`), matching the exact visual atom of `SlotBuffer` cells.
- `pill`: High-contrast rounded badge (`--ink` or `--data-2` or `--alert` fill, `--paper` label) that stays **upright (0 degrees)** even along vertical edges.
- **Z-Order Border Slide-Through:** Token path sampling extends `±(halfExtent + 6px)` inside source and target shapes. Because Layer B (tokens) sits underneath Layer C (opaque nodes) and inside Layer D's `<clipPath>`, tokens glide smoothly out of and back behind borders without popping.

### 5. Stateful Embedded & Standalone Widgets (`widget`)
Pure functions of timeline state `S(t)` so scrubbing forward and backward is always deterministic:
- `slots`: Bounded queue buffer (`capacity`, live `filled` count) using `12x12px, rx = 3px` squares matching traveling pulses 1:1.
- `timer`: Centered status subtitle (`waiting`), tabular readout (`3s`), and sharp-cornered inline progress bar (`rx = 0`).
- `meterTable`: Borderless hairline telemetry table (`title`, `columns`, live row values + proportional horizontal bars + optional threshold mark).
- `logCells`: Append-only cell track with live filled count and moving acked cursor.
- `counter` / `status`: Compact tabular readout or `.o-ok` / `.o-no` status badge paired with text.

### 6. Deterministic Timeline, Crossfading Narrative & Radial Control (`steps`)
- A scene's entire visual state is a pure function `evaluateScene(spec, t)` where `t ∈ [0, 1]`.
- Each `StepSpec` defines a `duration`, a `narrative` sentence (crossfaded cleanly in a reserved-height header slot), `flows` (one or more sequential/parallel token hops within one step), `nodes` / `edges` tone & state overrides, and `widgets` numeric/progress tracks.
- **Top-Right Radial Ring Control (42px):**
  - Outer circular SVG stroke tracks `t ∈ [0, 1]` clockwise from 12 o'clock.
  - **Click:** toggles Play / Pause (`||` / `▶`).
  - **Pointer-Drag Horizontally:** turns **Botanical Spruce (`--signal`)**, swaps the center icon to a bidirectional scrub arrow (`↔`), and scrubs `t` continuously across tokens, widgets, and narrative subtitles.

### 7. Recursive Scope Hierarchy & Semantic FLIP Zoom (`subgraph`)
- Any node with `subgraph: SceneSpec` automatically becomes a double-bordered `composite` node (`cursor: pointer`, `tabindex="0"`, `Enter` to drill in).
- **Depth-Encoded Concentric Outer Frames:**
  - Depth 0: Open canvas (`0` outer frames).
  - Depth 1 (e.g., `Two levels deep / Router`): `1` crisp inner frame (`--data-2` / `--ink`).
  - Depth 2 (e.g., `Two levels deep / Router / Rules`): `2` concentric frames separated by `7px` — crisp inner active frame, muted outer ancestor frame (`opacity: 0.55`).
- **Two-Phase FLIP Choreography:**
  - Clicking a composite node measures its bounding rect, fades siblings out, morphs the frame smoothly into the full-stage container rect, updates the interactive breadcrumb header (`Title / Router / Rules`), resets the local timeline, and fades the child graph in.
  - Clicking any breadcrumb ancestor (or pressing `Esc`) reverses the FLIP collapse back into the composite box and restores the parent's saved clock position.

---

## 3. Distribution & Authoring Tiers

1. **Archetype One-Liners (`dioram`)**: `requestResponse()`, `cacheBranch()`, `queueWorker()`, `waitingTimeout()`, `loadMeters()`, `retryLoop()`, `drilldownSystem()`, `enforcementLayers()`, `swimlaneFence()`, `processStrip()`, `entityModel()`. Every factory returns a plain editable `SceneSpec`.
2. **Declarative JSON `SceneSpec` + JSON Schema (`dioram/schema.json`)**: Zero pixel math required; validated at runtime by `validateScene()` with human- and AI-readable diagnostics.
3. **Fluent TypeScript Builder (`scene()`)**: Chainable, type-checked authoring compiling directly to `SceneSpec`.
4. **Universal Targets**:
   - ESM (`dioram`) with both live keyed DOM (`mountDioram`) and pure SSR/print SVG (`renderStaticSVG`).
   - Web Component (`dioram/element` → `<dioram-scene>`).
   - Standalone browser bundle (`dioram/standalone`) + Cue HTML deck bridge (`dioram/cue`).
   - Astro component (`dioram/astro` → `<Dioram />`) that SSR-renders the settled SVG at build time and hydrates interactively with zero framework dependencies.
