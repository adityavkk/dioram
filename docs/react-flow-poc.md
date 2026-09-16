# React Flow authoring prototype

Status: throwaway source-level experiment on `poc/react-flow-authoring`. Not a published API or an approved production implementation. The [proposal](react-flow-proposal.md) remains the intended direction.

## Question

Can an author compose one polished interactive diagram without rebuilding a React app, while retaining native React Flow components and state ownership?

The prototype includes checkout, retry/timeout, and quorum graphs. Each graph uses the same three presentations. The existing SVG renderer and scene runner remain unchanged. Main checkout changes were not copied into the worktree or modified.

## Run

From this branch's worktree:

```sh
bun run poc
```

The command installs the prototype's locked dependencies and starts Vite at `http://127.0.0.1:5182/`. React, React Flow, and ELK are isolated in `demo/prototype-react-flow/package.json`. Nothing is installed globally.

The preview copies authorized local Everyday Sans files from `~/.config/d2/fonts/` into an ignored asset directory. If those files are absent, it warns and uses the system font fallback. Do not commit or redistribute the copied font files without authorization.

| URL query | What to compare |
| --- | --- |
| `?variant=inspect` | Canvas with service navigation and a detail panel |
| `?variant=story` | Step list, shared graph, seekable batch and conclusion |
| `?variant=workbench` | Actual Graph, Scene and Binding source tabs beside the graph, with live state below |
| `?scenario=slow&variant=story&at=0` | Replay a six-order burst with one slower worker and a visible backlog |
| `?example=retry&variant=story&at=0` | Follow deadlines and backoff until an acknowledgement or the attempt limit |
| `?example=quorum&variant=story&at=0` | Count delivered acknowledgements from three replicas |
| `?p.count=12&variant=inspect&at=0.8` | Inspect a larger checkout batch |
| `?static=1` | Same graph without a scene provider, transport, or clock |
| `?controlled=1&variant=inspect` | Caller-owned native nodes, edges and change handlers, with supplied positions and no ELK request |

The floating A/B/C switcher is development-only. Left/right keys switch views outside inputs and the graph. State is in memory. Graph source changes reset positions, and scene source changes reset playback; this prototype does not implement state-preserving graph reconciliation during hot reload.

## Try it

1. Select a component on the canvas. Its native `onNodeClick` callback updates the inspector once.
2. Open the fulfillment queue's consumers. This is an ordinary custom React node with unrelated `data`, its own button/state, and a native handle. Layout measures its new height.
3. Press Play above the canvas. Numbered requests leave at staggered times. Replies travel in the opposite direction. Change Batch size from 1 to 12; the default is 6.
4. Try payment declined or slow consumer. Declined orders produce no fulfillment work. With one slower worker, three jobs remain queued at the end of the observation window.
5. Compare Rich and Minimal motion. Both use the same timeline and packet positions.
6. Scrub to 36%, move away, and return. The same packets and effects return to the same positions.
7. Enable node dragging, move a card, then rewind. Layout and viewport should remain unchanged.
8. Try the caller-controlled URL. Pointer dragging and native keyboard movement update the caller's node state. Rewinding does not reset it.
9. At a narrow viewport, use the service buttons to focus a card at 100% rather than shrinking every label to fit the whole graph.
10. Switch to Retry / timeout or Quorum. Compare the Scene and Binding source tabs. Change the maximum attempts or required acknowledgements, then replay.
11. Edit `demo/prototype-react-flow/checkout.diagram.tsx`. Vite updates the preview and its source panel.

## Build and capture

```sh
bun run check
bun run poc:check
bun run --cwd demo/prototype-react-flow check:models
bun run poc:build
bun run build:lib
bun run poc:capture --scenario slow --at 0.8 --out /tmp/checkout.png
bun run poc:capture --example retry --scenario recovered --at 0.32 --variant story --out /tmp/retry.png
bun run poc:capture --example quorum --scenario all --at 0.535 --variant story --out /tmp/quorum.png
```

`poc:build` produces `demo/prototype-react-flow/dist/`, a standalone HTML/assets directory. The same application and graph module run in development and production.

Capture requires the already-installed `agent-browser` and Chrome. It builds, starts a temporary loopback preview, selects a scenario/time, waits for layout and fonts, captures the full figure, and shuts down its own browser/server. Its JSON sidecar records the frame, source commit/dirty flag, viewport, motion preference, font availability, and hashes of built assets. `--example` accepts `checkout` (default), `retry`, or `quorum`. Their scenario IDs are `approved/declined/slow`, `recovered/timeout/immediate`, and `all/two/one/none`, respectively. `--at end` is the default; numeric values range from 0 to 1. `--variant` accepts `inspect`, `story`, or `workbench`.

This is raster output. It is not a vector exporter or a claim of byte-identical browser rendering. The installed browser CLI needs the complete element inside the viewport for reliable element capture, so the command expands the viewport height before capturing.

## Implementation boundary

| File | Purpose |
| --- | --- |
| `demo/prototype-react-flow/checkout.diagram.tsx` | Authored native graph, helpers, custom node registration, layout choice |
| `demo/prototype-react-flow/QueueNode.tsx` | Native `NodeProps` and handles, arbitrary custom data/content |
| `demo/prototype-react-flow/checkout.scene.ts` | Pure checkout steps using the existing engine |
| `demo/prototype-react-flow/kit/definition.ts` | Small native-object helper experiment |
| `demo/prototype-react-flow/kit/Diagram.tsx` | Defaults plus native generic React Flow props and children |
| `demo/prototype-react-flow/kit/layout.tsx` | Lazy ELK import, font/size measurement, handle mapping and stale-result rejection |
| `demo/prototype-react-flow/kit/playback.tsx` | Typed playback factory, cached selectors, validated parameter updates, lifecycle cleanup |
| `demo/prototype-react-flow/kit/transport.tsx` | Shared controls and diagnostic state readout |
| `demo/prototype-react-flow/kit/program.ts` | Author-side scene type without SVG fields |
| `demo/prototype-react-flow/kit/schedule.ts` | Timing windows, sequencing, staggering and worker scheduling |
| `demo/prototype-react-flow/kit/packets.ts` | Named packet trains and causal request/reply pairs |
| `demo/prototype-react-flow/kit/motion.ts` | Optional presentation projection for built-in cards and edges |
| `demo/prototype-react-flow/kit/cards.tsx` | Styled native card components |
| `demo/prototype-react-flow/kit/TraceEdge.tsx` | Native-path packet positions, trails and reply direction |
| `demo/prototype-react-flow/checkout.motion.ts` | Checkout-specific queue accounting using shared scheduling helpers |
| `demo/prototype-react-flow/checkout.playback.ts` | Checkout scene binding |
| `demo/prototype-react-flow/examples/` | Independently typed retry and quorum examples, summaries and workbench registration |
| `demo/prototype-react-flow/checks/authoring.ts` | Repeatable scheduling and scenario assertions |
| `demo/prototype-react-flow/Workbench.tsx` | Three presentation variants and caller-controlled example |
| `demo/prototype-react-flow/capture.ts` | Built-figure PNG capture and metadata |

`createPlayback` has no checkout imports. Its optional projection supplies motion to built-in cards and edges without imposing a domain-state schema. The private adapter still supplies unused SVG dimensions and a no-op `render` for today's `SceneRunner`. The author-side `SceneProgram` omits those fields; a production renderer-neutral package has not been extracted.

## Author an animation

The APIs in this section are implemented inside the prototype, not published package exports. Paths are relative to `demo/prototype-react-flow/`.

### Schedule packets without positional arguments

`kit/packets.ts` provides named options and an explicit count:

```ts
const requests = train("request", {
  count: 6,
  direction: "forward",
  start: 0.03,
  duration: 0.28,
  stagger: 0.065,
});

const requestsAndReplies = exchange({
  count: 6,
  requestDuration: 0.28,
  processing: 0.08,
  replyDuration: 0.25,
});
```

All helper times are fractions of the current step. A duration of `0.25` occupies one quarter of that step; `Step.duration` remains milliseconds. `exchange` schedules each reply after its request arrives and its processing interval ends.

Omit `stagger` to choose spacing that fits the remaining step time. Explicit schedules that exceed the step throw rather than lose packets silently. Supply distinct `id` prefixes when combining multiple trains on one edge. Labels are configurable; they need not be order numbers.

For other timing patterns, use `sequence` for consecutive windows, `after` for a dependent window, and `workerPool` for jobs assigned to available workers. These functions return timing data. They do not start timers or mutate a queue when a packet arrives.

### Bind a typed scene once

`examples/retry.playback.ts` contains the binding:

```ts
import { createPlayback } from "../kit/playback";
import { retryScene, retryMotion } from "./retry.scene";

export const retryPlayback = createPlayback(retryScene, {
  project: retryMotion,
});
```

`retryScene` owns `RetryState`, which has attempts and deadlines rather than checkout fields. `retryMotion` maps a frame to optional `flights`, `activity`, and `statuses`, keyed by native edge/node IDs. Omit `project` when custom components render the state themselves.

The workbench mounts the binding's `Playback` provider around the diagram and controls. Custom hosts can use the same composition inside `MotionPreferences`; imports and the surrounding host are omitted here:

```tsx
<retryPlayback.Playback initialProgress={0}>
  <Diagram diagram={retryDiagram} />
  <RetrySummary />
  <Transport scenarios={scenarios.retry} />
</retryPlayback.Playback>
```

Initial parameters and progress apply on mount. Update parameters through `usePlayback` when a provider is present, or key/remount the provider when opening a different document. Parameter updates reject unknown names, non-finite values, values outside their range, and values outside their declared step.

### Read derived state in ordinary React components

A condensed selector from `examples/summaries.tsx`:

```tsx
const attempts = retryPlayback.useSceneValue(
  ({ state, t }) => retryAt(state, t).attempts,
  [],
);
```

The hook infers `RetryState`. Each selector result is cached for its frame snapshot, so returning a new array or object does not cause an external-store render loop. Two bindings can hold different state types and independent clocks. State does not need to be JSON-compatible; the workbench's diagnostic readout is deliberately lossy for functions and cycles.

Keep state transformations, projections and selectors pure. Derive effects from the frame rather than independent timers. Custom effects must respect `useMotionPreferences`. Native React Flow components and caller-owned graph state remain available.

The remaining authoring cost is domain logic. You still write the retry policy or quorum rule, then map its derived motion to graph IDs. Adding an example also requires local workbench registration. There is no generic protocol simulator or scaffold CLI.

## Preliminary finding

The checkout graph remains 24 lines. The initial custom node was 19 lines; its richer version adds queue slots and worker progress. Behavior stays in separate modules. The graph contains no React mounting, font/CSS wiring, layout measurement, or animation loop. Those concerns live in the shared prototype harness, not in each figure.

Native extension worked for a custom data shape and component, native handles, a `Panel` child, click callbacks, controlled graph state, pointer dragging, and keyboard movement. This does not prove compatibility with every React Flow feature.

Two integration failures were caught during the experiment:

- A thicker declined-status border changed card height, causing layout and viewport movement during seeking. The badge now keeps fixed geometry. Repeated seeks preserve node/packet positions and viewport.
- Browser element screenshots left off-screen figure regions blank. Capture now increases viewport height to contain the figure before taking the image.

## Initial verification and retained evidence

Initial runtime commit: `9573cde`. These captures retain the original single-order behavior. All three production captures record that clean source revision and their built-asset hashes. The development mobile screenshots include the prototype switcher.

- [Inspect, at 45%](media/react-flow-poc/inspect-built.png), [declined walkthrough](media/react-flow-poc/story-built.png), [source workbench](media/react-flow-poc/workbench-built.png).
- [Mobile light](media/react-flow-poc/mobile-light-full.png), [mobile dark](media/react-flow-poc/mobile-dark-full.png).
- [Probe results and build measurements](media/react-flow-poc/verification.json). Full Axe responses and capture sidecars live beside the images.

Verified: source hot reload, custom-node expansion, native callback delivery, both payment outcomes, repeated packet seeks, real-time play/pause, controlled pointer/keyboard movement, preserved layout/viewport on rewind, and static rendering without a scene. The caller-controlled page requested no ELK resource. The 390 px view had no page overflow and could focus a full card at 100%; wheel input over the graph still scrolled the page.

Axe 4.12.1 reported zero violations in light desktop, light mobile, and dark mobile samples. Two categories remained incomplete: canvas text contrast and an upstream controls ARIA attribute. These samples are not an accessibility certification.

The initial Vite build reported **139.65 kB gzip** for the complete prototype application's initial JavaScript, plus **438.36 kB gzip** for lazy ELK. CSS adds **6.35 kB gzip**. Three local TTF files total **334,228 uncompressed bytes**. The unchanged SVG library built from this worktree is **8.29 kB gzip**. These are different outputs, not an isolated renderer benchmark or a comparison with the dirty main checkout.

## Richer animation follow-up

Runtime commit: `96a426e`. Open `?variant=story&at=0` and press Play. The same graph now follows six example orders through seven stages. This is an authored batch, not aggregate production traffic.

- Requests have numbered heads and short trails. Acknowledgements return along the same connection with an offset to keep opposite directions legible.
- Nodes show activity labels and a processing halo. Queue slots lift on arrival, then change as workers handle their orders.
- The queue summary separates queued, working and handled jobs. A declined payment never creates a fulfillment job. The slow scenario ends with three handled jobs and three still queued.
- Every effect is derived from the scene frame. There are no independent CSS animation timers. Minimal removes decoration without changing time. Reduced motion suppresses moving markers and lifts; changing that system preference also pauses playback.

Packet arrival and queue occupancy share one schedule in `checkout.motion.ts`. Native edge paths are sampled when geometry changes, rather than measured on every clock tick. Fixed card geometry prevents activity text or slot movement from triggering layout during seeking.

The visual cost is a busier graph. Numbered heads remain small when the whole graph is fitted, so the service-focus controls still matter on a phone. The batch groups operations into readable stages instead of modeling every possible interleaving.

Retained production frames use clean runtime `96a426e`, with motion settings and asset hashes in their sidecars:

- [Concurrent requests and replies](media/react-flow-poc/richer-motion/request-replies.png).
- [Declined replies](media/react-flow-poc/richer-motion/declined-replies.png).
- [One slower worker and a backlog](media/react-flow-poc/richer-motion/slow-consumer.png).
- [Dark mobile with reduced motion](media/react-flow-poc/richer-motion/mobile-dark-reduced.png).
- [Probe results](media/react-flow-poc/richer-motion/verification.json).

Checks covered 2,121 sampled model frames and 54 request/reply pairs. Browser probes sampled 42 frames across the three scenarios and repeated seeks with unchanged node positions and viewport. Play advanced the clock; pause held all packet, halo and slot geometry over 12 animation frames. Scenario source edits and restoration updated the preview. Static and caller-controlled modes still worked without introducing a scene or ELK request, respectively.

Light desktop and dark mobile Axe samples reported zero violations. Canvas contrast and the upstream controls ARIA attribute remain incomplete review items. This is still probe-based evidence, not a regression suite or accessibility certification.

The richer production application measures **143.30 kB gzip** of initial JavaScript and **7.09 kB gzip** of CSS. Lazy ELK stays **438.36 kB gzip**. No dependencies, root SVG source, or unrelated main-checkout changes were added.

## Reusable authoring follow-up

Runtime commit: `e4a4864`. The shared helpers now support three independently typed examples:

- Checkout accepts 1 to 12 orders. The queue and publication packets use the same schedules. The slow scenario handles up to three orders within its observation window.
- Retry/timeout supports 1 to 4 attempts. An acknowledgement stops subsequent attempts. A timeout leaves the remote outcome unknown; this is a caller-observation example, not an idempotency implementation.
- Quorum sends three concurrent requests. Acknowledgements count only when they reach the coordinator. At 53.5% with three available replies and a threshold of two, quorum is reached while the last reply is still in flight. This is a threshold demonstration, not a consensus algorithm.

The model command checks **28,684 sampled frames**. It covers all checkout sizes and scenarios, 20 retry parameter combinations, and 12 quorum combinations. Assertions cover reply causality, packet conservation and worker accounting. The source is retained in `checks/authoring.ts` so the checks can be rerun.

Browser probes sampled **110 frames across ten presets**, plus the 12-order case. Repeated seeks preserved state, packet geometry, node positions and viewport. A separate fixture verified independent typed bindings with bigint, function and circular state, fresh array/object selectors, unique timeline IDs and invalid parameter rejection.

Playback, pause, Rich/Minimal equivalence, parameter controls and scene-source hot reload/restoration passed. All examples retained static and caller-controlled modes; the latter requested no ELK resource. Native keyboard movement and its single click callback still worked, and seeking preserved caller-owned positions. Capture review found labels hiding packets. Labels retain their native path position. Moving packets render above annotations in the native portal. In 808 sampled frames across both layout directions, no visible packet center was hidden by a label. This preserves visibility at crossings without adding a label-layout solver. At 390 px, the focused 12-order queue fit without page overflow. Changing reduced motion paused playback and removed moving cues.

Retained evidence:

- [Retry acknowledgement](media/react-flow-poc/reusable-authoring/retry-ack.png).
- [Quorum reached before the final reply](media/react-flow-poc/reusable-authoring/quorum-in-flight.png).
- [Retry source workbench](media/react-flow-poc/reusable-authoring/retry-workbench.png).
- [Dark mobile, 12 orders and reduced motion](media/react-flow-poc/reusable-authoring/mobile-dark.png).
- [Verification and build measurements](media/react-flow-poc/reusable-authoring/verification.json).

The three built captures identify clean runtime `e4a4864`, loaded Everyday Sans, and their built-asset hashes. The mobile image is a development screenshot with its variation switcher. Screenshots show selected frames, not animation cadence.

Sampled light desktop and dark mobile Axe scans reported zero violations, with two incomplete categories. Canvas contrast and the upstream controls ARIA attribute still need manual review. This evidence does not certify accessibility or provide a full browser regression suite.

The complete three-example application measures **151.27 kB gzip** of initial JavaScript and **7.27 kB gzip** of CSS. Lazy ELK remains **438.36 kB gzip**; the unchanged SVG library remains **8.29 kB gzip**. No dependencies or lockfiles changed. Main checkout's original diff remained byte-for-byte unchanged.

## Limits before production

- ELK is lazy-loaded, but large. It currently uses the bundled in-process implementation. A worker and layout/export packaging need a separate decision.
- Styles and node positions are not interchangeable with arbitrary components by magic. Custom dimensions, handle changes and accessibility still need care.
- This is flat layered positioning with native Bezier edges, not obstacle-avoiding ELK edge routing or nested groups.
- No generic CLI scaffold, source editor, briefs embedding, no-JavaScript/print fallback, or saved user edits.
- No automatic SVG migration or root `dioram/react-flow` package export. The existing SVG source is unchanged.
- Scene parameters still use the existing engine's numeric range/toggle model. Domain state itself can have any type.
- Labels can still overlap graph content. Packet paint order prevents labels from hiding moving heads; this is not global collision-free label layout.
- Core runner validation/lifecycle issues from the evaluation remain. This prototype supplies valid browser-side scenes and avoids the terminal-step reset in its controls; it does not repair the underlying API.
- Accessibility checks have incomplete canvas contrast cases and an upstream controls ARIA review item. Zero automated violations is not a full accessibility sign-off.
- Repeatable model checks cover scheduling and scenario invariants. Browser verification still uses probes, not a maintained end-to-end regression suite. Do not promote this throwaway code directly into production.

The next decision is whether these composed APIs and the preview workbench feel useful enough to extract into supported packages. Compare the three examples and their source tabs before choosing which APIs to support.
