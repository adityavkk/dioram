import { defineDiagram, service, connect, layered } from "../kit/definition";
export default defineDiagram({
  title: "When should a caller retry?",
  description: "Follow numbered attempts, timeout deadlines, and backoff. A reply cancels future attempts in this authored schedule.",
  nodes: [
    service("caller", { title: "Caller", detail: "Deadline, backoff, retry" }),
    service("worker", { title: "Remote worker", detail: "May work without a visible reply" }),
  ],
  edges: [connect("caller", "worker", "request / reply")],
  layout: layered(),
});
