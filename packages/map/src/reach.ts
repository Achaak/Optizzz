// Who may attack whom, from me: narrows the server map. See docs/features/carte-serveur.md.
import { inRange } from "@optizzz/game/attack";

/** `mine`: the players I may attack; `theirs`: those who may attack me. */
export type Reach = "all" | "mine" | "theirs";

export const REACHES = ["all", "mine", "theirs"] as const satisfies readonly Reach[];

/** Whether the TDC allows the attack `reach` asks about; the distance and the state do not count. */
export function withinReach(field: number, myField: number, reach: Reach): boolean {
  if (reach === "all") return true;
  return reach === "mine" ? inRange(myField, field) : inRange(field, myField);
}
