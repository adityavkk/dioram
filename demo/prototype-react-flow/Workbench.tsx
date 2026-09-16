import { useCallback, useEffect, useState } from "react";
import { Panel, useNodesState, useEdgesState, type ReactFlowInstance, type Edge } from "@xyflow/react";
import { Diagram } from "./kit/Diagram";
import { layered } from "./kit/definition";
import { StateReadout, Transport, Verdict, QuickPlay } from "./kit/transport";
import { usePlayback, usePlaybackValue } from "./kit/playback";
import { scenarios, exampleNames, type ExampleId } from "./examples/catalog";
import type { Example } from "./examples";

// Three structurally different presentations of one authored graph. Throwaway.
const variants = ["inspect", "story", "workbench"] as const;
type Variant = typeof variants[number];
const names = { inspect: "Inspect the system", story: "Follow the sequence", workbench: "Authoring workbench" };
function currentVariant(): Variant {
  const value = new URLSearchParams(location.search).get("variant");
  return variants.find((variant) => variant === value) ?? "inspect";
}

function Steps({ example }: { example: Example }) {
  const store = usePlayback();
  const index = usePlaybackValue((v) => v.frame.index, -1);
  const steps = usePlaybackValue((v) => v.steps, []);
  return <aside className="story-panel"><p className="eyebrow">{exampleNames[example.id]} walkthrough</p><h2>{example.story.title}</h2>
    <p>{example.story.description}</p>
    <ol className="steps">{steps.map((label, i) => <li key={i}>
      <button disabled={!store} aria-current={i === index ? "step" : undefined} onClick={() => store?.runner.seekStep(i)}><span>{String(i + 1).padStart(2, "0")}</span>{label}</button>
    </li>)}</ol>
  </aside>;
}
function SourcePanel({ example }: { example: Example }) {
  const [index, setIndex] = useState(0);
  const source = example.sources[index] ?? example.sources[0]!;
  return <aside className="source-panel"><div className="source-tabs">
    {example.sources.map((item, i) => <button key={item.label} aria-pressed={index === i} onClick={() => setIndex(i)}>{item.label}</button>)}
  </div><p className="source-note">{source.text.trimEnd().split("\n").length} lines · actual source · edit in your editor for hot reload</p>
    <pre tabIndex={0} aria-label={`${source.label} source`}><code>{source.text}</code></pre>
  </aside>;
}
function pageUrl(example: ExampleId, params: Record<string, string>) {
  return `?${new URLSearchParams({ example, ...params })}`;
}
export function Workbench({ example }: { example: Example }) {
  const diagram = example.diagram;
  const details = example.details;
  const Summary = example.Summary;
  const controlled = new URLSearchParams(location.search).has("controlled");
  const [manualNodes, , onNodesChange] = useNodesState(diagram.nodes.map((node) => ({ ...node, position: example.positions[node.id] ?? node.position })));
  const [manualEdges, , onEdgesChange] = useEdgesState(diagram.edges);
  const [variant, setVariant] = useState(currentVariant);
  const [selected, setSelected] = useState(example.defaultSelected);
  const [flow, setFlow] = useState<ReactFlowInstance<(typeof diagram.nodes)[number], Edge> | null>(null);
  const [dark, setDark] = useState(false);
  const [layout, setLayout] = useState<"RIGHT" | "DOWN" | "manual">(controlled ? "manual" : "RIGHT");
  const [layoutRevision, setLayoutRevision] = useState(0);
  const [arrange, setArrange] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [callbacks, setCallbacks] = useState(0);
  const [font, setFont] = useState("Loading font");
  const store = usePlayback();
  const activeStatus = usePlaybackValue((v) => v.motion.statuses?.[selected] ?? "Idle", "Static");
  const chooseVariant = useCallback((next: Variant) => {
    const url = new URL(location.href); url.searchParams.set("variant", next);
    history.replaceState(null, "", url); setVariant(next);
  }, []);
  useEffect(() => {
    document.fonts.ready.then(() => setFont(document.fonts.check('16px "Everyday Sans"') ? "Everyday Sans" : "System font fallback"));
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = dark ? "dark" : "light"; }, [dark]);
  useEffect(() => {
    const onPop = () => setVariant(currentVariant());
    const onKey = (event: KeyboardEvent) => {
      if (!import.meta.env.DEV || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable], .react-flow")) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const delta = event.key === "ArrowRight" ? 1 : -1;
      chooseVariant(variants[(variants.indexOf(variant) + delta + variants.length) % variants.length]!);
    };
    window.addEventListener("popstate", onPop); window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("popstate", onPop); window.removeEventListener("keydown", onKey); };
  }, [chooseVariant, variant]);
  useEffect(() => {
    const raf = requestAnimationFrame(() => { flow?.fitView({ padding: 0.16, minZoom: 0.8, maxZoom: 1, duration: 0 }); });
    return () => cancelAnimationFrame(raf);
  }, [variant, expanded, flow]);
  function focus(id: string) {
    setSelected(id);
    const node = flow?.getNode(id);
    if (node && flow) {
      flow.setNodes((nodes) => nodes.map((item) => ({ ...item, selected: item.id === id })));
      flow.setCenter(node.position.x + (node.measured?.width ?? 220) / 2, node.position.y + (node.measured?.height ?? 150) / 2, { zoom: 1, duration: 0 });
    }
  }
  const info = details[selected] ?? { title: selected, owner: "Author", explanation: "Native custom component." };
  const definition = { ...diagram, layout: layout === "manual" ? false as const : layered(layout) };
  return <main className={`workbench variant-${variant}${expanded ? " expanded" : ""}`}>
    <header className="masthead"><a className="wordmark" href={pageUrl(example.id, { variant: "inspect" })}>dioram<span> / lab</span></a>
      <div className="header-actions"><span className="prototype-tag">Throwaway prototype</span><button aria-pressed={dark} onClick={() => setDark(!dark)}>{dark ? "Light theme" : "Dark theme"}</button></div>
    </header>
    <nav className="example-switcher" aria-label="Animation examples">{(Object.keys(exampleNames) as ExampleId[]).map((id) => <a key={id} aria-current={id === example.id ? "page" : undefined} href={pageUrl(id, { variant, at: "0" })}>{exampleNames[id]}</a>)}</nav>
    <section className="intro"><div><p className="eyebrow">Authoring experiment / 01</p><h1>{diagram.title}</h1><p>{diagram.description}</p></div>
      <div className="thesis"><span>Compose once.</span><strong>Keep the native API.</strong><small>Same graph. Three presentations.</small></div>
    </section>
    <article className="figure-card" data-testid="capture">
      <header className="figure-heading"><div><p className="eyebrow">{String(variants.indexOf(variant) + 1).padStart(2, "0")} / {names[variant]}</p><p>Blue compute · sage state · tan external</p></div><span className="font-note">{font}</span></header>
      <div className="figure-tools"><nav aria-label="Focus a service">{Object.entries(details).map(([id, detail]) => <button key={id} aria-pressed={selected === id} onClick={() => focus(id)}>{detail.title}</button>)}</nav>
        <div className="figure-tools-actions"><QuickPlay /><button aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? "Compact canvas" : "Expand canvas"}</button></div></div>
      <div className="composition">
        {variant === "story" && <Steps example={example} />}
        {variant === "workbench" && <SourcePanel example={example} />}
        <div className="canvas-column"><Diagram
          key={example.id}
          diagram={definition} layoutRevision={layoutRevision}
          nodes={controlled ? manualNodes : undefined} edges={controlled ? manualEdges : undefined}
          onNodesChange={controlled ? onNodesChange : undefined} onEdgesChange={controlled ? onEdgesChange : undefined}
          fitView={controlled} fitViewOptions={{ minZoom: 0.8, maxZoom: 1 }}
          nodesDraggable={arrange} colorMode={dark ? "dark" : "light"}
          onInit={setFlow}
          onNodeClick={(_, node) => { setSelected(node.id); setCallbacks((n) => n + 1); }}
        ><Panel position="top-left"><span className="canvas-note">{arrange ? "Drag to arrange · memory only" : "Select to inspect · drag canvas to pan"}</span></Panel></Diagram></div>
        {variant === "inspect" && <aside className="inspector" aria-label="Service inspector"><p className="eyebrow">Selected component</p><h2>{info.title}</h2>
          <span className="inspection-status">{activeStatus}</span><p>{info.explanation}</p><dl><dt>Owner</dt><dd>{info.owner}</dd><dt>Node ID</dt><dd><code>{selected}</code></dd><dt>Rendering</dt><dd>{selected === "queue" ? "Custom React + native handle" : "Composed Dioram card"}</dd></dl>
          <button onClick={() => focus(selected)}>Focus at readable size</button>
        </aside>}
      </div>
      <Summary /><Verdict /><Transport scenarios={scenarios[example.id]} />
      <footer className="figure-footer"><span>{diagram.nodes.length} native nodes / {diagram.edges.length} native edges</span><a href={pageUrl(example.id, { controlled: "1", variant: "workbench" })}>Try caller-controlled state</a><a href={pageUrl(example.id, store ? { static: "1", variant: "inspect" } : { variant: "story" })}>{store ? "Open without a scene" : "Add narrated playback"}</a></footer>
    </article>
    <section className="workbench-controls" aria-label="Author controls">
      <div><p className="eyebrow">Try the composition</p><h2>Same workbench. Different state models.</h2><p>Switch examples and scenarios. Adjust the scene parameters. Inspect the Scene and Binding source tabs. Rearrange a card and rewind: time should not reset your layout.</p></div>
      <div className="control-fields"><label>Layout <select disabled={controlled} value={layout} onChange={(event) => setLayout(event.target.value as typeof layout)}><option value="RIGHT">Layered, left to right</option><option value="DOWN">Layered, top to bottom</option><option value="manual">Keep current positions</option></select></label>
        <label className="checkbox"><input type="checkbox" checked={arrange} onChange={(event) => setArrange(event.target.checked)} />Enable node dragging</label>
        <button onClick={() => controlled ? flow?.fitView({ minZoom: 0.8, maxZoom: 1, duration: 0 }) : setLayoutRevision((n) => n + 1)}>{layout === "manual" ? "Fit current positions" : "Run layout again"}</button>
      </div>
    </section>
    <details className="diagnostics" open={variant === "workbench"}><summary>Live state and native callback evidence</summary>
      <p>Graph owner: {controlled ? "caller, with native change handlers" : "React Flow, with default nodes"}</p>
      {controlled && <pre data-testid="controlled-nodes">{JSON.stringify(manualNodes.map(({ id, position }) => ({ id, position })), null, 2)}</pre>}
      <p>Selected: <code>{selected}</code> · Native node-click callbacks: <output data-testid="callback-count">{callbacks}</output> · View: {variant}</p><StateReadout />
    </details>
    <p className="limits">PoC only. In-memory layout. Source edits reset graph positions. No production package, visual editor, or briefs integration yet.</p>
    {import.meta.env.DEV && <nav className="prototype-switcher" aria-label="Prototype variations">
      <button aria-label="Previous variation" onClick={() => chooseVariant(variants[(variants.indexOf(variant) + 2) % 3]!)}>Previous</button>
      {variants.map((item, i) => <button key={item} aria-pressed={variant === item} onClick={() => chooseVariant(item)}>{String.fromCharCode(65 + i)}. {item === "story" ? "Walkthrough" : item === "inspect" ? "Inspect" : "Workbench"}</button>)}
      <button aria-label="Next variation" onClick={() => chooseVariant(variants[(variants.indexOf(variant) + 1) % 3]!)}>Next</button>
    </nav>}
  </main>;
}
