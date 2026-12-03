// Two alliances face to face: who can take whom. See docs/features/analyse-alliances.md.
import { inRange } from "../attack";
import { distance } from "../travel";

export interface FaceOffInput {
  pseudo: string;
  field: number;
  x: number;
  y: number;
  /** Neither attacks nor can be attacked: listed, out of the totals and of the reach. */
  onHoliday: boolean;
  /** Attacks no more, but can still be attacked (the game keeps the attack link): a target like any other. */
  isBanned: boolean;
}

/** Why a member is set apart: on holiday (out of everything) or banned (a target only). */
export type FaceOffState = "holiday" | "banned" | null;

export interface FaceOffMember {
  pseudo: string;
  field: number;
  state: FaceOffState;
  /** How many on the other side it can attack. */
  canTake: number;
  /** The nearest of them, distance in squares. */
  nearest: { pseudo: string; distance: number } | null;
}

export interface FaceOffSide {
  /** Most targets first, then the biggest; the banned, then those on holiday, last. */
  members: FaceOffMember[];
  /** The field of the members at least one on the other side can attack. */
  exposedField: number;
  exposedCount: number;
  /** Members who can neither attack nor be attacked by anyone on the other side. */
  outOfReach: number;
  /** Members who can be attacked: not on holiday (the banned in). */
  available: number;
}

export interface FaceOff {
  ours: FaceOffSide;
  theirs: FaceOffSide;
  /** Median distance between the members of the two sides, in squares; null when a side is empty. */
  medianDistance: number | null;
}

const stateOf = (member: FaceOffInput): FaceOffState =>
  member.onHoliday ? "holiday" : member.isBanned ? "banned" : null;
const attacks = (member: FaceOffInput) => !member.onHoliday && !member.isBanned;
const attackable = (member: FaceOffInput) => !member.onHoliday;
const rank = (state: FaceOffState) => (state === "banned" ? 1 : state === "holiday" ? 2 : 0);

function side(members: readonly FaceOffInput[], others: readonly FaceOffInput[]): FaceOffSide {
  const targets = others.filter(attackable);
  const attackers = others.filter(attacks);
  const rows = members.map((member): FaceOffMember => {
    const inReach = attacks(member) ? targets.filter((other) => inRange(member.field, other.field)) : [];
    const nearest = inReach
      .map((other) => ({ pseudo: other.pseudo, distance: distance(member, other) }))
      .sort((a, b) => a.distance - b.distance)[0];
    return {
      pseudo: member.pseudo,
      field: member.field,
      state: stateOf(member),
      canTake: inReach.length,
      nearest: nearest ?? null,
    };
  });
  rows.sort((a, b) => rank(a.state) - rank(b.state) || b.canTake - a.canTake || b.field - a.field);
  const available = members.filter(attackable);
  const exposed = available.filter((member) => attackers.some((other) => inRange(other.field, member.field)));
  const outOfReach = available.filter(
    (member) =>
      !attackers.some((other) => inRange(other.field, member.field)) &&
      !(attacks(member) && targets.some((other) => inRange(member.field, other.field))),
  );
  return {
    members: rows,
    exposedField: exposed.reduce((total, member) => total + member.field, 0),
    exposedCount: exposed.length,
    outOfReach: outOfReach.length,
    available: available.length,
  };
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? (sorted[middle] ?? null) : ((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2;
}

export function faceOff(ours: readonly FaceOffInput[], theirs: readonly FaceOffInput[]): FaceOff {
  const distances = ours
    .filter(attackable)
    .flatMap((member) => theirs.filter(attackable).map((other) => distance(member, other)));
  return { ours: side(ours, theirs), theirs: side(theirs, ours), medianDistance: median(distances) };
}
