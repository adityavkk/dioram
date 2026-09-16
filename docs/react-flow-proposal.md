# Dioram with React Flow

Status: proposal, not implemented. Evaluated 16 September 2026.

## Recommendation

Add an optional `dioram/react-flow` entry point containing composable visual primitives and a small bridge to Dioram playback. Keep authors on native React Flow `Node`, `Edge`, `NodeProps`, `EdgeProps`, `Handle`, and `<ReactFlow>` APIs. A static interactive diagram should not need a scene, a timeline, or a Dioram graph definition.

Keep LikeC4 as the architecture default. Use Dioram with React Flow when the reader needs a custom node UI, a parameter-dependent outcome, or interactions outside LikeC4's model. Keep Dioram's current SVG renderer for small, precisely composed behavioral figures.

Do not translate existing SVG primitives into React Flow, replace LikeC4, or create a renderer-independent graph language. Existing Dioram scenes contain drawing instructions, not enough graph semantics to support a reliable automatic conversion.

The cost is a React runtime, another renderer to test, and explicit decisions about layout and document embedding. React Flow is not an automatic layout engine or a portable SVG exporter.

## 1. What the reader should be able to do

Consider a checkout diagram with an API, a queue, a database, and an external payment service. The author writes ordinary React Flow nodes and edges, uses Dioram cards and connection styling, and supplies positions or requests an initial ELK layout. The reader can pan, zoom, inspect a service, and expand a region.

If the explanation needs a failure scenario, the author adds Dioram steps and a parameter. Changing the parameter changes the simulated outcome and verdict. Scrubbing backwards restores the same packet positions and state. Moving a card does not change whether payment succeeded.

These uses should not share a compulsory API:

| Need | Recommended tool | Reason |
| --- | --- | --- |
| Architecture model, scoped views, navigation, service sequence | Native LikeC4 | Preserve architecture semantics and its existing viewer. |
| Freeform node-and-edge diagram with custom interaction | React Flow plus optional Dioram primitives | Ordinary React components, handles, viewport controls, custom edges. |
| Small behavioral illustration with exact composition | Existing Dioram SVG | Cheap rendering, deliberate geometry, current scene engine. |
| Static topology needing an editable vector asset | D2 or LikeC4 export | Do not introduce a browser runtime just to draw boxes. |
| Protocol notation such as `alt`, `loop`, or activation | Mermaid | React Flow does not supply protocol semantics. |

Here, “freeform” means custom graph structure and node contents. It does not mean an unrestricted drawing or whiteboard application.

## 2. Evaluation of Dioram today

### Keep the scene engine

`SceneRunner.rebuild()` folds pure `enter` functions into states. `frame()` resolves the current clock to a state and intra-step progress. This is the useful abstraction to preserve: a scene can explain a mechanism, not merely decorate a graph. Parameters can change the conclusion, and `verdict(frame)` states it in words.

The renderer boundary is close, but not complete. `SceneDef.render` returns SVG `Child[]`, and its definition requires `width` and `height`. `SceneRunner` accepts that whole definition even though it never renders it. The `Child` dependency is type-only, so this is mostly a type/API separation problem, not a reason to rewrite the engine. See [`src/core/scene.ts`](../src/core/scene.ts), especially `SceneDef` at line 61, `rebuild` at 109, and `frame` at 142.

### Keep the SVG target

The keyed SVG reconciler maintains element identity across frames. The primitive set covers cards, slots, messages, counters, meters, and phase strips. The three demos make good use of these pieces. React Flow would not automatically improve the write-buffer figure, where cells and exact position matter more than graph navigation.

The current source build is small: **28.40 kB JavaScript, 8.69 kB gzip**, as reported by Vite. This is the library bundle, not the CSS, fonts, or total page transfer. Replacing it globally with React Flow would give every existing figure a dependency cost it does not need.

### The author currently owns too much geometry

A Dioram `node` takes `x/y/w/h`; an `edge` takes endpoint coordinates, not node IDs or handles. The author coordinates card dimensions, connector geometry, label positions, and packet motion. The quorum demo separately computes wire endpoints and packet paths. React Flow removes much of that work through measured nodes and native handles.

Current `node` titles and subtitles occupy one header row with no text measurement or wrapping policy. Small marks approximate width with `CHAR_W`. HTML node bodies can use normal flex/grid layout and wrapping, although the resulting dimensions still need to reach the graph layout engine. See [`node.ts`](../src/primitives/node.ts), [`types.ts`](../src/primitives/types.ts), and [`quorum-write.ts`](../demo/scenes/quorum-write.ts).

### Browser findings

I ran the current source demo, inspected desktop and mobile screenshots, and exercised the public runner API. These are observations of this checkout, not claims about a hypothetical React Flow implementation.

| Finding | Evidence | Consequence |
| --- | --- | --- |
| Mobile containment works, readability does not | At a 390 px viewport, the diagram is 340 px wide for a 960-unit viewBox. A 12.5-unit title becomes about 4.4 screen pixels. | A responsive SVG alone is insufficient. Provide a readability floor, internal pan/zoom, and an expanded view. |
| Parameter controls can disagree with the scene | `setParam("failures", 3)` changes the quorum verdict to abort while its slider still displays `0`. | Derive all controls from `frame.params`, not only local input events. |
| Removed handlers remain active | Re-rendering the same keyed `<g>` without `on.click` still invokes the old handler on a dispatched click. | Fix event removal in `h.ts:175`; do not copy this reconciler into React. |
| Next rewinds the last step | `end(); next()` changes the last frame's `t` from `1` to `0`. | Define the terminal-step behavior and test it. |
| Small muted text fails contrast | Axe found one rule violation affecting ten elements: `#6b7794` on `#fbfaf7`, reported ratio 4.28:1 versus 4.5:1. | Fix the shared muted token; porting the same token to React preserves the problem. |
| Reduced-motion initial state works | All three scenes load paused at progress `1` under reduced motion. | Preserve this behavior. It is a useful existing contract. |

The contrast audit also left SVG text checks incomplete; it is not an accessibility certification. No browser JavaScript errors were reported in these smoke checks.

[Desktop screenshot](media/react-flow-evaluation/desktop.png) · [Mobile screenshot](media/react-flow-evaluation/mobile.png) · [Axe report](media/react-flow-evaluation/a11y.json) · [Core probe results](media/react-flow-evaluation/core-checks.json)

### Core hardening before wider reuse

Forty targeted cases passed: five forward/backward seek samples for each of the three demos, plus all 25 quorum combinations of two to six replicas and zero to four failures. Rendering those samples did not mutate their stored state. This validates the demos exercised, not arbitrary user scenes or timing under load.

Additional probes confirmed:

- An empty `steps()` array produces `Frame.state === undefined` even though the type promises `S`.
- Unknown parameter IDs are accepted, and `seekProgress(NaN)` produces non-finite progress. Duration and parameter validation are also absent on source inspection.
- Repeated `frame()` calls allocate different objects without a state change. It cannot be passed directly as React's `getSnapshot`.
- Calling `destroy()` in Bun without a browser shim throws `ReferenceError: cancelAnimationFrame is not defined`. Evaluation works without a DOM, but the runner is not a complete server-safe lifecycle API.

Source inspection also found that interactive SVG groups have keyboard handlers but lack a button role/name contract, and the containing SVG is always `role="img"`. React Flow nodes should retain native accessibility semantics rather than inheriting that atomic-image model.

The repository has no automated test suite or `test` script. Typecheck and library/declaration builds pass, but they do not check these behavioral contracts. The README also calls this an unpublished prototype while the dirty local package reports `0.1.4`; that is documentation/release bookkeeping to reconcile, not evidence of registry publication.

## 3. Prior art and what to borrow

### LikeC4 already uses React Flow

The inspected `@likec4/diagram` package, version `1.59.3`, depends on `@xyflow/react` and `@xyflow/system`. Its README shows using React Flow `Panel` and `ViewportPortal` inside `LikeC4Diagram`, and composing custom nodes from LikeC4 primitives. [1]

That validates the combination, but not the claim that React Flow alone creates LikeC4-quality diagrams. LikeC4 adds a model, view selection, layout, navigation, details, and sequence behavior. Its separate layout package includes Graphviz dependencies. Do not rebuild those features in Dioram. [2]

For a graph that still fits LikeC4, try its existing custom node and overlay facilities before introducing a second authored representation.

### React Flow UI is the closest precedent

React Flow UI provides source-owned components such as `BaseNode`, a header/body/footer composition, labeled handles, and animated SVG edges. Authors still register native `nodeTypes` and `edgeTypes`. This is the right API level for Dioram. [3]

Its current setup expects shadcn and Tailwind; its upgrade notice targets React 19 and Tailwind 4. Dioram should borrow the composition pattern rather than make every consumer adopt that styling stack. Use existing `--dio-*` tokens and ordinary scoped CSS. Reuse upstream React Flow components directly where they already do the job.

### React Flow supplies interaction, not layout

Official docs explicitly say React Flow has no built-in layout solution. They compare Dagre, D3, and ELK. The multiple-handle ELK example demonstrates dimensions, port sides, fixed port order, and mapping native handles to layout ports. [4]

This supports an optional ELK integration, not an “auto-layout” boolean on a wrapper that conceals all the constraints. Node positioning and obstacle-avoiding edge routing are separate problems. Calling `getSmoothStepPath` does not make an edge avoid unrelated cards.

### REAFLOW and Rete mark the boundaries

REAFLOW combines customizable nodes, edges and ports with ELK layout and editor helpers. It is useful precedent for a layout integration. Adopting it would introduce a different graph/component API rather than preserve the React Flow API the user wants. [5]

Rete's engines implement dataflow and control-flow execution. That is a different responsibility from Dioram's authored, deterministic explanation. Do not turn diagram connections into executable workflow semantics unless a future use case explicitly requires it. [6]

### Frame-driven animation is already established

React Flow's animated-edge examples demonstrate SVG motion and CSS motion paths. They establish how to place a moving mark on an edge, not how to synchronize it with Dioram scrubbing. [7]

Remotion's frame-driven React model provides a useful precedent: position is a function of time supplied by the host. Borrow that principle, not its video-rendering dependency. A Dioram packet must have a defined position when the clock is paused or moved backwards. [8]

## 4. Proposed API surface

### Native React Flow first

Start with these exports. Names below are proposed, not existing APIs.

| Piece | Dioram responsibility | Keep native |
| --- | --- | --- |
| `NodeCard`, `NodeHeader`, `NodeBody` | Typography, spacing, semantic kind/state styling | React children, `NodeProps`, node sizing, event handlers |
| `StatusBadge` | Consistent, textual lifecycle status | Caller-defined status meaning |
| `TraceEdge` | Wire styling, label treatment, optional controlled packet | `EdgeProps`, `BaseEdge`, path utilities, markers |
| Playback hooks and `SceneTransport` | Select a frame/state, play, pause, seek, parameters, verdict | Caller-owned React components and graph arrays |
| Optional ELK helper | Convert positions, dimensions and handles to/from ELK | Native nodes/edges and native ELK options |

Do not wrap `Handle`, `Controls`, `MiniMap`, `Panel`, `ViewportPortal`, selection, drag handlers, or React Flow's state helpers merely to rename them. Do not initially ship a custom service/database/queue type for every architectural noun. A few examples can compose those from the same card.

A static interactive graph should look like this. This is an API sketch, not runnable repository code.

```tsx
import {
  ReactFlow, Handle, Position, Controls,
  type Node, type NodeProps,
} from '@xyflow/react';
import { NodeCard, NodeHeader, NodeBody, TraceEdge } from 'dioram/react-flow';

type Service = Node<{
  title: string;
  detail: string;
  kind: 'compute' | 'state' | 'external';
}, 'service'>;

function ServiceNode({ data }: NodeProps<Service>) {
  return (
    <NodeCard kind={data.kind}>
      <Handle type="target" position={Position.Left} id="in" />
      <NodeHeader>{data.title}</NodeHeader>
      <NodeBody>{data.detail}</NodeBody>
      <Handle type="source" position={Position.Right} id="out" />
    </NodeCard>
  );
}

const nodeTypes = { service: ServiceNode };
const edgeTypes = { trace: TraceEdge };

// nodes and edges are ordinary native React Flow objects.
<ReactFlow
  nodes={nodes} edges={edges}
  nodeTypes={nodeTypes} edgeTypes={edgeTypes}
  nodesDraggable={false} nodesConnectable={false}
  edgesReconnectable={false} deleteKeyCode={null}
  zoomOnScroll={false} preventScrolling={false} fitView
>
  <Controls showInteractive={false} />
</ReactFlow>;
```

No Dioram scene is required. An author can replace any node or edge with their own component and keep the rest of the figure.

### Add playback only when the explanation needs it

Extract a renderer-neutral `SceneProgram<S>` containing metadata, parameters, `init`, `steps`, duration/loop policy, and verdict. Keep `SceneDef<S>` as the existing SVG-specific extension with dimensions and `render`. Preserve existing call sites and the typed `runner.def` API; use compatibility tests before narrowing its public type.

Do not provide a generic `render(frame) => ReactNode` wrapper as the recommended graph path. Calling that over the entire graph on every animation frame would reproduce Dioram's present whole-scene rendering pattern in a much heavier renderer.

Instead, a provider supplies the runner and cached snapshots. Components select only what they need:

```tsx
// Proposed shape. The provider owns one runner unless a host supplies one.
<SceneProvider program={checkoutProgram} initial="end" autoplay={false}>
  <CheckoutGraph />
  <SceneTransport />
  <SceneVerdict />
</SceneProvider>

// Inside one node: no subscription to continuous packet progress.
const payment = useSceneSelector((frame) => frame.state.payment);

// Inside one edge's packet: subscribe to its active progress only.
const progress = useSceneSelector((frame) => packetProgress(frame, edgeId));
```

A cached snapshot must remain identical between emissions, with selector equality preventing unrelated component updates. React documents this requirement for `useSyncExternalStore`. The adapter must also bind the runner methods, handle its immediate subscription callback, and dispose safely under StrictMode. [9]

Construct the initial paused frame before committing the interactive figure. A failed load should leave the document's static fallback visible, not show a broken first frame.

## 5. State, layout, and animation rules

### Give each state one owner

| State | Owner | Update rule |
| --- | --- | --- |
| Authored topology and custom node data | Caller, using native React Flow objects | Changes with source or explicit application actions. |
| Scenario outcome and parameters | Dioram program/runner | Recomputed by pure steps. No React Flow side effects in `enter`. |
| Node positions and dimensions | Caller/native React Flow, optionally layout helper | Never reset on every clock tick. |
| Selection, viewport and inspection panel | Native React Flow/application | Do not rewind when the narrative rewinds. |
| Packet progress | Dioram clock | Seekable; no second independent animation clock. |

If a parameter changes topology, such as the replica count, derive that topology on the parameter revision. Keep IDs stable for unchanged entities, reconcile removed nodes and their edges, and invalidate layout once. Ordinary dragging must not change the simulated outcome. Edits that do change meaning need an explicit program update/reset policy.

Keep scene states immutable. Never pass stored state objects to mutable helpers. Document this for renderers and listeners as well as `enter`; development freezing can detect violations without making every production frame pay for deep copying.

### Layout remains optional and inspectable

Support supplied positions first. It is useful to preserve a careful composition, and static interactive diagrams should not import a layout engine.

Add an explicit ELK helper after the first end-to-end example proves useful. Its hard parts are contracts, not a new algorithm:

1. Measure after fonts are ready, or accept caller-supplied sizes. Use initialization/measurement signals, not arbitrary timeouts.
2. Map handles to globally unique port IDs; many nodes legitimately reuse a local handle named `out`.
3. Preserve parent-first ordering and convert coordinates correctly for React Flow `parentId`. Groups are not merely large rectangles. [10]
4. Apply a result only if its topology/size revision is still current. Ignore stale asynchronous results and results after unmount.
5. Preserve supplied positions unless the caller explicitly requests replacement. Do not promise general pinned-node constraints in the first helper.
6. Do not imply routing guarantees when returning only node positions. If using ELK edge sections, render those sections explicitly and invalidate them when nodes move.

For the first release, support flat layered layouts and known-size nodes. Nested boundaries, cross-boundary routing, and manual layout preservation need separate acceptance fixtures, not a claim based on one attractive screenshot.

### Animation must survive seeking

A `TraceEdge` should derive the path once and use that same path for the line, label, and packet. The current separation between wire and packet geometry is a source of authoring work and possible drift.

For narrative animation, drive position from Dioram progress. CSS motion paths, a sampled SVG path, or an imperative transform on a leaf element are implementation options to compare. The acceptance test is the same packet position at the same scene progress, regardless of playback history.

An autonomous `animated: true` dashed edge is fine for explicitly decorative traffic. It is not a simulation of one request and must not be the default. Pausing playback, hiding the document, or enabling reduced motion must also stop decorative animation.

Do not run ELK or replace every node's data on each animation frame (RAF). Keep `nodeTypes`/`edgeTypes` stable, memoize custom nodes, and update only the affected state/progress subscribers. These follow React Flow's own performance guidance. [11]

## 6. Styling, accessibility, and output

### Preserve the chosen visual language

Provide a scoped architecture preset using the approved palette B and Everyday Sans: blue compute, sage state, tan external dependencies, warm paper `#F4F1E9`. Preserve the existing SVG default until a separate restyling decision.

Keep architectural kind separate from execution status. Sage means storage in this preset, not success. An offline database still needs to be recognizable as storage; use a labeled status badge, outline, or icon rather than repainting every semantic kind with a status color.

Fonts must be supplied by the host or an authorized local asset. Naming Everyday Sans in CSS does not load it. Export and layout checks must wait for the actual font. Define dark-mode behavior explicitly rather than accidentally inheriting the light palette into an unreadable canvas.

### Present a diagram, not an accidental editor

Default document figures to paused playback and a meaningful final state. Keep selection/inspection available but disable node dragging, connecting, reconnection, and deletion unless requested. Let ordinary wheel movement scroll the document; offer explicit zoom controls and an expanded view.

React Flow supplies keyboard and screen-reader support, but custom nodes remain our responsibility. Preserve focus visibility, provide names for handles/actions, mark embedded controls `nodrag`/`nopan` as needed, and do not wrap interactive contents in `role="img"`. Announce step changes or verdict changes, not every animation frame. [12]

The current installed briefs document host already owns fallbacks, paused initialization, visibility/print handling, theme integration, and navigation cleanup. Extend that ownership rather than copy it into every TSX figure. This audit inspected the installed release `628e495691684e5b1f2ee4694b719d6c4dd3efcd`, whose document scene controller calls Dioram's SVG `mount`; React Flow support is not already present there.

Use a browser-side registration/mount function for caller-owned React components, returning a disposer. A shared host can call `createRoot` and unmount it; adding an Astro React integration is an alternative, not a prerequisite. Keep one owner for the runner and viewport/page lifecycle. Do not serialize scene functions or component functions through Astro props.

### Distinguish the output formats

| Output | Plan | Limitation |
| --- | --- | --- |
| Interactive HTML | React Flow in the existing document host or caller React application | Adds runtime JavaScript and host integration work. |
| No-JavaScript/print fallback | Caller-supplied image initially | Must match the selected scenario and conclusion; host cannot infer that. |
| Static HTML from React Flow | Later SSR option with explicit sizes and handle positions | React Flow supports this since v12, but server rendering cannot measure nodes. [13] |
| PNG or recorded frames | Capture an explicit scenario/time after fonts and layout settle | Browser screenshot export, not vector export or proven byte-identical builds. |
| Portable SVG | Keep current SVG/D2/LikeC4 paths | React Flow uses HTML nodes and SVG edges; arbitrary React nodes do not become clean vector SVG automatically. |

Dioram currently has no public static-frame exporter. `scripts/record.sh` is useful prior code for frame capture, but is not an export API and should not be presented as one.

React Flow is MIT-licensed. Keep its attribution visible by default and use free examples; do not depend on Pro examples for a required feature. Its current documentation asks for a subscription when removing attribution. This is separate from the earlier Tala licensing problem. [14]

## 7. Delivery plan and decision gates

**Slice 1: validate the primitives without changing the scene engine.** Build one freeform checkout diagram with native React Flow objects, custom card contents, handles, inspection, and a supplied layout. Render it through the document host with a static fallback. Keep all experiment code isolated until approved.

Gate: a custom node can use any ordinary React component or React Flow callback without going through a Dioram wrapper. At 390 px the reader can reach readable text without zooming the whole page. Wheel scrolling does not trap the reader. Existing SVG imports do not load React or React Flow.

**Slice 2: add the playback bridge.** Extract the renderer-neutral type, implement cached selector subscriptions and controlled transport, then port the quorum view while sharing its behavior functions. Fix the empty/invalid timeline contract, input validation, stale parameter controls, and terminal-step behavior with tests.

Gate: all 25 quorum outcomes match the SVG model. Five fixed sample times produce the same model state, verdict, and normalized packet progress in both targets. Repeating a seek reproduces each renderer's own packet coordinates; different layouts need not share pixel coordinates. StrictMode, remounting, multiple figure instances, and document navigation leave no running clocks or listeners. Existing SVG scenes still typecheck and render.

**Slice 3: add measured layout where it saves authoring work.** Integrate ELK through an optional import, using native nodes/edges and explicit options. First cover flat layouts, then add nested groups and routing only with fixtures.

Gate: a slow old layout cannot overwrite a newer graph. A node's local `out` handle never collides with another node's `out`. Rewinding a scene does not move cards or reset the viewport.

**Slice 4: prove document and export behavior.** Check both themes, reduced motion, keyboard navigation, print/no-JavaScript fallback, and capture of one named scenario. Add package-consumer smoke tests and release documentation.

Gate: measure the shipped JavaScript for SVG-only and React Flow consumers separately. Profile 25-node and 100-node fixtures with one and ten moving packets. Report frame timing and React commits on a named machine; there is no performance superiority claim before measurement.

Ship each slice only when its example is less work to author than plain React Flow plus local components. If Dioram adds mostly wrappers and configuration, stop at the visual primitives and cookbook.

## 8. Alternatives and open decisions

**Plain React Flow plus app-local components** is the strongest alternative. It has the least library design work. Prefer it if only one document needs this; promote repeated visual and playback behavior into Dioram after the examples establish reuse.

**Customize LikeC4** when the diagram is still a view of an architecture model. That preserves one source of truth and avoids duplicate modeling. Use Dioram/React Flow for behavior or UI that does not fit that contract.

**Rewrite Dioram around React Flow** is not recommended. It sacrifices the small SVG path, does not automatically migrate the existing render functions, and creates unnecessary maintenance for simple figures.

**A universal graph schema with many output backends** is also not recommended. It would hide the native API, reduce custom components to the schema's limits, and require us to solve serialization, layout parity, and round-trip editing before the first useful diagram.

Recommended defaults for unresolved choices:

- Author in TSX using native React Flow objects; do not start with JSON generation or a new CLI.
- Present and inspect by default; drag-to-arrange can be enabled without promising saved edits.
- Treat layout/export as explicit tools, not implicit effects of every render.
- Keep `dioram/react-flow` optional through separate build entries and optional peer dependencies. If release tooling cannot demonstrate isolation, use a companion package rather than forcing React into the root.
- Defer a workflow executor, visual editor, collaboration, undo history, cloud-icon catalog, and automatic LikeC4 import/export.

The next approval should be for the isolated checkout example and primitives, not a rewrite or a general diagram platform.

## Evidence and sources

Local scope: `/Users/auk000v/dev/dioram`, branch `main`, HEAD `2253890`, including pre-existing edits to `package.json`, `src/core/geom.ts`, `src/primitives/edge.ts`, and `src/styles/dioram.css`. Those implementation edits were preserved. This proposal does not modify them.

Verification: `bun run check`; Vite library build and declaration emission to temporary output; 40 targeted seek/quorum cases; browser desktop/mobile/dark/reduced-motion checks; direct API reproductions; Axe 4.12.1 audit. No React Flow prototype, latency benchmark, full assistive-technology test, or production export pipeline was implemented or verified.

One independent correctness review completed. A separate architecture scout was rejected for `model_verification_failed` (requested `gpt-5.6-luna:minimal`, observed `gpt-5.6-sol`); its output is not accepted evidence. The parent performed the source/build/browser checks described above. No fallback agent or model-alias change was used.

External research used the `srch` TypeScript SDK for discovery and document retrieval. Sources fetched on 16 September 2026. Upstream `main` is mutable; the inspected manifests reported React Flow `12.11.6` and LikeC4 `1.59.3`, not a compatibility guarantee or dependency pin.

1. [LikeC4 diagram package and customization](https://github.com/likec4/likec4/blob/main/packages/diagram/README.md), [dependencies](https://github.com/likec4/likec4/blob/main/packages/diagram/package.json).
2. [LikeC4 layout package](https://github.com/likec4/likec4/blob/main/packages/layouts/package.json).
3. [React Flow UI](https://reactflow.dev/ui), [Base Node](https://reactflow.dev/ui/components/base-node), [custom nodes](https://reactflow.dev/learn/customization/custom-nodes).
4. [Layout options and routing limitations](https://reactflow.dev/learn/layouting/layouting), [ELK multiple handles](https://reactflow.dev/examples/layout/elkjs-multiple-handles).
5. [REAFLOW](https://github.com/reaviz/reaflow).
6. [Rete engines](https://retejs.org/docs/concepts/engine).
7. [Animating edges](https://reactflow.dev/examples/edges/animating-edges), [Animated SVG Edge](https://reactflow.dev/ui/components/animated-svg-edge).
8. [Remotion fundamentals](https://www.remotion.dev/docs/the-fundamentals).
9. [React external-store snapshot contract](https://react.dev/reference/react/useSyncExternalStore).
10. [React Flow subflows](https://reactflow.dev/learn/layouting/sub-flows).
11. [React Flow performance](https://reactflow.dev/learn/advanced-use/performance).
12. [React Flow accessibility](https://reactflow.dev/learn/advanced-use/accessibility).
13. [React Flow SSR and static HTML](https://reactflow.dev/learn/advanced-use/ssr-ssg-configuration).
14. [React Flow attribution](https://reactflow.dev/learn/troubleshooting/remove-attribution), [package manifest](https://github.com/xyflow/xyflow/blob/main/packages/react/package.json).
