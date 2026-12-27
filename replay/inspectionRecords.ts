import { rejectedDecision } from "./tableModel.ts";
import type { Projection } from "./model.ts";

export function inspectionRecords(p: Projection) {
  return p.events.map(event => {
    const decision = p.decisions.get(event.card);
    const links = p.relations.filter(r => r.from === event.id).map(r => r.to);
    return {
      ...event,
      title: rejectedDecision(event) ? "미확정 기록 · " + event.title : event.title,
      rejected: rejectedDecision(event),
      refs: [...new Set(links)],
      proposalId: decision?.proposal?.id,
      decisionId: decision?.decision?.id,
      resolvedBy: p.resolvedBy.get(event.id)?.id,
      supersededBy: p.supersededBy.get(event.id)?.id,
    };
  });
}
