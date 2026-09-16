import { usePlaybackValue } from "./playback";
import { useMotionPreferences } from "./motion-preferences";

export function NodeActivity({ id }: { id: string }) {
  const activity = usePlaybackValue((v) => v.motion.activity?.[id] ?? null, null);
  const t = usePlaybackValue((v) => v.motion.activity?.[id] ? v.frame.t : 0, 0);
  const { style, reduced } = useMotionPreferences();
  const rich = style === "rich" && !reduced;
  const intensity = activity && rich ? Math.sin(Math.PI * t) ** 2 : 0;
  return <div className="node-activity" data-tone={activity?.tone} aria-hidden="true">
    <span className="node-aura" style={{ opacity: intensity * 0.55, transform: `scale(${1 + intensity * 0.07})` }} />
    <span className="activity-label">{activity?.label ?? ""}</span>
    <span className="activity-track"><span style={{ transform: `scaleX(${activity && !reduced ? t : 0})` }} /></span>
  </div>;
}
