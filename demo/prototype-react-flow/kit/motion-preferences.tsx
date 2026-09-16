import { createContext, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";

type MotionStyle = "rich" | "minimal";
const Context = createContext({ style: "rich" as MotionStyle, reduced: false, setStyle: (_style: MotionStyle) => {} });
const query = "(prefers-reduced-motion: reduce)";
function subscribe(listener: () => void) {
  const media = matchMedia(query);
  media.addEventListener("change", listener);
  return () => media.removeEventListener("change", listener);
}
export function MotionPreferences({ children }: { children: ReactNode }) {
  const [style, setStyle] = useState<MotionStyle>("rich");
  const reduced = useSyncExternalStore(subscribe, () => matchMedia(query).matches, () => true);
  const value = useMemo(() => ({ style, setStyle, reduced }), [style, reduced]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export const useMotionPreferences = () => useContext(Context);
export function MotionSwitch() {
  const { style, setStyle, reduced } = useMotionPreferences();
  return <label className="motion-control">Motion <select aria-label="Motion detail" value={style} disabled={reduced} onChange={(event) => setStyle(event.target.value as MotionStyle)}>
    <option value="rich">Rich</option><option value="minimal">Minimal</option>
  </select>{reduced && <span>Reduced motion: static cues</span>}</label>;
}
