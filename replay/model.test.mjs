import test from "node:test";
import assert from "node:assert/strict";
import { project } from "./model.ts";
import { handoffSession, expirySession } from "./samples.ts";

for (const session of [handoffSession, expirySession]) {
  const { events } = session;
  const at = seconds => project(events, seconds);
  const find = kind => events.find(e => e.kind === kind);
  const failure = find("failure"), proposal = find("proposal"), gate = find("blocked");
  const choice = find("resolved"), fix = find("fixed"), pass = find("passed");
  const run = events.find(e => e.card === gate.plannedCard);
  test(session.id + " · inclusive boundaries and reverse seeking", () => {
    const original = structuredClone(events);
    const snapshots = [];
    for (const e of events) {
      for (const seconds of [e.t * 60 - 0.01, e.t * 60]) {
        const p = at(seconds);
        assert.deepEqual(p.events, events.filter(x => x.t * 60 <= seconds));
        assert.deepEqual(p.warnings.length, p.events.length ? 0 : 1);
        snapshots.push(p);
      }
    }
    for (const p of snapshots.reverse()) assert.deepEqual(at(p.seconds), p);
    assert.deepEqual(events, original);
  });

  test(session.id + " · proposal, decision, revision and independent resolution", () => {
    const before = at(proposal.t * 60);
    assert.equal(before.decisions.get(gate.card).status, "proposed");
    assert.equal(before.cards.has(run.card), false);
    const pending = at(gate.t * 60);
    assert.equal(pending.decisions.get(gate.card).status, "pending");
    assert.equal(pending.cards.get(run.card).status, "planned");
    assert.deepEqual(pending.cards.get(run.card).history, []);
    const decided = at(choice.t * 60);
    assert.equal(decided.decisions.get(gate.card).decision.id, choice.id);
    assert.equal(decided.resolvedBy.get(gate.id).id, choice.id);
    assert.equal(at(run.t * 60).cards.get(run.card).status, "start");
    const running = at(pass.t * 60 - 1);
    assert.deepEqual(running.openFailures, [failure]);
    assert.equal(running.cards.get(failure.card).status, "failure");
    const done = at(pass.t * 60);
    assert.equal(done.cards.get(run.card).status, "passed");
    assert.equal(done.cards.get(failure.card).status, "resolved");
    assert.equal(done.cards.get(failure.card).latest.kind, "failure");
    assert.equal(done.resolvedBy.get(failure.id).id, pass.id);
    assert.deepEqual(done.openFailures, []);
    const old = fix.supersedes[0];
    assert.equal(done.supersededBy.get(old).id, fix.id);
    assert.equal(done.cards.get(fix.card).latest.raw, fix.raw);
    assert.equal(done.byId.get(old).raw, pending.byId.get(old).raw);
    assert.deepEqual(at(gate.t * 60), pending);
  });
}

test("handoff · 34 → 42 → 46 → 52 → 60 → 42", () => {
  const at = m => project(handoffSession.events, m * 60);
  assert.equal(at(34).openFailures.length, 1);
  const waiting = at(42);
  assert.equal(waiting.cards.size, 5);
  assert.deepEqual(waiting.decisions.get("decision").proposal.refs, ["E07","E04","E05"]);
  assert.equal(at(46).cards.get("ui").latest.id, "E05");
  assert.equal(at(52).cards.get("ui").latest.id, "E11");
  assert.equal(at(60).events.at(-1).raw, "12 passed · 0 failed");
  assert.deepEqual(at(42), waiting);
});

test("empty, unsorted, equal times and missing or future links", () => {
  assert.ok(project([], 0).warnings.length);
  const [first, second, ...rest] = expirySession.events;
  const unsorted = [...rest, second, first];
  assert.deepEqual(project(unsorted, 600).events, expirySession.events);
  const bad = { ...first, refs: ["missing", second.id], resolves: [second.id], supersedes: [second.id] };
  const p = project([bad, second], 60);
  assert.equal(p.warnings.length, 4);
  assert.deepEqual(p.relations, []);
  assert.deepEqual(p.events, [{ ...first, refs: [], resolves: [], supersedes: [] }]);
  assert.throws(() => project([first, first], 60), /Duplicate/);
});

test("AI cannot decide a human gate", () => {
  const events = expirySession.events.map(e => e.kind === "resolved" ? {...e, actorType:"ai"} : e);
  const p = project(events, 420);
  assert.equal(p.decisions.get("review").status, "pending");
  assert.equal(p.cards.get("review").status, "blocked");
  assert.equal(p.resolvedBy.has("gate"), false);
});

function record(id, kind, card, extra = {}) {
  return { id, kind, card, t: 1, actor: "QA", actorType: "tool", title: id, note: "", ...extra };
}

test("only the named failures close, including a later regression", () => {
  const events = [
    record("a", "failure", "test"),
    record("b", "failure", "test"),
    record("c", "failure", "other"),
    record("passB", "passed", "retry", { t: 2, resolves: ["b"] }),
    record("passA", "passed", "retry", { t: 3, resolves: ["a"] }),
    record("again", "failure", "test", { t: 4 }),
  ];
  const partial = project(events, 120);
  assert.deepEqual(partial.openFailures.map(e => e.id), ["a", "c"]);
  assert.equal(partial.cards.get("test").status, "failure");
  assert.equal(partial.resolvedBy.get("b").id, "passB");
  const complete = project(events, 180);
  assert.equal(complete.cards.get("test").status, "resolved");
  assert.equal(complete.cards.get("other").status, "failure");
  assert.equal(project(events, 240).cards.get("test").status, "failure");
  assert.deepEqual(project(events, 120), partial);
});

test("AI proposal cannot close a failure or replace a pending gate", () => {
  const p = project([
    record("a", "failure", "test"),
    record("g", "blocked", "review"),
    record("q", "proposal", "review", { actorType: "ai", resolves: ["a", "g"] }),
  ], 60);
  assert.equal(p.openFailures.length, 1);
  assert.equal(p.resolvedBy.size, 0);
  assert.deepEqual(p.relations, []);
  assert.deepEqual(p.byId.get("q").resolves, []);
  assert.equal(p.decisions.get("review").status, "pending");
  assert.equal(p.decisions.get("review").proposal.id, "q");
  assert.equal(p.cards.get("review").status, "blocked");
});

test("cross-card human decision belongs to the targeted gate", () => {
  const p = project([
    record("g", "blocked", "review"),
    record("d", "resolved", "other", { actorType: "human", resolves: ["g"] }),
  ], 60);
  assert.equal(p.resolvedBy.get("g").id, "d");
  assert.equal(p.cards.get("review").status, "resolved");
  assert.equal(p.decisions.get("review").decision.id, "d");
  assert.equal(p.decisions.get("review").status, "decided");
  assert.equal(p.decisions.has("other"), false);
  assert.deepEqual(p.relations, [{ from: "d", to: "g", kind: "resolves" }]);
});

test("missing resolution target cannot manufacture a decision", () => {
  const d = record("d", "resolved", "review", { actorType: "human", resolves: ["missing"] });
  for (const prefix of [[], [record("g", "blocked", "review"), record("q", "proposal", "review")]]) {
    const p = project([...prefix, d], 60);
    assert.equal(p.warnings.length, 1);
    assert.equal(p.resolvedBy.size, 0);
    assert.deepEqual(p.relations, []);
    assert.equal(p.decisions.get("review")?.status, prefix.length ? "pending" : undefined);
    assert.notEqual(p.cards.get("review").status, "resolved");
  }
});

test("rewind matches a truncated session, including same-time forward links", () => {
  const prefix = [
    record("g", "blocked", "review"),
    record("q", "proposal", "review", { refs: ["g", "later", "future"], supersedes: ["future"] }),
    record("later", "resolved", "review", { actorType: "human", resolves: ["future"] }),
  ];
  const events = [...prefix, record("future", "resolved", "review", {
    t: 2, actorType: "human", resolves: ["g"], raw: "private result",
  })];
  assert.equal(project(events, 120).decisions.get("review").status, "decided");
  const p = project(events, 60);
  assert.deepEqual(p, project(prefix, 60));
  assert.deepEqual(p.byId.get("q").refs, ["g"]);
  assert.deepEqual(p.byId.get("q").supersedes, []);
  assert.deepEqual(p.byId.get("later").resolves, []);
  assert.equal(p.decisions.get("review").status, "pending");
});

test("a missing decision target cannot supersede evidence or create a plan", () => {
  const prefix = expirySession.events.slice(0,4);
  const bad = {...expirySession.events[4], resolves:["missing"], supersedes:["config"],
    planned:"unexpected", plannedCard:"extra"};
  const p = project([...prefix,bad],420);
  assert.equal(p.decisions.get("review").status,"pending");
  assert.equal(p.cards.get("review").history.at(-1).id,"accept");
  assert.equal(p.cards.has("extra"),false);
  assert.deepEqual(p.byId.get("accept").supersedes,[]);
  assert.equal(p.supersededBy.has("config"),false);
  assert.equal(p.relations.some(r=>r.from==="accept"),false);
  assert.equal(p.warnings.length,1);
  assert.deepEqual(bad.supersedes,["config"]);
});

test("decision targets must all be pending gates, independent of order", () => {
  const prefix = expirySession.events.slice(0,4);
  for (const resolves of [["gate","miss"],["miss","gate"]]) {
    const bad = {...expirySession.events[4], resolves, refs:["units"], supersedes:["config"]};
    const events = [...prefix,bad];
    const p = project(events,420);
    assert.equal(p.decisions.get("review").status,"pending");
    assert.equal(p.cards.get("review").status,"blocked");
    assert.equal(p.resolvedBy.size,0);
    assert.equal(p.supersededBy.size,0);
    assert.deepEqual(p.openFailures.map(e=>e.id),["miss"]);
    assert.deepEqual(p.byId.get("accept").resolves,[]);
    assert.deepEqual(p.relations.filter(r=>r.from==="accept"),[{from:"accept",to:"units",kind:"refs"}]);
    assert.equal(p.warnings.length,1);
    assert.deepEqual(project(events,300),project(prefix,300));
    const retry = {...expirySession.events[4],id:"corrected",t:8};
    assert.equal(project([...events,retry],480).resolvedBy.get("gate").id,"corrected");
  }
});

test("one human decision may resolve multiple valid gates", () => {
  const p = project([record("g1","blocked","review"),record("g2","blocked","second"),
    record("accept","resolved","owner",{actorType:"human",resolves:["g1","g2"]})],60);
  assert.equal(p.warnings.length,0);
  for (const d of p.decisions.values()) assert.equal(d.decision.id,"accept");
  assert.equal(p.resolvedBy.size,2);
});

test("a new gate owns its proposal and plan, retaining prior executions only as history", () => {
  const original = expirySession.events;
  const gate = {...original[3], id:"renew", t:10, refs:[], planned:"두 번째 검사"};
  for (const prefix of [original.slice(0,6), original]) {
    const events = [...prefix,gate];
    const p = project(events,600);
    const check = p.cards.get("check");
    assert.equal(p.decisions.get("review").proposal,undefined);
    assert.equal(p.decisions.get("review").status,"pending");
    assert.equal(check.status,"planned");
    assert.equal(check.plan.id,"renew");
    assert.deepEqual(check.history,prefix.filter(e=>e.card==="check"));
    assert.deepEqual(project(events,540),project(prefix,540));
    const run = {...original[6],id:"rerun",t:11,refs:["renew"]};
    assert.equal(project([...events,run],660).cards.get("check").latest.id,"rerun");
  }
  const explicit = project([...original,{...gate,refs:["units"]}],600);
  assert.equal(explicit.decisions.get("review").proposal.id,"units");
});

test("duplicate links do not multiply edges or replace the first failure resolution", () => {
  const p = project([record("f","failure","test"),
    record("p","passed","retry",{refs:["f","f"],resolves:["f","f"]}),
    record("again","passed","retry",{resolves:["f"]})],60);
  assert.equal(p.resolvedBy.get("f").id,"p");
  assert.equal(p.relations.filter(r=>r.from==="p").length,2);
  assert.equal(p.openFailures.length,0);
  assert.deepEqual(p.byId.get("p").refs,["f"]);
});
