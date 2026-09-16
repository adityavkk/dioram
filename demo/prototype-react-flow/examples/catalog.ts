import type { Scenario } from "../kit/transport";
export const scenarios = {
  checkout: [
    { id: "approved", label: "Payment approved", params: { declined: 0, slow: 0 } },
    { id: "declined", label: "Payment declined", params: { declined: 1, slow: 0 } },
    { id: "slow", label: "Slow consumer", params: { declined: 0, slow: 1 } },
  ],
  retry: [
    { id: "recovered", label: "Reply on attempt 2", params: { succeedOn: 2 } },
    { id: "timeout", label: "No replies", params: { succeedOn: 0 } },
    { id: "immediate", label: "Reply on attempt 1", params: { succeedOn: 1 } },
  ],
  quorum: [
    { id: "all", label: "3 replies", params: { acks: 3 } },
    { id: "two", label: "2 replies", params: { acks: 2 } },
    { id: "one", label: "1 reply", params: { acks: 1 } },
    { id: "none", label: "No replies", params: { acks: 0 } },
  ],
} satisfies Record<string, Scenario[]>;
export type ExampleId = keyof typeof scenarios;
export const exampleNames: Record<ExampleId, string> = { checkout: "Checkout", retry: "Retry / timeout", quorum: "Quorum" };
export function exampleId(value: string | null): ExampleId {
  return value === "retry" || value === "quorum" ? value : "checkout";
}
