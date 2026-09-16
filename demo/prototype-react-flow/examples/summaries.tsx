import { usePlayback } from "../kit/playback";
import { retryPlayback } from "./retry.playback";
import { quorumPlayback } from "./quorum.playback";
import { retryAt } from "./retry.scene";
import { quorumAt } from "./quorum.scene";

export function RetrySummary() {
  const store = usePlayback();
  // Fresh derived arrays are safe: the typed selector caches by frame snapshot.
  const attempts = retryPlayback.useSceneValue((f) => retryAt(f.state, f.t).attempts.map(({ number, status }) => ({ number, status })), []);
  if (!store) return null;
  return <section className="motion-summary" aria-label="Retry activity"><strong>Attempt history</strong><div className="attempt-history">
    {attempts.map((attempt) => <span key={attempt.number} data-attempt={attempt.number} data-status={attempt.status}>{attempt.number}: {attempt.status}</span>)}
  </div></section>;
}
export function QuorumSummary() {
  const store = usePlayback();
  const tally = quorumPlayback.useSceneValue((f) => quorumAt(f.state, f.t), null);
  if (!store || !tally) return null;
  return <section className="motion-summary" aria-label="Quorum activity"><strong>{tally.reached ? "Quorum reached" : tally.expired ? "Deadline exceeded" : "Awaiting quorum"}</strong>
    <div className="queue-totals" data-testid="quorum-tally"><span><b>{tally.received.length}</b> ACKs received</span><span><b>{tally.required}</b> required</span><span>{3 - tally.received.length} not yet received</span></div>
  </section>;
}
