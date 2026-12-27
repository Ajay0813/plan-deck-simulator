import { displayEvent } from "./tableModel.ts";
import { project, type Session, type ViewerState } from "./model.ts";
import { handoffSession } from "./samples.ts";

export const initialPlayback = {
  seconds: 42 * 60,
  playing: false,
  speed: 60,
} as const satisfies Pick<ViewerState, "seconds" | "playing" | "speed">;

export function snapshot(
  { seconds }: Pick<ViewerState, "seconds"> = initialPlayback,
  session: Session = handoffSession,
) {
  const projection = project(session.events, seconds);
  const pending = [...projection.decisions.values()].find(d => d.status === "pending");
  const latest = pending?.blocked ?? projection.events.at(-1);
  const headline = latest && displayEvent(latest);
  const plans = [...projection.cards.values()].filter(card => card.status === "planned");
  return { projection, headline, plans };
}
