export type EventKind = "start" | "evidence" | "failure" | "proposal" |
  "blocked" | "resolved" | "fixed" | "passed";
export type RelationKind = "refs" | "resolves" | "supersedes";

export type ReplayEvent = Readonly<{
  id: string;
  t: number; // elapsed minutes
  actor: string;
  actorType: "ai" | "human" | "tool" | "system";
  kind: EventKind;
  card: string;
  title: string;
  note: string;
  source?: string;
  raw?: string;
  why?: string;
  alternative?: string;
  planned?: string;
  plannedCard?: string;
} & Partial<Record<RelationKind, readonly string[]>>>;

export interface Session {
  readonly id: string;
  readonly events: readonly ReplayEvent[];
}

// Owned by the viewer. Selection must be looked up in the current projection.
export interface ViewerState {
  seconds: number;
  playing: boolean;
  speed: number;
  selectedCard?: string;
  selectedEventId?: string;
  camera: { x: number; y: number; zoom: number };
}

export interface Relation {
  from: string; // newer event
  to: string;   // earlier event
  kind: RelationKind;
}

export interface CardState {
  card: string;
  status: EventKind | "planned" | "unresolved";
  plan?: ReplayEvent;
  latest?: ReplayEvent;
  history: readonly ReplayEvent[];
}

export interface Decision {
  card: string;
  status: "proposed" | "pending" | "decided";
  proposal?: ReplayEvent;
  blocked?: ReplayEvent;
  decision?: ReplayEvent;
}

export interface Projection {
  seconds: number;
  events: readonly ReplayEvent[];
  byId: ReadonlyMap<string, ReplayEvent>;
  cards: ReadonlyMap<string, CardState>;
  relations: readonly Relation[];
  decisions: ReadonlyMap<string, Decision>;
  resolvedBy: ReadonlyMap<string, ReplayEvent>;
  supersededBy: ReadonlyMap<string, ReplayEvent>;
  openFailures: readonly ReplayEvent[];
  warnings: readonly string[];
}

// Unique event IDs. "session" is metadata. Links only point backwards,
// including at equal timestamps. Rebuild on seek so no later state survives.
export function project(input: readonly ReplayEvent[], seconds: number): Projection {
  const events: ReplayEvent[] = [];
  const byId = new Map<string, ReplayEvent>();
  const cards = new Map<string, CardState>();
  const decisions = new Map<string, Decision>();
  const resolvedBy = new Map<string, ReplayEvent>();
  const supersededBy = new Map<string, ReplayEvent>();
  const relations: Relation[] = [];
  const warnings: string[] = [];

  for (const source of input.filter(e => e.t * 60 <= seconds).sort((a,b) => a.t - b.t)) {
    if (byId.has(source.id)) throw new Error(`Duplicate event ID: ${source.id}`);
    const event = { ...source };
    const { id, card, kind, actorType } = event;
    const links = ["refs", "resolves", "supersedes"] as const;
    // Validate against the pre-event snapshot. No link can change a gate
    // while other targets of the same decision are still being checked.
    const gates = new Map<string, Decision>();
    let invalid = false;
    if (kind === "resolved" && !source.resolves?.length) {
      warnings.push(`${id} · 결정 대상이 없습니다.`);
      invalid = true;
    }
    for (const link of links) {
      if (!source[link]) continue;
      event[link] = [...new Set(source[link])].filter(target => {
        const prior = byId.get(target);
        if (!prior) {
          warnings.push(`${id} · ${link} 참조에 해당하는 이전 기록이 없습니다.`);
          invalid = true;
          return false;
        }
        if (link !== "resolves") return true;
        if (kind === "passed" && prior.kind === "failure") return true;
        const gate = decisions.get(prior.card);
        if (kind === "resolved" && actorType === "human" && prior.kind === "blocked" &&
            gate?.status === "pending" && gate.blocked?.id === target) {
          gates.set(target, gate);
          return true;
        }
        warnings.push(`${id} · 실패에는 통과 기록, 대기 중인 결정에는 담당자의 결정이 필요합니다.`);
        invalid = true;
        return false;
      });
    }

    // Keep the history and valid evidence refs, but apply no effects from
    // a rejected decision. A test run still resolves each named failure independently.
    const rejected = kind === "resolved" && invalid;
    if (rejected) {
      if (event.resolves) event.resolves = [];
      if (event.supersedes) event.supersedes = [];
    }
    for (const link of links) {
      for (const target of event[link] ?? []) {
        if (link === "resolves") {
          const gate = gates.get(target);
          if (gate) decisions.set(gate.card, { ...gate, status: "decided", decision: event });
          // Subsequent passes remain in the audit trail, but the first
          // successful run is when the failure actually closed.
          if (!resolvedBy.has(target)) resolvedBy.set(target, event);
        }
        if (link === "supersedes") supersededBy.set(target, event);
        relations.push({ from: id, to: target, kind: link });
      }
    }
    events.push(event);
    byId.set(id, event);
    if (card === "session") continue;

    const previous = cards.get(card);
    // An approval logged on another work card belongs to the targeted
    // gate. Keep the audit event without changing that work's current state.
    const foreign = kind === "resolved" && !rejected &&
      ![...gates.values()].some(gate => gate.card === card);
    const preserve = foreign && previous;
    cards.set(card, {
      ...previous, card, latest: preserve ? previous.latest : event,
      status: preserve ? previous.status : rejected ? previous?.status ?? "unresolved" : kind,
      history: [...(previous?.history ?? []), event],
    });
    if (!rejected && event.planned && event.plannedCard && event.plannedCard !== card) {
      cards.set(event.plannedCard, {
        card: event.plannedCard, status: "planned", plan: event,
        history: cards.get(event.plannedCard)?.history ?? [],
      });
    }
    const current = decisions.get(card);
    if (kind === "proposal") {
      decisions.set(card, current?.status === "pending"
        ? { ...current, proposal: event }
        : { card, status: "proposed", proposal: event });
    } else if (kind === "blocked") {
      const explicit = event.refs?.map(ref => byId.get(ref))
        .find(e => e?.kind === "proposal" && e.card === card);
      const proposal = explicit ?? (current?.status === "proposed" ? current.proposal : undefined);
      decisions.set(card, { card, status: "pending", proposal, blocked: event });
    }
  }

  if (!events.length) warnings.push("이 시점까지 기록이 없습니다.");
  const openFailures = events.filter(e => e.kind === "failure" && !resolvedBy.has(e.id));
  const failingCards = new Set(openFailures.map(e => e.card));
  for (const [key, state] of cards) {
    const decision = decisions.get(key);
    if (failingCards.has(key)) {
      cards.set(key, { ...state, status: "failure" });
    } else if (decision?.status === "pending") {
      cards.set(key, { ...state, status: "blocked" });
    } else if (state.status === "failure" ||
               (decision?.status === "decided" && (state.status === "blocked" || state.status === "proposal"))) {
      cards.set(key, { ...state, status: "resolved" });
    }
  }
  return { seconds, events, byId, cards, relations, decisions, resolvedBy,
    supersededBy, openFailures, warnings };
}
