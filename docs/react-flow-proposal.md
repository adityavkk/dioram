# Dioram with React Flow

Status: proposal, not implemented. Evaluated 16 September 2026. Revised after authoring-workflow clarification.

## Recommendation

Make Dioram the normal authoring path for polished interactive diagrams, with React Flow underneath. Dioram should own the repeated setup: component composition, styling, layout recipes, interaction defaults, animation helpers, compilation, live preview, and rendering. Authors should not assemble a React application for every figure.

Keep an optional `dioram/react-flow` runtime entry point, backed by a separate tooling package. The high-level helpers produce native React Flow nodes and edges; custom components, callbacks, and native props remain available. A static interactive diagram should not need a scene or timeline.

The earlier proposal stopped too early at primitives. The revised boundary is a complete authoring workflow with replaceable parts, not a restricted diagram language. React Flow remains accessible without rebuilding the surrounding tooling.

Keep LikeC4 as the architecture default. Use Dioram with React Flow when the reader needs a custom node UI, a parameter-dependent outcome, or interactions outside LikeC4's model. Keep Dioram's current SVG renderer for small, precisely composed behavioral figures.

Do not translate existing SVG primitives into React Flow, replace LikeC4, or create a renderer-independent graph language. Existing Dioram scenes contain drawing instructions, not enough graph semantics to support a reliable automatic conversion.

The cost is a React runtime, a supported authoring toolchain, and another renderer to test. Defaults reduce authoring work but increase Dioram's compatibility and maintenance responsibilities. React Flow is not an automatic layout engine or a portable SVG exporter.

## 1. What the reader should be able to do

Consider a checkout diagram with an API, a queue, a database, and an external payment service. The author starts from a Dioram recipe, composes built-in or custom components, and runs one preview command. Dioram supplies the canvas, styles, font setup, initial layout, inspection behavior, and build configuration. The author edits the diagram rather than the scaffolding. The reader can pan, zoom, inspect a service, and expand a region.

When a stock card is insufficient, the author replaces that node with a custom React component in the same diagram. They keep the preview, theme, playback, layout, and publishing workflow. There should be no separate “advanced project” to migrate into.

If the explanation needs a failure scenario, the author adds Dioram steps and a parameter. Changing the parameter changes the simulated outcome and verdict. Scrubbing backwards restores the same packet positions and state. Moving a card does not change whether payment succeeded.

These uses should not share a compulsory API:

| Need | Recommended tool | Reason |
| --- | --- | --- |
| Architecture model, scoped views, navigation, service sequence | Native LikeC4 | Preserve architecture semantics and its existing viewer. |
| Freeform node-and-edge diagram with custom interaction | Dioram authoring workflow over React Flow | Composed helpers and polished defaults, with native React components and graph APIs available. |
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

That validates the combination, but not the claim that React Flow alone creates LikeC4-quality diagrams. LikeC4 adds a model, view selection, layout, navigation, details, and sequence behavior. Its separate layout package includes Graphviz dependencies. Reuse that architecture-model workflow instead of rebuilding it in Dioram. Freeform layout and inspection helpers do not require copying LikeC4's model. [2]

For a graph that still fits LikeC4, try its existing custom node and overlay facilities before introducing a second authored representation.

### React Flow UI is the closest precedent

React Flow UI provides source-owned components such as `BaseNode`, a header/body/footer composition, labeled handles, and animated SVG edges. Authors still register native `nodeTypes` and `edgeTypes`. This is the right component level for Dioram, but Dioram should also package the repeated preview, build, and layout setup. [3]

Its current setup expects shadcn and Tailwind; its upgrade notice targets React 19 and Tailwind 4. Dioram should borrow the composition pattern rather than make every consumer adopt that styling stack. Use existing `--dio-*` tokens and ordinary scoped CSS. Reuse upstream React Flow components directly where they already do the job.

### React Flow supplies interaction, not layout

Official docs explicitly say React Flow has no built-in layout solution. They compare Dagre, D3, and ELK. The multiple-handle ELK example demonstrates dimensions, port sides, fixed port order, and mapping native handles to layout ports. [4]

This supports an ELK-backed layout recipe that does the ordinary setup and exposes its options and limits. A one-word layout choice should select a documented recipe, not imply support for every routing or grouping constraint. Node positioning and obstacle-avoiding edge routing are separate problems. Calling `getSmoothStepPath` does not make an edge avoid unrelated cards.

### REAFLOW and Rete mark the boundaries

REAFLOW combines customizable nodes, edges and ports with ELK layout and editor helpers. It is useful precedent for a layout integration. Adopting it would introduce a different graph/component API rather than preserve the React Flow API the user wants. [5]

Rete's engines implement dataflow and control-flow execution. That is a different responsibility from Dioram's authored, deterministic explanation. Do not turn diagram connections into executable workflow semantics unless a future use case explicitly requires it. [6]

### Frame-driven animation is already established

React Flow's animated-edge examples demonstrate SVG motion and CSS motion paths. They establish how to place a moving mark on an edge, not how to synchronize it with Dioram scrubbing. [7]

Remotion's frame-driven React model provides a useful precedent: position is a function of time supplied by the host. Borrow that principle, not its video-rendering dependency. A Dioram packet must have a defined position when the clock is paused or moved backwards. [8]

## 4. Proposed API surface

### Three levels of composition

Names and commands below are proposed, not existing APIs.

| Level | Author writes | Dioram supplies |
| --- | --- | --- |
| Recipe | Services, stores, connections, narrative, a few options | Registries, layout, theme, controls, inspection, preview/build setup |
| Composition | Custom cards, ports, edge labels, panels, actions | Reusable components, shared styling, lifecycle, animation hooks |
| Native extension | Any React Flow component, node/edge type, callback, or controlled graph | The same toolchain and optional surrounding components |

All three levels can coexist in one diagram. Helpers return native `Node` and `Edge` values rather than a second graph schema. A diagram module is trusted TypeScript/TSX plus authoring defaults; it is not a portable JSON intermediate representation.

### Make the common case short

```tsx
import {
  defineDiagram, service, database, external, connect, layered,
} from 'dioram/react-flow';

export default defineDiagram({
  title: 'Checkout',
  description: 'The API stores the order and requests payment.',
  nodes: [
    service('api', { title: 'Orders API' }),
    database('orders', { title: 'Orders' }),
    external('payment', { title: 'Payment provider' }),
  ],
  edges: [
    connect('api', 'orders', { label: 'stores' }),
    connect('api', 'payment', { label: 'charges' }),
  ],
  layout: layered({ direction: 'RIGHT' }),
  inspect: true,
});
```

This should be enough to get a styled, readable, navigable preview. Recipes install consistent card types, default ports, edge styling, and the chosen palette. A helper can assign a provisional native `position` for initial layout; it does not pretend the graph is already laid out. A native graph with authored positions uses `layout: false`.

`connect` uses the helpers' default ports only when unambiguous. Multiple-port connections use native `sourceHandle` and `targetHandle`; ambiguous or missing endpoints produce diagnostics rather than guesses.

Start with a small useful set:

| Piece | Responsibility | Extension point |
| --- | --- | --- |
| `service`, `database`, `external`, `connect` | Native objects with consistent defaults | Ordinary node/edge props, custom `data`, explicit handles |
| `NodeCard`, `NodeHeader`, `NodeBody`, `StatusBadge` | Composable card structure and typography | React children, CSS/classes, arbitrary custom UI |
| `Diagram` | Canvas setup, theme, controls, inspection, lifecycle | Native React Flow props, children, registries, instance access |
| `TraceEdge`, packet and emphasis helpers | Consistent connections and optional motion | Native `EdgeProps`, custom paths, explicit progress |
| Playback hooks and transport | Deterministic steps, parameters, verdict | Caller-defined state and React components |
| Layout recipes | Initial arrangement, measurement, error handling | Native ELK options, supplied positions or caller layout function |

Avoid a large catalog of one-off infrastructure nouns. Compose queue, cache, decision, boundary, and annotation examples from shared parts; promote repeated patterns when they save authoring work. Do not wrap native components merely to rename them.

### Preserve React Flow's expressiveness

The shell must make the native path explicit. For example:

```tsx
import { Panel } from '@xyflow/react';
import { Diagram } from 'dioram/react-flow';
import checkout from './checkout.diagram';
import { RichServiceNode } from './rich-service-node';

<Diagram
  diagram={checkout}
  nodeTypes={{ 'dioram.service': RichServiceNode }}
  onNodeClick={handleNodeClick}
>
  <Panel position="top-right"><ScenarioNotes /></Panel>
</Diagram>;
```

`RichServiceNode` accepts native `NodeProps` and can use arbitrary React components and native handles. `Panel` renders inside the actual React Flow context. These are API sketches, with custom application components omitted.

The extensibility contract is testable:

- Preserve native generic node/edge types. Do not narrow all custom `data` to the built-in card shape.
- Expose native React Flow props and the actual instance through `onInit`. Do not maintain a hand-picked subset of props.
- Resolve visual defaults in this order: house defaults, recipe, instance props. Explicit registry entries override matching built-ins.
- Document callback composition; invoke caller callbacks once. Library inspection/selection handlers must not silently replace them or cancel their intended behavior.
- Support a fully controlled native graph. When the caller owns nodes/edges and change handlers, Dioram must not maintain a competing graph copy or apply layout behind their back.
- Allow `<ReactFlow>` itself in a custom figure component using the same development/build tools. A future native capability must not require a Dioram release before authors can use it.

Do not claim universal automatic styling, layout, or export for arbitrary custom components. React Flow expressiveness means those components can participate; authors may need to supply their dimensions, accessibility semantics, and static fallback.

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

In a recipe, `Diagram` can manage native graph and view state for the author. In controlled mode, the caller takes over that ownership. These are alternative modes, not two stores kept synchronized by effects.

If a parameter changes topology, such as the replica count, derive that topology on the parameter revision. Keep IDs stable for unchanged entities, reconcile removed nodes and their edges, and invalidate layout once. Ordinary dragging must not change the simulated outcome. Edits that do change meaning need an explicit program update/reset policy.

Keep scene states immutable. Never pass stored state objects to mutable helpers. Document this for renderers and listeners as well as `enter`; development freezing can detect violations without making every production frame pay for deep copying.

### Layout remains optional and inspectable

Ship a layered layout recipe in the first complete authoring workflow; do not make every author copy an ELK setup. Keep supplied positions and custom layout functions supported. `layout: false` must avoid loading a layout engine.

Selecting a layout recipe explicitly authorizes it to arrange the supplied graph. Do not infer whether a coordinate was intentional from whether it happens to equal zero. Manual positions and automatic replacement need a clear policy, not silent mixing.

The recipe's hard parts are contracts, not a new algorithm:

1. Measure after fonts are ready, or accept caller-supplied sizes. Use initialization/measurement signals, not arbitrary timeouts.
2. Map handles to globally unique port IDs; many nodes legitimately reuse a local handle named `out`.
3. Preserve parent-first ordering and convert coordinates correctly for React Flow `parentId`. Groups are not merely large rectangles. [10]
4. Apply a result only if its topology/size revision is still current. Ignore stale asynchronous results and results after unmount.
5. Preserve supplied positions unless the caller explicitly requests replacement. Do not promise general pinned-node constraints in the first helper.
6. Do not imply routing guarantees when returning only node positions. If using ELK edge sections, render those sections explicitly and invalidate them when nodes move.

For the first release, support flat layered layouts, standard cards, and custom nodes with measured or supplied sizes. Basic font-aware measurement belongs in the first authoring path. Nested boundaries, cross-boundary routing, and mixed manual/automatic positioning need separate acceptance fixtures, not a claim based on one attractive screenshot.

### Animation must survive seeking

Offer composed interactions such as inspect-on-select, a detail panel, focus/highlight, and explicit expand/collapse. Offer a packet-on-edge primitive and an emphasis primitive that share Dioram's clock. A common request animation should not require authors to calculate Bezier points or manage animation cleanup. Keep arbitrary React event handlers and animation components possible.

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

## 7. Toolchain and prototyping

Dioram should own the commands and defaults, reusing Vite and established React tooling rather than writing a bundler. The repository already uses Vite for its demo and library build; extend that implementation. Keep build/browser dependencies out of the lightweight SVG runtime.

Proposed workflow:

```sh
dioram init checkout --recipe architecture
dioram dev checkout.diagram.tsx
dioram build checkout.diagram.tsx --out build/checkout
dioram capture checkout.diagram.tsx --scenario declined --at end --format png
```

These commands do not exist yet. Their contracts should be:

| Operation | What the author avoids | Required behavior |
| --- | --- | --- |
| `init` | Hand-written package/Vite/React/CSS setup | Create a small editable example with compatible pinned dependencies; never overwrite files silently. |
| `dev` | Writing a demo app and preview controls | Hot reload, theme/viewport checks, scenario selection, playback, layout diagnostics, expandable canvas. |
| `build` | Copying assets and wiring a renderer | A deployable HTML/assets directory or an application import; preserve executable custom components. |
| `capture` | Browser/screenshot scripts per diagram | Select a named scenario and time; wait for fonts, layout and renderer readiness; emit an image plus capture metadata. |

Preview is a figure workbench, not a new full-document or review system. Retained documents still belong to briefs; reuse its host for document integration. The same figure module must run in the workbench, an ordinary React application, and a briefs document without three separate authoring APIs.

The compiler handles modules, JSX, types, asset resolution, and bundling. It does not compile a new diagram language. Accept an arbitrary React figure component as well as a `defineDiagram` recipe module. Do not require arbitrary JSX, callbacks, or React node data to serialize to JSON.

Hot reload should preserve viewport and valid manual positions by stable IDs when presentation changes. Program/topology changes need explicit invalidation and a visible reset where state cannot be preserved. Show compilation errors with source locations. If displaying the last working render, label it stale rather than passing it off as the new output.

Make quality checks useful rather than ceremonial: missing/duplicate IDs, dangling edges, missing handles, measured label overflow, missing fonts, and unsupported capture behavior. Report crossings and overlaps as layout diagnostics, not semantic proof that a diagram is wrong. Custom components can declare readiness for asynchronous content; capture must time out with an error instead of silently recording an incomplete figure.

Captures record the source/build identity, scenario, time, viewport, theme, and font/asset versions where available. Network-dependent content is not reproducible by default. Plain HTML directory output is the first packaging target; do not promise a single-file, offline, vector, or byte-identical export without tests for that output.

Diagram modules execute trusted local code. Bind previews to loopback by default, do not run unknown remote modules automatically, and do not expose a development server publicly as part of a build.

## 8. Delivery plan and decision gates

**Slice 1: prove the complete authoring path.** Compose one checkout diagram with helpers, a custom card, inspection, and a layered layout recipe. Use the shared preview/build harness and integrate the same module with the existing document host. Reuse Vite; keep experimental work isolated from unrelated changes.

Gate: start from a recipe without authoring React mounting code, CSS wiring, controls, or Vite configuration. Replace one stock node with arbitrary React content and native handles without leaving that workflow. Native props, callbacks, children, custom edges, and controlled graphs still work. At 390 px, readable content remains reachable and page scrolling is not trapped. Existing SVG imports load no React or React Flow.

**Slice 2: compose interactive narrative.** Extract the renderer-neutral scene type, implement cached selector subscriptions and controlled transport, then port the quorum view while sharing its behavior functions. Add packet/emphasis helpers. Fix invalid timeline/input contracts, stale parameter controls, and terminal-step behavior with tests.

Gate: all 25 quorum outcomes match the SVG model. Five fixed sample times produce the same model state, verdict, and normalized packet progress in both targets. Repeating a seek reproduces each renderer's own packet coordinates. Authors write no manual packet geometry or RAF cleanup for the common case. StrictMode, remounting, multiple figures, and document navigation leave no running clocks or listeners. Existing SVG scenes still typecheck and render.

**Slice 3: handle complex layouts and custom components.** Cover nested groups, measurement changes, handle identity, custom layout functions, and manual layout preservation. Add explicit routing support only with fixtures that exercise it.

Gate: stale layout results cannot overwrite a newer graph. Local handle names never collide across nodes. Rewinding a narrative does not move cards or reset the viewport. A custom component needing a native React Flow hook, portal, or edge renderer works without changes to Dioram.

**Slice 4: make publication repeatable.** Complete the scaffold/CLI commands and named-scenario capture, then check themes, reduced motion, keyboard access, print/no-JavaScript fallbacks, package consumers, and production output. The development harness from slice 1 must evolve into these commands rather than be discarded.

Gate: one source module previews, builds, embeds, and captures without copied setup. Errors are visible and failed captures are not published. SVG-only consumers load no React/React Flow/tooling dependencies. Measure shipped JavaScript and profile 25-node and 100-node fixtures with one and ten moving packets on a named machine.

Judge success by authoring tasks as well as renderer parity. Compare a stock diagram, a custom interactive node, and a scrubbed scenario with their plain React Flow equivalents. Most edits should concern the explanation, not setup. The native path must remain usable when a helper is insufficient.

## 9. Alternatives and non-goals

**Plain React Flow plus app-local components** remains a useful baseline, but does not meet the clarified goal of avoiding repeated compilation, styling, preview, and rendering setup. Repeated setup belongs in Dioram rather than a cookbook the author must reassemble each time.

**Customize LikeC4** when a diagram remains a view of an architecture model. Preserve one source of truth and its existing navigation. Dioram/React Flow serves behavior and UI beyond that contract.

**Rewrite Dioram around React Flow** is not recommended. It sacrifices the small SVG path, does not automatically migrate existing render functions, and makes simple figures pay for unnecessary machinery.

**A universal graph schema with many output backends** is not recommended. Dioram recipes should compose native React Flow values, not restrict custom components to a serialization schema or promise automatic parity between unrelated renderers.

The intended abstraction is high-level preparation and composition, with native expressiveness retained. Keep toolchain dependencies separate from the optional React Flow runtime and zero-dependency SVG entry. Keep layout presets replaceable, and preserve manual positions with an explicit no-layout mode.

Defer a general visual editor, workflow executor, collaboration, undo history, exhaustive cloud-icon catalog, automatic LikeC4 conversion, and arbitrary React-to-vector export. A useful figure workbench does not require those systems.

The implementation should start with the end-to-end checkout authoring example, not an inventory of wrappers.

A throwaway source-level experiment with checkout, retry/timeout and quorum examples is available on `poc/react-flow-authoring`. See [the prototype guide](react-flow-poc.md) for its scope, commands, and limits. It does not implement the proposed production entry point or complete the delivery gates.

## Evidence and sources

Local scope: `/Users/auk000v/dev/dioram`, branch `main`, HEAD `2253890`, including pre-existing edits to `package.json`, `src/core/geom.ts`, `src/primitives/edge.ts`, and `src/styles/dioram.css`. Those implementation edits were preserved. This proposal does not modify them.

Original evaluation verification: `bun run check`; Vite library build and declaration emission to temporary output; 40 targeted seek/quorum cases; browser desktop/mobile/dark/reduced-motion checks; direct API reproductions; Axe 4.12.1 audit. That original evaluation did not implement or verify a React Flow prototype, latency benchmark, full assistive-technology test, or production export pipeline. Later prototype evidence is recorded separately in the prototype guide.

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
