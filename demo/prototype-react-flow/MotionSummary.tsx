import { queueCounts } from "./checkout.motion";
import { usePlayback } from "./kit/playback";
import { useSceneValue } from "./checkout.playback";

export function MotionSummary() {
  const store = usePlayback();
  const count = useSceneValue((f) => f.state.count, 0);
  const queued = useSceneValue((f) => queueCounts(f.state, f.t).queued, 0);
  const working = useSceneValue((f) => queueCounts(f.state, f.t).working, 0);
  const done = useSceneValue((f) => queueCounts(f.state, f.t).done, 0);
  if (!store) return null;
  return <section className="motion-summary" aria-label="Batch activity">
    <div className="motion-legend"><strong>{count} demo orders</strong><span data-tone="request">Request</span><span data-tone="ack">Reply</span><span data-tone="reject">Decline</span><span data-tone="event">Queue delivery</span></div>
    <div className="queue-totals" data-testid="queue-totals"><span><b>{queued}</b> queued</span><span><b>{working}</b> working</span><span><b>{done}</b> handled</span></div>
  </section>;
}
