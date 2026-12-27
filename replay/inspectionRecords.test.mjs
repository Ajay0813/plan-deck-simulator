import test from "node:test";
import assert from "node:assert/strict";
import { project } from "./model.ts";
import { inspectionRecords } from "./inspectionRecords.ts";
import { handoffSession, expirySession } from "./samples.ts";

for (const session of [handoffSession, expirySession]) {
  test(session.id + " · inspection links and decisions follow only the active projection", () => {
    const at = seconds => inspectionRecords(project(session.events, seconds));
    const gate = session.events.find(e => e.kind === "blocked");
    const start = at(gate.t * 60);
    const done = at(Infinity);
    assert.ok(done.find(e=>e.kind==="failure").resolvedBy);
    assert.ok(done.some(e=>e.supersededBy));
    assert.ok(done.find(e=>e.id===gate.id).decisionId);
    assert.deepEqual(at(gate.t * 60),start);
    for (const record of start) {
      assert.equal(record.decisionId,undefined);
      assert.equal(record.resolvedBy,undefined);
      assert.equal(record.supersededBy,undefined);
      assert.ok(record.refs.every(id=>start.some(e=>e.id===id)));
    }
    const invalid = session.events.map(e => e.kind==="resolved" ? {...e,actorType:"ai"} : e);
    assert.equal(inspectionRecords(project(invalid,Infinity)).find(e=>e.id===gate.id).decisionId,undefined);
  });
}

test("rejected decisions have no effective links in either direction", () => {
  for (const patch of [{resolves:["missing"],supersedes:["config"]},{resolves:["gate","miss"]}]) {
    const records = inspectionRecords(project([...expirySession.events.slice(0,4),
      {...expirySession.events[4],...patch}],420));
    assert.equal(records.at(-1).rejected,true);
    assert.deepEqual(records.at(-1).refs,[]);
    assert.equal(records.find(r=>r.id==="config").supersededBy,undefined);
    assert.equal(records.find(r=>r.id==="gate").decisionId,undefined);
  }
});
