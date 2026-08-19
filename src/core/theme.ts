/**
 * Theming.
 *
 * Every primitive paints exclusively from `--dio-*` custom properties, so a
 * theme is just a bag of values written onto a host element — no rebuild, no
 * re-render, and it inherits into nested figures. `tokens.css` ships the
 * defaults (and the dark flip); these presets exist for when you want to
 * override at runtime, or scope one figure to a different palette.
 */

export interface Theme {
  bg: string;
  paper: string;
  paperAlt: string;
  card: string;
  ink: string;
  inkSoft: string;
  inkFaint: string;
  muted: string;

  accent: string;
  accentSoft: string;
  accentFill: string;
  /** Reserved for the travelling pulse, and nothing else. */
  spark: string;
  sparkGlow: string;
  /** Text sitting on a solid accent fill. */
  onAccent: string;
  /** The warm chip family: reasons, predicates, prices. */
  warmFill: string;

  line: string;
  lineStrong: string;
  edge: string;
  lane: string;

  toneOk: string;
  toneWait: string;
  toneRisk: string;
  toneInfo: string;

  fontMono: string;
  fontSans: string;

  radius: string;
  nodeRadius: string;
  slotRadius: string;
  chipRadius: string;
  duration: string;
  ease: string;
  labelTracking: string;

  typeLabel: string;
  typeTitle: string;
  typeHeader: string;
  typeCounter: string;
}

export type ThemeOverrides = Partial<Theme>;

const toVar = (key: string): string => `--dio-${key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`)}`;

/** Write theme values onto an element as inline custom properties. */
export function applyTheme(el: HTMLElement, theme: ThemeOverrides): void {
  for (const [key, value] of Object.entries(theme)) {
    if (value === undefined) continue;
    el.style.setProperty(toVar(key), value);
  }
}

/** Remove previously applied overrides, falling back to the stylesheet. */
export function clearTheme(el: HTMLElement, theme: ThemeOverrides): void {
  for (const key of Object.keys(theme)) el.style.removeProperty(toVar(key));
}

/**
 * The default: warm paper, Bentonville navy ink, one true-blue accent, spark
 * gold reserved for the single "this is the point" mark. Mirrors the tokens in
 * `tokens.css`, so applying it explicitly is a no-op — it is here as the
 * documented starting point for a fork.
 */
export const briefsTheme: Theme = {
  bg: "#FBFAF7",
  paper: "#FBFAF7",
  paperAlt: "#F4F1E9",
  card: "#FFFDF9",
  ink: "#001E60",
  inkSoft: "#4A5B82",
  inkFaint: "#DDE6F1",
  muted: "#6b7794",

  accent: "#0053E2",
  accentSoft: "#A9DDF7",
  accentFill: "#E8F4FB",
  spark: "#FFC220",
  sparkGlow: "rgba(255, 194, 32, 0.65)",
  onAccent: "#FBFAF7",
  warmFill: "#F4F1E9",

  line: "#D6E5F1",
  lineStrong: "#9FB6D4",
  edge: "#4A5B82",
  lane: "#C4D6E8",

  toneOk: "#2a8703",
  toneWait: "#b8860b",
  toneRisk: "#c23b2b",
  toneInfo: "#0053E2",

  fontMono: '"JetBrains Mono", "SF Mono", ui-monospace, Menlo, monospace',
  fontSans: '"Everyday Sans", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif',

  radius: "12px",
  nodeRadius: "8",
  slotRadius: "6",
  chipRadius: "4",
  duration: "420ms",
  ease: "cubic-bezier(0.32, 0.72, 0, 1)",
  labelTracking: "0.14em",

  typeLabel: "9.5px",
  typeTitle: "12.5px",
  typeHeader: "10.5px",
  typeCounter: "26px",
};

/** A neutral grey-and-amber alternative, to prove the palette is not welded in. */
export const slateTheme: Theme = {
  ...briefsTheme,
  bg: "#F7F7F5",
  paper: "#F7F7F5",
  paperAlt: "#EEEEEA",
  card: "#FFFFFF",
  ink: "#1C1F24",
  inkSoft: "#5A6069",
  inkFaint: "#E2E3E0",
  muted: "#797F88",

  accent: "#B4530A",
  accentSoft: "#E8B98A",
  accentFill: "#FBF0E4",
  spark: "#2F6E8F",
  sparkGlow: "rgba(47, 110, 143, 0.55)",
  onAccent: "#FFFFFF",
  warmFill: "#EEEEEA",

  line: "#DEDFDB",
  lineStrong: "#B3B6B0",
  edge: "#6B7079",
  lane: "#D3D5D0",

  toneOk: "#2F6E3B",
  toneWait: "#96702A",
  toneRisk: "#A93425",
  toneInfo: "#3C6E9E",

  fontSans: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
};

export const themes = { briefs: briefsTheme, slate: slateTheme };
export type ThemeName = keyof typeof themes;
