# dioram

Animated SVG diagrams for technical writing. A primitive kit plus a deterministic scene engine,
in about 1,400 lines with no runtime dependencies.

<p align="center">
  <img src="docs/media/object-walk.gif" alt="A client walks an object graph held in a remote store. Objects known but not yet fetched appear as dashed placeholders; each request crosses a wire and its response reveals the next round of lookups. Counters track objects, round trips and wall time." width="900">
</p>

## Install

```bash
npm install dioram
```

```ts
import "dioram/tokens.css";
import "dioram/styles.css";
```

## Quickstart

A scene is an initial state plus ordered steps that transform it. You write `render`; the engine
handles the clock, the transport controls, and playback.

```ts
import { defineScene, mount, node, edge, packet, pulse, lerp, easeInOut } from "dioram";

interface State { sent: boolean }

const ping = defineScene<State>({
  id: "ping",
  title: "One request",
  description: "A client sends a request to a server and receives a response.",
  width: 600,
  height: 200,

  init: () => ({ sent: false }),

  steps: () => [
    { label: "idle" },
    { label: "request", enter: (s) => ({ ...s, sent: true }) },
  ],

  render: ({ state, t }) => [
    node({ key: "client", x: 40, y: 70, w: 140, h: 60, title: "client" }),
    node({
      key: "server", x: 420, y: 70, w: 140, h: 60, title: "server",
      tone: "accent", state: state.sent ? "active" : undefined,
    }),
    edge({ key: "wire", from: { x: 180, y: 100 }, to: { x: 420, y: 100 }, hot: state.sent }),
    state.sent && pulse({ key: "spark", x: lerp(190, 410, easeInOut(t)), y: 100 }),
  ],
});

mount(document.querySelector("#figure")!, ping);
```

`mount` returns `{ runner, el, destroy }`. Autoplay is gated on viewport visibility, and readers who
prefer reduced motion get the final state instead of an empty first frame.

## How it works

**A scene is a fold, not an animation script.** Steps are folded once into concrete states, so
`states[i]` holds for the whole of step `i`. Playback is then pure lookup: a clock picks
`(index, t)` and rendering is `render(states[index], t)`.

This makes scrubbing, stepping backwards, restarting and changing a parameter the same operation.
Nothing accumulates, so nothing drifts.

**Primitives take a tone and a state, never a colour.** Both land as data attributes, and the
stylesheet turns them into paint. Retheming is a stylesheet edit rather than a sweep through every
figure.

**Animation lives in CSS.** Discrete change (a node becomes `active`) is a state change between
steps that CSS transitions ease. Continuous motion (a pulse crossing a wire) reads `t`, the 0..1
progress within the current step. No scene contains animation code.

## Interactive parameters

Declared parameters render as controls, and changing one refolds the scene. A parameter can
therefore change the outcome, not just the appearance:

```ts
params: [
  { id: "replicas", label: "Replicas", min: 2, max: 6, value: 4,
    format: (v) => `Replicas: ${v} (cluster of ${v + 1})` },
  { id: "failures", label: "Offline", min: 0, max: 4, value: 0 },
],
steps: (params) => { /* branch on params: quorum met, or not */ },
```

Below, three of four replicas are unreachable, so the same animation ends in an abort:

<p align="center">
  <img src="docs/media/quorum-write.gif" alt="A quorum replicated write. The leader proposes to four replicas; three are offline and never acknowledge. The vote count falls short of the quorum threshold and the write aborts." width="900">
</p>

## Verdicts

An optional `verdict(frame)` returns the claim the current frame is making, rendered under the
figure. A diagram that moves is easy to watch and hard to conclude from:

```ts
verdict: ({ state, params }) =>
  state.crashed
    ? `${state.lost.length} records were acknowledged and are now gone.`
    : `${state.durable.length} records on ${state.fsyncs} fsyncs.`,
```

<p align="center">
  <img src="docs/media/group-commit.gif" alt="Write-ahead log group commit. Records accumulate in a volatile buffer and each batch is carried to durable storage by a single fsync. Counters track records durable, fsyncs issued, and records acknowledged but not yet durable." width="900">
</p>

## Primitives

| Primitive | Use |
|---|---|
| `node` | A titled card: a service, a store, a replica. |
| `slot` | A small labelled cell: log entry, cache line, object. `placeholder` marks one that is known but not yet fetched. |
| `edge` / `lane` | Connectors. Curved by default, or `line` / `elbow`. `hot` lights the wire carrying traffic; `progress` draws it on. |
| `pulse` | The travelling spark. Reserved for one thing per figure. |
| `packet` | A labelled message in flight. |
| `chip` | An inverting label. `policy` for identifiers, `reason` for the predicate that cut something. |
| `badge` | A pill: a ref name, a status, a count. |
| `label` | Standalone type: headings and annotations. |
| `counter` | A large number with a caption. |
| `meter` | A bar: buffer fill, quorum progress, replication lag. |
| `phaseStrip` | Segmented protocol phases. |
| `frame` | A titled region grouping nodes into a zone. |

Geometry helpers (`anchor`, `bezierPath`, `pointOnBezier`, `column`, `grid`, `phase`, `easeInOut`)
are exported for hand-placing layouts. There is no auto-layout: a good technical figure is composed,
not generated.

## Theming

Every primitive paints from `--dio-*` custom properties. Three ways to change them, cheapest first:

```css
/* 1. Globally */
:root { --dio-accent: #B4530A; --dio-paper: #F7F7F5; }
```

```ts
/* 2. At runtime, whole or partial */
import { applyTheme, slateTheme } from "dioram";
applyTheme(document.body, slateTheme);
applyTheme(document.body, { accent: "#7A2E8C" });
```

```ts
/* 3. Scoped to one figure */
mount(el, scene, { theme: { accent: "#2F6E3B" } });
```

Dark mode is the same token names with dark values, applied via `[data-theme="dark"]` or
`prefers-color-scheme`. No component carries a second theme. All three take effect without a
re-render.

## API

```ts
mount(host, scene, options?): Stage
// options: { autoplay?, controls?, pauseOffscreen?, theme? }

stage.runner.play() / pause() / toggle()
stage.runner.next() / prev() / restart() / end()
stage.runner.seekStep(i) / seekProgress(0..1)
stage.runner.setParam(id, value)
stage.runner.subscribe(frame => {})   // returns an unsubscribe
stage.destroy()
```

`enter` must be pure: it is called during a refold, not once per playthrough.

## Accessibility

Each figure is `role="img"` with the scene's `description` as its label, so a moving diagram is not
invisible to a screen reader. Transport controls are real buttons and inputs. Under
`prefers-reduced-motion` the stage seeks to the final state and does not autoplay; the transport
still works for deliberate playback.

## Development

```bash
bun install
bun run dev          # demo at http://localhost:5178
bun run check        # typecheck
bun run build:lib    # library + type declarations
./scripts/record.sh  # regenerate the animations above
```

`src/` is the library. `demo/scenes/` holds the three figures shown here.
See [docs/architecture.md](docs/architecture.md) for the design rationale.

## Status

Prototype. The core is stable; the primitive set will grow. Not yet published to npm.

MIT
