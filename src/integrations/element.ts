import { ARCHETYPES, type ArchetypeName } from '../archetypes/index';
import type { ControlsMode, SceneSpec, StageMode } from '../ir/types';
import { validateScene } from '../ir/validate';
import { mountDioram, type StageController } from '../runtime/mount';
import type { DioramTheme } from '../tokens/theme';

/**
 * <dioram-scene> Custom Element.
 *
 * Usage:
 *   <dioram-scene archetype="drilldown-system" controls="ring"></dioram-scene>
 *
 * Or with inline JSON SceneSpec:
 *   <dioram-scene mode="play" controls="bar">
 *     <script type="application/json">{ "id": "...", "title": "...", ... }</script>
 *   </dioram-scene>
 */
export class DioramSceneElement extends HTMLElement {
  static get observedAttributes(): string[] {
    return ['archetype', 'mode', 'controls', 'theme', 'frameless', 'loop'];
  }

  private controller: StageController | null = null;
  private customSpec: SceneSpec | null = null;
  private hostEl: HTMLDivElement | null = null;

  get stage(): StageController | null {
    return this.controller;
  }

  set scene(spec: SceneSpec | null) {
    this.customSpec = spec;
    if (this.isConnected) this.remount();
  }

  get scene(): SceneSpec | null {
    return this.customSpec;
  }

  connectedCallback(): void {
    this.style.display = 'block';
    this.remount();
  }

  disconnectedCallback(): void {
    this.controller?.destroy();
    this.controller = null;
  }

  attributeChangedCallback(name: string, oldVal: string | null, newVal: string | null): void {
    if (oldVal === newVal || !this.isConnected) return;
    if (name === 'mode' && this.controller && (newVal === 'play' || newVal === 'paused' || newVal === 'static')) {
      this.controller.setMode(newVal);
      return;
    }
    if (name === 'controls' && this.controller && (newVal === 'ring' || newVal === 'bar' || newVal === 'none')) {
      this.controller.setControls(newVal);
      return;
    }
    this.remount();
  }

  private resolveSpec(): SceneSpec | null {
    if (this.customSpec) return this.customSpec;

    const script = this.querySelector('script[type="application/json"]');
    if (script?.textContent) {
      try {
        const parsed = JSON.parse(script.textContent) as SceneSpec;
        const check = validateScene(parsed);
        if (!check.valid) {
          console.warn('[dioram-scene] SceneSpec validation errors:', check.errors);
        }
        return parsed;
      } catch (err) {
        console.error('[dioram-scene] Failed to parse inline SceneSpec JSON:', err);
      }
    }

    const arch = this.getAttribute('archetype') as ArchetypeName | null;
    if (arch && arch in ARCHETYPES) {
      return ARCHETYPES[arch]();
    }

    return null;
  }

  private remount(): void {
    this.controller?.destroy();
    this.controller = null;

    const spec = this.resolveSpec();
    if (!spec) return;

    // Preserve any inline <script type="application/json"> child while rendering into a dedicated mount div
    if (!this.hostEl || !this.contains(this.hostEl)) {
      // Remove any SSR fallback markup outside the JSON script
      for (const child of Array.from(this.children)) {
        if (child.tagName === 'SCRIPT') continue;
        child.remove();
      }
      this.hostEl = document.createElement('div');
      this.hostEl.className = 'dio-element-host';
      this.appendChild(this.hostEl);
    }

    const inOverview = Boolean(this.closest('.ov-thumb, .ov-grid, dialog'));
    const modeAttr = inOverview ? 'static' : ((this.getAttribute('mode') as StageMode | null) ?? 'play');
    const controlsAttr = inOverview ? 'none' : ((this.getAttribute('controls') as ControlsMode | null) ?? 'ring');
    const themeAttr = this.getAttribute('theme') as DioramTheme | null;
    const frameless = this.hasAttribute('frameless') && this.getAttribute('frameless') !== 'false';
    const loop = this.getAttribute('loop') !== 'false';

    this.controller = mountDioram(this.hostEl, spec, {
      mode: modeAttr,
      controls: controlsAttr,
      theme: themeAttr ?? undefined,
      frameless,
      loop,
    });
  }
}

export function registerDioramElement(tagName = 'dioram-scene'): void {
  if (typeof customElements !== 'undefined' && !customElements.get(tagName)) {
    customElements.define(tagName, DioramSceneElement);
  }
}

// Auto-register when imported in a browser context
registerDioramElement();
