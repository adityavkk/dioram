import { defineDiagram, service, database, connect, layered } from "../kit/definition";
export default defineDiagram({
  title: "How many replies make a quorum?",
  description: "Three concurrent requests. A threshold reached by delivered acknowledgements, not by packets merely sent.",
  nodes: [
    service("coordinator", { title: "Coordinator", detail: "Count unique acknowledgements" }),
    ...["a", "b", "c"].map((id) => database(id, { title: `Replica ${id.toUpperCase()}`, detail: "Persist, then acknowledge" })),
  ],
  edges: ["a", "b", "c"].map((id) => connect("coordinator", id, `write ${id.toUpperCase()}`)),
  layout: layered(),
});
