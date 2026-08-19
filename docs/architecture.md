# Architecture

Four layers, each ignorant of the one above it.

```mermaid
flowchart TD
  scene["Scene definition<br/>init + steps + render"]
  runner["SceneRunner<br/>folds steps into states, resolves a clock"]
  stage["Stage<br/>figure shell, transport, viewport gating"]
  prims["Primitives<br/>node / edge / packet / meter / ..."]
  vdom["Keyed SVG vdom<br/>identity across renders"]
  css["Tokens + primitive CSS<br/>tone and state become paint, transitions ease"]

  scene --> runner --> stage --> vdom --> css
  scene --> prims --> vdom
```

## Why a fold, not a timeline of tweens

The obvious design is a list of tweens with start times. It goes wrong the moment a reader scrubs
backwards or changes a parameter: you have to unwind side effects, and any accumulated state
drifts from where the clock says it should be.

So `SceneRunner` folds the steps once:

```
state[0] = steps[0].enter(init(params))
state[i] = steps[i].enter(state[i-1])
```

`state[i]` holds for the whole of step `i`. Playback becomes lookup: the clock picks `(index, t)`,
and rendering is `render(state[index], t)`. Consequences worth having:

- **Scrubbing is free** and exact — no replay.
- **Backwards is free** — same lookup.
- **Parameter changes are a refold**, so a slider can change the *outcome* of the scene, not just
  its appearance. The quorum demo aborts or commits purely from `failures`.
- **`enter` must be pure.** This is the one rule the engine actually enforces on you by design; it
  is called during a refold, not once per playthrough.

## Why animation lives in CSS

Two kinds of motion, deliberately handled differently:

| Kind | Example | Mechanism |
|---|---|---|
| Discrete | a replica becomes `acked` | state change between steps; CSS `transition` eases fill/stroke |
| Continuous | a packet crossing a wire | `render` reads `t` and computes a position each frame |

Keeping discrete change in CSS means primitives contain no animation code, easing is retunable from
a token (`--dio-duration`, `--dio-ease`), and reduced-motion is one media query rather than a
branch in every scene.

Packets deliberately have **no** transform transition: they are tweened per frame by the scene, and
a CSS transition would fight the clock.

## Why the vdom is keyed

Element identity is the load-bearing detail. If a re-render replaces a `<rect>`, the browser has
nothing to transition from and the easing restarts every frame — the diagram flickers instead of
moving. `core/h.ts` matches children by `key` and patches attributes in place, so the same DOM node
survives across renders and CSS can do its job.

It is ~150 lines and does exactly this much: keyed reconcile, attribute diff, stable event
listeners (the handler body is swapped behind a fixed closure, so re-rendering never detaches a
listener mid-click).

## Why tone and state, never colour

A primitive that accepts `fill="#c23b2b"` makes every figure an independent decision about what red
means. Primitives here accept:

- `tone` — semantic role: `accent`, `ok`, `wait`, `risk`, `info`, `muted`, `neutral`
- `state` — free-form lifecycle: `active`, `visited`, `offline`, `pending`, …

Both land as data attributes. `[data-tone]` resolves `--dio-tone` and `--dio-tone-fill` once, and
every child paints from those. That is what makes retheming a stylesheet edit instead of a sweep
through every scene.

One trap worth recording: `neutral` must resolve to a *structural* colour (`--dio-edge`), not to
the body ink. In a dark theme the ink is warm cream, and borrowing it for strokes turns every wire
and box outline tan.

## Stage responsibilities

Deliberately thin — build the shell, subscribe the renderer, decide when the clock runs:

- Autoplay is gated on `IntersectionObserver`, so a figure below the fold burns no frames and one
  scrolled away pauses rather than finishing unseen.
- `prefers-reduced-motion` seeks to the end. A static figure that states its final position is more
  useful than a frozen empty first frame; the transport is still there for deliberate playback.
- The SVG carries `role="img"` and a prose `aria-label` describing what the animation shows. A
  moving diagram is invisible to a screen reader otherwise.
- `.dio-stage *` is `pointer-events: none` by default; interactivity is opt-in per element.

## Layout

There is no auto-layout, on purpose. Every demo scene hand-places its geometry, because a good
technical figure is composed, not generated — and a solver that "mostly" places boxes well produces
figures that are subtly wrong in ways that are expensive to fix. `core/geom.ts` provides the maths
(anchors, edge paths with arrow angles, `column`, `grid`, easing, `phase` for staggering) and stays
out of the way.

## What is not here yet

- Text measurement is an approximation (`CHAR_W`), fine for the mono label face, wrong for
  proportional type in a badge.
- No scroll-linked playback (bind `seekProgress` to a scroll position — the engine already supports
  it, there is just no helper).
- No SSR / static-frame export. The fold makes this straightforward: render state `n` to a string.
- No framework bindings. The core is plain DOM, so an Astro island or a React `useEffect` wrapper
  is a few lines; neither is written.
