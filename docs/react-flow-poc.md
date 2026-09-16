# React Flow authoring prototype

Status: throwaway source-level experiment on `poc/react-flow-authoring`. Not a published API or an approved production implementation. The [proposal](react-flow-proposal.md) remains the intended direction.

## Question

Can an author compose one polished interactive diagram without rebuilding a React app, while retaining native React Flow components and state ownership?

This prototype uses one checkout graph in three different presentations. It retains the existing SVG renderer and reuses the existing scene runner. Main checkout changes were not copied into the worktree or modified.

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
| `?variant=workbench` | Actual graph/custom-node source beside the graph, with live state below |
| `?scenario=slow&variant=story&at=0` | Replay a six-order burst with one slower worker and a visible backlog |
| `?static=1` | Same graph without a scene provider, transport, or clock |
| `?controlled=1&variant=inspect` | Caller-owned native nodes, edges and change handlers, with supplied positions and no ELK request |

The floating A/B/C switcher is development-only. Left/right keys switch views outside inputs and the graph. State is in memory. Graph source changes reset positions, and scene source changes reset playback; this prototype does not implement state-preserving graph reconciliation during hot reload.

## Try it

1. Select a component on the canvas. Its native `onNodeClick` callback updates the inspector once.
2. Open the fulfillment queue's consumers. This is an ordinary custom React node with unrelated `data`, its own button/state, and a native handle. Layout measures its new height.
3. Press Play above the canvas. Six numbered requests leave at staggered times. Replies travel in the opposite direction.
4. Try payment declined or slow consumer. Declined orders produce no fulfillment work. With one slower worker, three jobs remain queued at the end of the observation window.
5. Compare Rich and Minimal motion. Both use the same timeline and packet positions.
6. Scrub to 36%, move away, and return. The same packets and effects return to the same positions.
7. Enable node dragging, move a card, then rewind. Layout and viewport should remain unchanged.
8. Try the caller-controlled URL. Pointer dragging and native keyboard movement update the caller's node state. Rewinding does not reset it.
9. At a narrow viewport, use the service buttons to focus a card at 100% rather than shrinking every label to fit the whole graph.
10. Edit `demo/prototype-react-flow/checkout.diagram.tsx`. Vite updates the preview and its source panel.

## Build and capture

```sh
bun run check
bun run poc:check
bun run poc:build
bun run build:lib
bun run poc:capture --scenario slow --at 0.8 --out /tmp/checkout.png
```

`poc:build` produces `demo/prototype-react-flow/dist/`, a standalone HTML/assets directory. The same application and graph module run in development and production.

Capture requires the already-installed `agent-browser` and Chrome. It builds, starts a temporary loopback preview, selects a scenario/time, waits for layout and fonts, captures the full figure, and shuts down its own browser/server. Its JSON sidecar records the frame, source commit/dirty flag, viewport, motion preference, font availability, and hashes of built assets. `--scenario` accepts `approved`, `declined`, or `slow`. `--at end` is the default; numeric values range from 0 to 1. `--variant` accepts `inspect`, `story`, or `workbench`.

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
| `demo/prototype-react-flow/kit/playback.tsx` | Cached subscription adapter, controls, lifecycle cleanup |
| `demo/prototype-react-flow/kit/cards.tsx` | Styled native card components |
| `demo/prototype-react-flow/kit/TraceEdge.tsx` | Native-path packet positions, trails and reply direction |
| `demo/prototype-react-flow/checkout.motion.ts` | Pure packet schedules and queue/worker accounting |
| `demo/prototype-react-flow/Workbench.tsx` | Three presentation variants and caller-controlled example |
| `demo/prototype-react-flow/capture.ts` | Built-figure PNG capture and metadata |

The playback adapter deliberately retains checkout-specific types. The scene still supplies unused SVG dimensions and a no-op `render` to satisfy today's `SceneDef`. A production renderer-neutral API has not been extracted.

## Preliminary finding

The composition is useful enough to continue evaluating. The authored graph remains 24 lines. The initial custom node was 19 lines; its richer version adds queue slots and worker progress. Behavior stays in separate modules. The graph contains no React mounting, font/CSS wiring, layout measurement, or animation loop. Those concerns live in the shared prototype harness, not in each figure.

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

## Limits before production

- ELK is lazy-loaded, but large. It currently uses the bundled in-process implementation. A worker and layout/export packaging need a separate decision.
- Styles and node positions are not interchangeable with arbitrary components by magic. Custom dimensions, handle changes and accessibility still need care.
- This is flat layered positioning with native Bezier edges, not obstacle-avoiding ELK edge routing or nested groups.
- No generic CLI scaffold, source editor, briefs embedding, no-JavaScript/print fallback, or saved user edits.
- No automatic SVG migration or root `dioram/react-flow` package export. The existing SVG source is unchanged.
- Core runner validation/lifecycle issues from the evaluation remain. This prototype supplies valid browser-side scenes and avoids the terminal-step reset in its controls; it does not repair the underlying API.
- Accessibility checks have incomplete canvas contrast cases and an upstream controls ARIA review item. Zero automated violations is not a full accessibility sign-off.
- Verification uses browser probes and build/type checks, not a new regression suite. Do not promote this throwaway code directly into production.

The next decision is whether these composed APIs and the preview workbench feel useful enough to extract into supported packages. Try the three views before choosing their default presentation.
