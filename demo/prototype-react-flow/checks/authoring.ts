import assert from "node:assert/strict";
import { train, exchange, flightProgress } from "../kit/packets";
import { sequence, end, workerPool } from "../kit/schedule";
import { checkoutScene } from "../checkout.scene";
import { queueJobs, publication } from "../checkout.motion";
import { retryScene, retryAt, retryMotion } from "../examples/retry.scene";
import { quorumScene, quorumAt, quorumMotion } from "../examples/quorum.scene";
import type { Frame } from "../kit/program";
const frame = <S>(state: S, t: number): Frame<S> => ({ state, t, index: 0, label: "check", params: {}, progress: t, playing: false });
for (const count of [0, 1, 2, 6, 12, 25]) {
  for (const flights of [train("request", { count }), exchange({ count })]) {
    assert.equal(new Set(flights.map((f) => f.id)).size, flights.length);
    assert.ok(flights.every((f) => end(f) <= 1 + 1e-9));
  }
  assert.equal(train("request", { count }).length, count);
}
for (const options of [{ count: -1 }, { count: 1.5 }, { count: 1, duration: 0 }, { count: 12, stagger: 0.9 }]) assert.throws(() => train("request", options));
const pair = exchange({ count: 6 });
for (let i = 0; i < 6; i++) assert.ok(pair[i + 6]!.start >= end(pair[i]!));
const windows = sequence([0.1, 0.2, 0.3], { start: 0.02, gap: 0.05 });
assert.ok(Math.abs(windows[2]!.start - 0.42) < 1e-9);
const pool = workerPool([{ id: "c", at: 0.1 }, { id: "a", at: 0 }, { id: "b", at: 0.02 }], { workers: 2, duration: 0.2 });
for (const job of pool) assert.ok(job.start >= job.arrival);
for (let w = 0; w < 2; w++) { const jobs = pool.filter((j) => j.worker === w); for (let i = 1; i < jobs.length; i++) assert.ok(jobs[i]!.start >= end(jobs[i - 1]!)); }
let checkoutFrames = 0, retryFrames = 0, quorumFrames = 0;
for (let count = 1; count <= 12; count++) for (const params of [{ count, declined: 0, slow: 0 }, { count, declined: 1, slow: 0 }, { count, declined: 0, slow: 1 }]) {
  let state = checkoutScene.init(params);
  for (const step of checkoutScene.steps(params)) {
    state = step.enter?.(state) ?? state;
    for (let sample = 0; sample <= 100; sample++) {
      const t = sample / 100; const jobs = queueJobs(state, t);
      assert.equal(jobs.length, count);
      assert.ok(jobs.filter((j) => j.stage === "working").length <= (state.slow ? 1 : 2));
      if (state.declined) assert.ok(jobs.every((j) => j.stage === "absent"));
      else if (state.phase === "publish") {
        const flights = publication(count);
        const arrived = flights.filter((f) => t >= end(f)).length;
        assert.equal(jobs.filter((j) => j.stage === "queued").length, arrived);
        assert.equal(arrived + flights.filter((f) => flightProgress(f, t) !== null).length + flights.filter((f) => t < f.start).length, count);
      }
      checkoutFrames++;
    }
  }
  const final = queueJobs(state, 1);
  assert.equal(final.filter((j) => j.stage === "done").length, params.declined ? 0 : params.slow ? Math.min(3, count) : count);
  assert.equal(final.filter((j) => j.stage === "working").length, 0);
}
for (let attempts = 1; attempts <= 4; attempts++) for (let succeedOn = 0; succeedOn <= 4; succeedOn++) {
  const state = retryScene.init({ attempts, succeedOn });
  for (let i = 1; i < state.attempts.length; i++) assert.ok(state.attempts[i]!.request.start > end(state.attempts[i - 1]!.deadline));
  for (const attempt of state.attempts) if (attempt.reply) { assert.ok(attempt.reply.start >= end(attempt.request)); assert.ok(end(attempt.reply) <= end(attempt.deadline)); }
  for (let sample = 0; sample <= 100; sample++) {
    const t = sample / 100, result = retryAt(state, t);
    const flights = retryMotion(frame(state, t)).flights!["caller-worker"]!;
    assert.equal(new Set(flights.map((f) => f.id)).size, flights.length);
    if (result.received) assert.ok(flights.every((f) => f.direction !== "forward" || f.start < t));
    retryFrames++;
  }
  const final = retryAt(state, 1);
  assert.equal(final.received, succeedOn > 0 && succeedOn <= attempts);
  assert.equal(final.exhausted, !final.received);
}
for (let acks = 0; acks <= 3; acks++) for (let required = 1; required <= 3; required++) {
  const state = quorumScene.init({ acks, required });
  for (let sample = 0; sample <= 100; sample++) {
    const t = sample / 100, tally = quorumAt(state, t);
    assert.equal(tally.received.length, state.replicas.filter((r) => r.reply && end(r.reply) <= t).length);
    assert.equal(tally.reached, tally.received.length >= required);
    quorumFrames++;
  }
  assert.equal(quorumAt(state, 1).reached, acks >= required);
}
const quorum = quorumScene.init({ acks: 3, required: 2 });
assert.deepEqual(quorumAt(quorum, 0.65).received, ["a", "b"]);
assert.ok(quorumMotion(frame(quorum, 0.65)).flights!["coordinator-c"]!.some((f) => f.direction === "reverse" && flightProgress(f, 0.65) !== null));
console.log(JSON.stringify({ checkoutFrames, retryFrames, quorumFrames, totalFrames: checkoutFrames + retryFrames + quorumFrames, scheduling: "passed", replyCausality: "passed", noRetryAfterAck: "passed", quorumBeforeLastReply: "passed", batchSizes: [1, 12], retryParameterCombinations: 20, quorumParameterCombinations: 12 }, null, 2));
