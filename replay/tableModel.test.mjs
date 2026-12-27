import test from "node:test";
import assert from "node:assert/strict";
import { project } from "./model.ts";
import { handoffSession, expirySession } from "./samples.ts";
import { tableModel, bounds } from "./tableModel.ts";

test("renamed events preserve inspection keys, plan and revision transitions", () => {
  const events = handoffSession.events.map(e => {
    const copy = {...e, id: "new-" + e.id};
    for (const link of ["refs","resolves","supersedes"])
      if (e[link]) copy[link] = e[link].map(id => "new-" + id);
    return copy;
  });
  const at = m => tableModel(project(events,m*60));
  const pending = at(42);
  assert.equal(pending.length,5);
  assert.equal(pending.at(-1).event.kind,"blocked");
  assert.equal(pending.at(-1).planned,true);
  assert.equal(at(46)[1].event.kind,"evidence");
  assert.equal(at(52)[1].event.kind,"fixed");
  assert.equal(at(56).at(-1).planned,false);
  assert.equal(at(60)[2].solved,true);
  assert.deepEqual(at(42),pending);
  assert.deepEqual(bounds(events,2520),{duration:3600,nextSeconds:2760});
});

test("a pass without resolution leaves the failure open", () => {
  const events = expirySession.events.map(e => e.kind === "passed" ? {...e,resolves:[]} : e);
  const rows = tableModel(project(events,540));
  assert.deepEqual(rows.map(r => r.key),["cache","probe","review","check"]);
  assert.equal(rows[1].solved,false);
  assert.equal(rows.at(-1).passed,true);
  assert.equal(rows[0].detail,"ttlMs = 60000");
});

test("partial passes and later work cannot hide another open failure", () => {
  const failure = handoffSession.events.find(e => e.kind === "failure");
  const records = [failure, {...failure,id:"second"},
    {...failure,id:"pass",kind:"passed",resolves:["second"]}];
  const row = tableModel(project(records,Infinity))[0];
  assert.equal(row.event.id,failure.id);
  assert.equal(row.failure,true);
  assert.equal(row.solved,false);
  assert.doesNotMatch(row.status,/이후 해결/);
});

test("missing references never partially commit a decision or expose future links", () => {
  const gate = {...expirySession.events.find(e => e.kind === "blocked"), refs: []};
  const choice = expirySession.events.find(e => e.kind === "resolved");
  for (const links of [{refs:["later"]},{resolves:[gate.id,"later"]},{supersedes:["later"]}]) {
    const p = project([gate,{...choice,...links}],420);
    assert.equal(p.warnings.length,1);
    assert.equal(p.resolvedBy.size,0);
    assert.equal(p.decisions.get(gate.card).status,"pending");
    assert.equal(p.cards.get(gate.card).history.length,2);
    assert.equal(tableModel(p)[0].status,"담당자 결정 대기");
    assert.ok(!JSON.stringify(p.events).includes("later"));
  }
  const invalid = project([choice],420);
  assert.equal(invalid.cards.get(choice.card).status,"unresolved");
  assert.equal(tableModel(invalid)[0].status,"결정 미확정");
  assert.equal(invalid.events[0].title,choice.title);
});

test("new proposal preserves the gate until a cross-card human choice arrives", () => {
  const event = kind => expirySession.events.find(e=>e.kind===kind);
  const gate = event("blocked");
  const records = [gate,{...event("proposal"),t:6},{...event("resolved"),card:"audit"}];
  const pending = tableModel(project(records,360));
  assert.equal(pending[0].status,"담당자 결정 대기");
  assert.match(pending[0].detail,/AI 제안/);
  const done = tableModel(project(records,420));
  assert.equal(done[0].key,gate.card);
  assert.equal(done[0].event.id,event("resolved").id);
  assert.deepEqual(tableModel(project(records,360)),pending);
});

test("resolved failures only show counts supported by the original test report", () => {
  const status = session => tableModel(project(session.events, Infinity)).find(r=>r.failure).status;
  assert.equal(status(expirySession),"실패 · 이후 해결");
  assert.equal(status(handoffSession),"1건 실패 · 이후 해결");
  assert.equal(status({events:handoffSession.events.map(e =>
    e.kind==="failure" ? {...e,raw:"9 passed · 3 failed"} : e)}),"3건 실패 · 이후 해결");
});

test("a cross-card approval does not replace the source card's work", () => {
  const events = expirySession.events.slice(0,4);
  const result = project([...events,{...expirySession.events[4],card:"cache"}],420);
  assert.equal(result.cards.get("cache").history.at(-1).id,"accept");
  assert.equal(result.cards.get("cache").status,"evidence");
  const rows = tableModel(result);
  assert.equal(rows.find(r=>r.key==="cache").detail,"ttlMs = 60");
  assert.equal(rows.find(r=>r.key==="review").event.id,"accept");
});

test("a second planned check must not show the old pass or a stale recommendation", () => {
  const events = expirySession.events;
  const gate = {...events[3], id:"renew", t:10, refs:[], planned:"두 번째 검사"};
  const rows = tableModel(project([...events,gate],600));
  assert.equal(rows.find(r=>r.key==="check").title,gate.planned);
  assert.equal(rows.find(r=>r.key==="check").planned,true);
  assert.doesNotMatch(rows.find(r=>r.key==="review").detail,/AI 제안/);
});
