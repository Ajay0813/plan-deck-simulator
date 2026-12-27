import test from "node:test";
import assert from "node:assert/strict";
import { snapshot, initialPlayback } from "./snapshot.ts";
import { expirySession } from "./samples.ts";

test("Replay starts paused with visible evidence and restores the same view after seeking", () => {
  assert.deepEqual(initialPlayback, { seconds: 2520, playing: false, speed: 60 });
  const start = snapshot();
  assert.equal(start.headline.id, "E09");
  assert.equal(start.projection.events.length, 9);
  assert.equal(start.projection.cards.size, 5);
  assert.deepEqual(start.plans.map(c => c.plan.planned), ["통합 테스트 재실행"]);
  assert.equal(start.projection.openFailures.length, 1);
  const done = snapshot({ seconds: 3600 });
  assert.equal(done.headline.id, "E13");
  assert.equal(done.plans.length, 0);
  assert.equal(done.projection.openFailures.length, 0);
  assert.deepEqual(snapshot({ seconds: 2520 }), start);
});

test("Replay handles empty time, alternate card keys and plan execution", () => {
  const at = seconds => snapshot({ seconds }, expirySession);
  assert.equal(at(0).headline, undefined);
  assert.equal(at(0).projection.warnings.length, 1);
  assert.equal(at(300).headline.id, "gate");
  assert.equal(at(420).plans[0].card, "check");
  assert.equal(at(480).plans.length, 0);
  assert.equal(at(540).headline.id, "verified");
});
