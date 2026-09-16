import { memo, useState } from "react";
import { Handle, Position, type Node, type NodeProps } from "@xyflow/react";
import { NodeBody, NodeCard, NodeHeader, NodeStatus } from "./kit/cards";
import { NodeActivity } from "./kit/NodeActivity";
import { useSceneValue } from "./checkout.playback";
import { useMotionPreferences } from "./kit/motion-preferences";
import { publication, queueJobs, type CheckoutPhase } from "./checkout.motion";
import { phase } from "../../src/core/geom";

// Arbitrary native node data, local UI state, and clock-selected animated leaves.
export type QueueNodeType = Node<{ initialCount: number; subscriptions: string[] }, "queue">;
function QueueContents({ fallbackCount }: { fallbackCount: number }) {
  const count = useSceneValue((f) => f.state.count, fallbackCount);
  const current = useSceneValue<CheckoutPhase>((f) => f.state.phase, "arrive");
  const declined = useSceneValue((f) => f.state.declined, false);
  const slow = useSceneValue((f) => f.state.slow, false);
  const t = useSceneValue((f) => f.state.phase === "publish" || f.state.phase === "process" ? f.t : 0, 0);
  const { style, reduced } = useMotionPreferences();
  const rich = style === "rich" && !reduced;
  const jobs = queueJobs({ phase: current, declined, slow, count }, t);
  const flights = publication(count);
  return <div className="queue-contents" role="group" aria-label={`${count} demo fulfillment slots`}>
    <div className="order-slots" style={{ gridTemplateColumns: `repeat(${Math.max(1, Math.min(count, 6))}, 1fr)` }}>{jobs.map((job, i) => {
      const flight = flights[i]!;
      const arrival = current === "publish" && job.stage === "queued" ? Math.sin(Math.PI * phase(t, flight.start + flight.duration, flight.start + flight.duration + 0.1)) : 0;
      const lift = rich ? arrival * 7 + (job.stage === "working" ? Math.sin(Math.PI * job.progress) * 3 : 0) : 0;
      return <span key={job.order} className={`order-slot job-${job.stage}`} role="img" data-job={job.order} data-stage={job.stage} data-work={job.progress.toFixed(6)} aria-label={`Order ${job.order}: ${job.stage}`} style={{ transform: `translateY(${-lift}px)` }}>{job.order}</span>;
    })}</div>
    <div className="worker-tracks">{[0, 1].map((worker) => {
      const job = jobs.find((item) => item.stage === "working" && item.worker === worker);
      return <div className="worker-track" key={worker}><span>W{worker + 1}</span><i><i style={{ transform: `scaleX(${job && !reduced ? job.progress : 0})` }} /></i><span>{slow && worker === 1 ? "offline" : job ? `order ${job.order}` : "idle"}</span></div>;
    })}</div>
  </div>;
}
export const QueueNode = memo(function QueueNode({ id, data }: NodeProps<QueueNodeType>) {
  const [expanded, setExpanded] = useState(false);
  const count = useSceneValue((f) => f.state.count, data.initialCount);
  return <NodeCard kind="store">
    <Handle id="in" type="target" position={Position.Left} />
    <div className="node-kind">Custom React component</div>
    <NodeHeader>Fulfillment queue</NodeHeader>
    <NodeBody><strong>{count}</strong> orders in this batch</NodeBody>
    <QueueContents fallbackCount={data.initialCount} />
    <button className="node-action nodrag nopan" aria-expanded={expanded} onClick={(event) => { event.stopPropagation(); setExpanded(!expanded); }}>{expanded ? "Hide consumers" : "Show consumers"}</button>
    {expanded && <ul className="consumers">{data.subscriptions.map((name) => <li key={name}>{name}</li>)}</ul>}
    <NodeStatus id={id} /><NodeActivity id={id} />
  </NodeCard>;
});
