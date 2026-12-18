import '../src/tokens/tokens.css';
import '../src/tokens/styles.css';
import './demo.css';

import {
  ARCHETYPES,
  mountDioram,
  renderStaticSVG,
  setDioramTheme,
  validateScene,
  type ArchetypeName,
  type ControlsMode,
  type SceneSpec,
  type StageController,
  type StageMode,
} from '../src/index';

interface GalleryEntry {
  key: ArchetypeName;
  group: 'hero' | 'formal' | 'dynamic' | 'monograph';
  summary: string;
}

const GALLERY: GalleryEntry[] = [
  {
    key: 'drilldown-system',
    group: 'hero',
    summary: 'Recursive FLIP semantic zoom, click-outside/Back zoom-out, and 5-stop guided clicker tour.',
  },
  {
    key: 'two-phase-commit',
    group: 'formal',
    summary: 'Formal UML/MSC sequence diagram (par/alt fragments, activations, self-call) whose Coordinator zooms into a Harel statechart.',
  },
  {
    key: 'circuit-breaker',
    group: 'formal',
    summary: 'Formal Harel statechart with ● initial state, internal entry/do actions, bowed bidirectional arcs, and inline 5s cooldown timer.',
  },
  {
    key: 'connection-statechart',
    group: 'formal',
    summary: 'Hierarchical Harel statechart with an inline Active session compound superstate and ◉ final state.',
  },
  {
    key: 'request-response',
    group: 'dynamic',
    summary: 'Bidirectional wire with upright Key / Value payload pills sharing one narrative step.',
  },
  {
    key: 'cache-branch',
    group: 'dynamic',
    summary: 'Decision diamond with conditional hit/miss routing and upright vertical tokens.',
  },
  {
    key: 'queue-worker',
    group: 'dynamic',
    summary: 'Bounded SlotBuffer matching traveling pulse tokens 1:1 as work enqueues and drains.',
  },
  {
    key: 'waiting-timeout',
    group: 'dynamic',
    summary: 'Inline deadline timer bar with equalized sibling heights and fault-red timeout state.',
  },
  {
    key: 'load-meters',
    group: 'dynamic',
    summary: 'Borderless hairline load telemetry table synchronized directly to the timeline.',
  },
  {
    key: 'retry-loop',
    group: 'dynamic',
    summary: 'Top-mounted stadium U-arch self-loop showing fault backoff before clean commit.',
  },
  {
    key: 'enforcement-layers',
    group: 'monograph',
    summary: 'Longhand operator, agent hexagon, enforcement boundary wall, sandbox, and drill-down policy gate.',
  },
  {
    key: 'durable-log',
    group: 'monograph',
    summary: 'Append-only durable log cells with moving acked cursor and outlined agent consumer.',
  },
  {
    key: 'process-strip',
    group: 'monograph',
    summary: 'Four-stage causal pipeline strip with step-by-step dimming and stage latency sublabels.',
  },
  {
    key: 'entity-model',
    group: 'monograph',
    summary: 'Entity-relationship cardinality using crow’s-foot notation and expandable Order internals.',
  },
];

// ── Deterministic Capture Route (?capture=1&archetype=...&t=...&theme=...) ───
const params = new URLSearchParams(window.location.search);
const app = document.getElementById('app')!;

if (params.has('capture')) {
  const theme = params.get('theme') === 'dark' ? 'dark' : 'light';
  setDioramTheme(document.documentElement, theme);
  const arch = (params.get('archetype') as ArchetypeName) ?? 'drilldown-system';
  const spec = (arch in ARCHETYPES ? ARCHETYPES[arch] : ARCHETYPES['drilldown-system'])();
  const tParam = params.get('t');
  const modeParam = (params.get('mode') as StageMode) ?? (tParam !== null ? 'paused' : 'static');
  const controlsParam = (params.get('controls') as ControlsMode) ?? 'ring';

  const shell = document.createElement('main');
  shell.className = 'shell is-capture';
  const mount = document.createElement('div');
  shell.appendChild(mount);
  app.appendChild(shell);

  const ctrl = mountDioram(mount, spec, {
    mode: modeParam,
    controls: controlsParam,
    initialT: tParam !== null ? Number(tParam) : 0,
    observeVisibility: false,
  });

  // Optional drill path for capturing nested levels: ?drill=router,rules
  const drillPath = params.get('drill');
  if (drillPath) {
    for (const id of drillPath.split(',').filter(Boolean)) {
      ctrl.drillInto(id);
    }
    if (tParam !== null) ctrl.seek(Number(tParam));
  }
  (window as unknown as { __dioramCapture?: StageController }).__dioramCapture = ctrl;
} else {
  renderInteractiveApp();
}

// ── Interactive Showcase + Live Playground ───────────────────────────────────

function renderInteractiveApp(): void {
  let activeTab: 'gallery' | 'playground' = params.get('tab') === 'playground' ? 'playground' : 'gallery';
  let activeTheme: 'light' | 'dark' = params.get('theme') === 'dark' ? 'dark' : 'light';
  let activeMode: StageMode = 'play';
  let activeControls: ControlsMode = 'ring';
  let playgroundPreset: ArchetypeName = 'drilldown-system';
  let playgroundSpec: SceneSpec = ARCHETYPES[playgroundPreset]();

  setDioramTheme(document.documentElement, activeTheme);

  const controllers: StageController[] = [];
  let playgroundController: StageController | null = null;

  const shell = document.createElement('main');
  shell.className = 'shell';
  app.appendChild(shell);

  // Masthead
  const masthead = document.createElement('header');
  masthead.className = 'masthead';

  const brandCol = document.createElement('div');
  brandCol.className = 'brand-col';
  brandCol.innerHTML = `
    <div class="brand-row">
      <svg class="brand-mark" viewBox="0 0 28 28" aria-hidden="true">
        <rect x="2" y="2" width="24" height="24" rx="4.5" fill="none" stroke="currentColor" stroke-width="1.6"/>
        <rect x="6.5" y="6.5" width="15" height="15" rx="2.5" fill="none" stroke="var(--data-2)" stroke-width="1.5"/>
        <rect x="11.5" y="11.5" width="5" height="5" rx="1.4" fill="var(--ink)"/>
      </svg>
      <h1 class="brand-title">Dioram</h1>
    </div>
    <p class="brand-deck">A composable, zero-dependency SVG diagram language in the Longhand monograph grammar. Click any radial ring to pause, drag horizontally to scrub, or click double-bordered boxes to zoom inside.</p>
  `;

  const toolbar = document.createElement('div');
  toolbar.className = 'toolbar';

  // Tab switcher
  const tabGroup = document.createElement('div');
  tabGroup.className = 'seg-group';
  tabGroup.setAttribute('role', 'tablist');

  const tabGalleryBtn = document.createElement('button');
  tabGalleryBtn.className = 'seg-btn';
  tabGalleryBtn.textContent = 'Gallery';
  tabGalleryBtn.setAttribute('role', 'tab');

  const tabPlayBtn = document.createElement('button');
  tabPlayBtn.className = 'seg-btn';
  tabPlayBtn.textContent = 'Playground';
  tabPlayBtn.setAttribute('role', 'tab');

  tabGroup.append(tabGalleryBtn, tabPlayBtn);

  // Mode switcher (Live / Static print preview)
  const modeGroup = document.createElement('div');
  modeGroup.className = 'seg-group';

  const modeLiveBtn = document.createElement('button');
  modeLiveBtn.className = 'seg-btn';
  modeLiveBtn.textContent = 'Live';

  const modeStaticBtn = document.createElement('button');
  modeStaticBtn.className = 'seg-btn';
  modeStaticBtn.textContent = 'Settled print';

  modeGroup.append(modeLiveBtn, modeStaticBtn);

  // Controls style switcher (Radial ring / Step bar)
  const ctrlGroup = document.createElement('div');
  ctrlGroup.className = 'seg-group';

  const ctrlRingBtn = document.createElement('button');
  ctrlRingBtn.className = 'seg-btn';
  ctrlRingBtn.textContent = 'Radial ring';

  const ctrlBarBtn = document.createElement('button');
  ctrlBarBtn.className = 'seg-btn';
  ctrlBarBtn.textContent = 'Step bar';

  ctrlGroup.append(ctrlRingBtn, ctrlBarBtn);

  // Light / Dark toggle
  const themeBtn = document.createElement('button');
  themeBtn.type = 'button';
  themeBtn.className = 'action-btn';

  toolbar.append(tabGroup, modeGroup, ctrlGroup, themeBtn);
  masthead.append(brandCol, toolbar);

  const bodyContainer = document.createElement('div');

  const footer = document.createElement('footer');
  footer.className = 'foot';
  footer.innerHTML = `
    <span>Longhand Monograph Spread tokens (OKLCH hue 159) · Piazzolla &amp; Go Mono · Zero runtime dependencies</span>
    <span>Keys: <strong>t</strong> theme · <strong>Esc</strong> zoom out · Drag radial ring horizontally to scrub</span>
  `;

  shell.append(masthead, bodyContainer, footer);

  function syncToolbar(): void {
    tabGalleryBtn.setAttribute('aria-selected', String(activeTab === 'gallery'));
    tabPlayBtn.setAttribute('aria-selected', String(activeTab === 'playground'));
    modeLiveBtn.setAttribute('aria-pressed', String(activeMode !== 'static'));
    modeStaticBtn.setAttribute('aria-pressed', String(activeMode === 'static'));
    ctrlRingBtn.setAttribute('aria-pressed', String(activeControls === 'ring'));
    ctrlBarBtn.setAttribute('aria-pressed', String(activeControls === 'bar'));
    themeBtn.textContent = activeTheme === 'dark' ? 'Light paper' : 'Dark paper';
  }

  function destroyMounted(): void {
    for (const c of controllers) c.destroy();
    controllers.length = 0;
    playgroundController?.destroy();
    playgroundController = null;
  }

  function openInPlayground(key: ArchetypeName): void {
    playgroundPreset = key;
    playgroundSpec = ARCHETYPES[key]();
    activeTab = 'playground';
    renderView();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function buildCard(entry: GalleryEntry): HTMLElement {
    const wrap = document.createElement('article');
    wrap.className = 'card-shell';

    const stageHost = document.createElement('div');
    const spec = ARCHETYPES[entry.key]();
    const ctrl = mountDioram(stageHost, spec, {
      mode: activeMode,
      controls: activeControls,
    });
    controllers.push(ctrl);

    const meta = document.createElement('div');
    meta.className = 'card-meta';
    const left = document.createElement('span');
    left.innerHTML = `<code>${entry.key}</code> · ${entry.summary}`;
    const openBtn = document.createElement('button');
    openBtn.type = 'button';
    openBtn.className = 'link-btn';
    openBtn.textContent = 'Edit JSON';
    openBtn.addEventListener('click', () => openInPlayground(entry.key));

    meta.append(left, openBtn);
    wrap.append(stageHost, meta);
    return wrap;
  }

  function renderGallery(): void {
    bodyContainer.innerHTML = '';

    // Hero flagship semantic zoom scene
    const heroEntry = GALLERY.find((g) => g.group === 'hero')!;
    const heroWrap = document.createElement('section');
    heroWrap.className = 'hero-wrap';
    heroWrap.appendChild(buildCard(heroEntry));
    bodyContainer.appendChild(heroWrap);

    // Section 0: Formal Sequence Diagrams & Harel Statecharts
    const formHead = document.createElement('div');
    formHead.className = 'section-head';
    formHead.innerHTML = `
      <h2>Formal sequence diagrams &amp; Harel statecharts</h2>
      <p>Compiled from strongly typed sequenceDiagram() and statechart() specs, composable with FLIP zoom.</p>
    `;
    const formStack = document.createElement('section');
    formStack.style.display = 'flex';
    formStack.style.flexDirection = 'column';
    formStack.style.gap = '1.35rem';
    GALLERY.filter((g) => g.group === 'formal').forEach((e) => formStack.appendChild(buildCard(e)));

    // Section 1: Dynamic system primitives
    const dynHead = document.createElement('div');
    dynHead.className = 'section-head';
    dynHead.innerHTML = `
      <h2>Dynamic system primitives</h2>
      <p>Upright payload pills, bounded slot queues, inline timers, load tables, and self-loop retries.</p>
    `;
    const dynGrid = document.createElement('section');
    dynGrid.className = 'card-grid';
    GALLERY.filter((g) => g.group === 'dynamic').forEach((e) => dynGrid.appendChild(buildCard(e)));

    // Section 2: Longhand monograph architecture archetypes
    const monoHead = document.createElement('div');
    monoHead.className = 'section-head';
    monoHead.innerHTML = `
      <h2>Monograph architecture archetypes</h2>
      <p>Enforcement boundaries, agents, durable logs with cursors, process strips, and crow’s-foot models.</p>
    `;
    const monoGrid = document.createElement('section');
    monoGrid.className = 'card-grid';
    GALLERY.filter((g) => g.group === 'monograph').forEach((e) => monoGrid.appendChild(buildCard(e)));

    // Section 3: Seven composable layers summary
    const gramHead = document.createElement('div');
    gramHead.className = 'section-head';
    gramHead.innerHTML = `
      <h2>Seven orthogonal primitives</h2>
      <p>Every figure above compiles from one plain JSON SceneSpec with zero coordinate math.</p>
    `;
    const gramGrid = document.createElement('section');
    gramGrid.className = 'grammar-grid';
    gramGrid.innerHTML = `
      <div class="grammar-item"><h3>1. Hybrid layout</h3><p><code>row</code>, <code>column</code>, <code>branch</code>, <code>grid</code>, <code>table</code>, and <code>manual</code> with sibling height equalization.</p></div>
      <div class="grammar-item"><h3>2. Semantic nodes</h3><p>Opaque <code>box</code>, double-bordered <code>composite</code>, <code>diamond</code>, <code>agent</code> hex, <code>person</code>, <code>sandbox</code>, and <code>log</code>.</p></div>
      <div class="grammar-item"><h3>3. Edges &amp; ports</h3><p><code>directed</code>, <code>bidirectional</code>, <code>loop</code> U-arches, <code>crow</code> cardinality, and boundary pass-through ports.</p></div>
      <div class="grammar-item"><h3>4. Clipped tokens</h3><p><code>pulse</code> squares and upright <code>pill</code> badges rendered behind opaque nodes so they glide cleanly through borders.</p></div>
      <div class="grammar-item"><h3>5. Stateful widgets</h3><p>Deterministic <code>slots</code>, <code>timer</code> bars, <code>logCells</code> cursors, <code>status</code> marks, and <code>meterTable</code> rows.</p></div>
      <div class="grammar-item"><h3>6. Recursive zoom</h3><p>Any node with a <code>subgraph</code> drills down via FLIP morphing with depth-encoded frames and breadcrumbs.</p></div>
    `;

    bodyContainer.append(formHead, formStack, dynHead, dynGrid, monoHead, monoGrid, gramHead, gramGrid);
  }

  function renderPlayground(): void {
    bodyContainer.innerHTML = '';

    const wrap = document.createElement('section');
    wrap.className = 'playground';

    const editorPane = document.createElement('div');
    editorPane.className = 'editor-pane';

    const editorBar = document.createElement('div');
    editorBar.className = 'editor-bar';

    const select = document.createElement('select');
    select.className = 'preset-select';
    select.setAttribute('aria-label', 'Load archetype preset');
    for (const entry of GALLERY) {
      const opt = document.createElement('option');
      opt.value = entry.key;
      opt.textContent = `${entry.key} — ${ARCHETYPES[entry.key]().title}`;
      if (entry.key === playgroundPreset) opt.selected = true;
      select.appendChild(opt);
    }

    const formatBtn = document.createElement('button');
    formatBtn.type = 'button';
    formatBtn.className = 'action-btn';
    formatBtn.textContent = 'Format JSON';

    editorBar.append(select, formatBtn);

    const textarea = document.createElement('textarea');
    textarea.className = 'json-editor';
    textarea.spellcheck = false;
    textarea.value = JSON.stringify(playgroundSpec, null, 2);

    const diag = document.createElement('div');
    diag.className = 'diagnostics';

    editorPane.append(editorBar, textarea, diag);

    // Preview Pane
    const previewPane = document.createElement('div');
    previewPane.className = 'preview-pane';

    const previewHost = document.createElement('div');
    playgroundController = mountDioram(previewHost, playgroundSpec, {
      mode: activeMode,
      controls: activeControls,
    });

    const copyRow = document.createElement('div');
    copyRow.className = 'copy-row';

    const copyHtmlBtn = document.createElement('button');
    copyHtmlBtn.type = 'button';
    copyHtmlBtn.className = 'action-btn';
    copyHtmlBtn.textContent = 'Copy <dioram-scene> HTML';

    const copyAstroBtn = document.createElement('button');
    copyAstroBtn.type = 'button';
    copyAstroBtn.className = 'action-btn';
    copyAstroBtn.textContent = 'Copy <Dioram /> Astro MDX';

    const copySvgBtn = document.createElement('button');
    copySvgBtn.type = 'button';
    copySvgBtn.className = 'action-btn';
    copySvgBtn.textContent = 'Copy Settled SVG';

    copyRow.append(copyHtmlBtn, copyAstroBtn, copySvgBtn);

    const snippet = document.createElement('pre');
    snippet.className = 'code-snippet';

    function updateSnippet(spec: SceneSpec): void {
      snippet.textContent = `<dioram-scene controls="${activeControls}" mode="${activeMode}">\n  <script type="application/json">\n    ${JSON.stringify(spec)}\n  </script>\n</dioram-scene>`;
    }

    function flashCopied(btn: HTMLButtonElement, label: string): void {
      const orig = btn.textContent ?? label;
      btn.textContent = 'Copied';
      btn.classList.add('is-copied');
      window.setTimeout(() => {
        btn.textContent = orig;
        btn.classList.remove('is-copied');
      }, 1100);
    }

    async function copyText(text: string, btn: HTMLButtonElement): Promise<void> {
      try {
        await navigator.clipboard.writeText(text);
        flashCopied(btn, btn.textContent ?? '');
      } catch {
        // Fallback when clipboard permission is unavailable
        flashCopied(btn, btn.textContent ?? '');
      }
    }

    copyHtmlBtn.addEventListener('click', () => {
      void copyText(snippet.textContent ?? '', copyHtmlBtn);
    });

    copyAstroBtn.addEventListener('click', () => {
      const mdx = `import Dioram from 'dioram/astro';\nimport { ${camelCase(playgroundPreset)} } from 'dioram';\n\n<Dioram scene={${camelCase(playgroundPreset)}()} controls="${activeControls}" />`;
      void copyText(mdx, copyAstroBtn);
    });

    copySvgBtn.addEventListener('click', () => {
      const svg = renderStaticSVG(playgroundSpec);
      void copyText(svg, copySvgBtn);
    });

    function validateAndApply(raw: string): void {
      try {
        const parsed = JSON.parse(raw) as SceneSpec;
        const res = validateScene(parsed);
        if (!res.valid) {
          diag.className = 'diagnostics has-error';
          diag.textContent = res.errors.map((e) => `${e.path}: ${e.message}`).join('\n');
          return;
        }
        playgroundSpec = parsed;
        diag.className = 'diagnostics';
        const warnText = res.warnings.length
          ? `\nWarnings:\n${res.warnings.map((w) => `  ${w.path}: ${w.message}`).join('\n')}`
          : '';
        diag.textContent = `Valid SceneSpec (${parsed.nodes?.length ?? 0} nodes, ${parsed.edges?.length ?? 0} edges, ${parsed.steps?.length ?? 0} steps).${warnText}`;
        playgroundController?.setScene(parsed);
        updateSnippet(parsed);
      } catch (err) {
        diag.className = 'diagnostics has-error';
        diag.textContent = `JSON parse error: ${(err as Error).message}`;
      }
    }

    textarea.addEventListener('input', () => validateAndApply(textarea.value));

    select.addEventListener('change', () => {
      playgroundPreset = select.value as ArchetypeName;
      playgroundSpec = ARCHETYPES[playgroundPreset]();
      textarea.value = JSON.stringify(playgroundSpec, null, 2);
      validateAndApply(textarea.value);
    });

    formatBtn.addEventListener('click', () => {
      try {
        textarea.value = JSON.stringify(JSON.parse(textarea.value), null, 2);
      } catch {
        // leave unformatted if invalid JSON
      }
    });

    validateAndApply(textarea.value);
    previewPane.append(previewHost, copyRow, snippet);
    wrap.append(editorPane, previewPane);
    bodyContainer.appendChild(wrap);
  }

  function renderView(): void {
    destroyMounted();
    syncToolbar();
    if (activeTab === 'gallery') renderGallery();
    else renderPlayground();
  }

  // Event bindings
  tabGalleryBtn.addEventListener('click', () => {
    activeTab = 'gallery';
    renderView();
  });
  tabPlayBtn.addEventListener('click', () => {
    activeTab = 'playground';
    renderView();
  });
  modeLiveBtn.addEventListener('click', () => {
    activeMode = 'play';
    syncToolbar();
    controllers.forEach((c) => c.setMode('play'));
    playgroundController?.setMode('play');
  });
  modeStaticBtn.addEventListener('click', () => {
    activeMode = 'static';
    syncToolbar();
    controllers.forEach((c) => c.setMode('static'));
    playgroundController?.setMode('static');
  });
  ctrlRingBtn.addEventListener('click', () => {
    activeControls = 'ring';
    syncToolbar();
    controllers.forEach((c) => c.setControls('ring'));
    playgroundController?.setControls('ring');
  });
  ctrlBarBtn.addEventListener('click', () => {
    activeControls = 'bar';
    syncToolbar();
    controllers.forEach((c) => c.setControls('bar'));
    playgroundController?.setControls('bar');
  });
  themeBtn.addEventListener('click', () => {
    activeTheme = activeTheme === 'dark' ? 'light' : 'dark';
    setDioramTheme(document.documentElement, activeTheme);
    syncToolbar();
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.target instanceof HTMLTextAreaElement || ev.target instanceof HTMLInputElement || ev.target instanceof HTMLSelectElement) {
      return;
    }
    if (ev.key === 't' && !ev.metaKey && !ev.ctrlKey && !ev.altKey) {
      activeTheme = activeTheme === 'dark' ? 'light' : 'dark';
      setDioramTheme(document.documentElement, activeTheme);
      syncToolbar();
    }
  });

  renderView();
}

function camelCase(slug: string): string {
  return slug.replace(/-([a-z])/g, (_, ch: string) => ch.toUpperCase());
}
