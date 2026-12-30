// The payload of a player's hourly analysis, for its page and its public route (docs/features/site-analyse.md).
import { activityGrid, quietHours } from "@optizzz/game/analysis/activity";
import type { FloodSureness } from "@optizzz/game/analysis/floods";
import { sameTag } from "@optizzz/game/diplomacy";
import type { FloodLine, PlayerAnalysis } from "@optizzz/game/analysis/player-analysis";

export interface StoredFlood {
  since: Date;
  at: Date;
  victimId: number;
  victimAlliance: string | null;
  amount: number;
  attackers: number[];
  candidates: number[];
  /** The alliance the attackers, or else the candidates, shared then; `victimAlliance` is of then too. */
  alliance: string | null;
  sureness: string;
}

interface Named {
  id: number;
  pseudo: string;
  alliance: string | null;
}

/** The lines of the player `id`'s floods: lost as a victim, taken as one of the attackers. */
function floodLines(id: number, floods: readonly StoredFlood[], players: readonly Named[]): FloodLine[] {
  const byId = new Map(players.map((player) => [player.id, player]));
  /** `alliance`: theirs when the flood happened; undefined when it was not kept, today's is given then. */
  const named = (ids: readonly number[], alliance: string | null | undefined) =>
    ids.flatMap((other) => {
      const player = byId.get(other);
      return player
        ? [{ id: player.id, pseudo: player.pseudo, alliance: alliance === undefined ? player.alliance : alliance }]
        : [];
    });
  /**
   * The alliance the flood's attackers (or candidates) all had: the shared one, or none for a lone attacker without
   * one. Several players who shared none: only that is known.
   */
  const attackersAlliance = (flood: StoredFlood) => flood.alliance ?? (flood.attackers.length === 1 ? null : undefined);
  return floods.map((flood) => {
    const lost = flood.victimId === id;
    return {
      since: flood.since.toISOString(),
      at: flood.at.toISOString(),
      direction: lost ? "lost" : "taken",
      amount: flood.amount,
      others: lost
        ? named(flood.attackers.length > 0 ? flood.attackers : flood.candidates, attackersAlliance(flood))
        : named([flood.victimId], flood.victimAlliance),
      alliance: lost ? flood.alliance : flood.victimAlliance,
      sureness: flood.sureness as FloodSureness,
      // The attackers (or the candidates) of the victim's own alliance: the TDC chain.
      inside: flood.alliance !== null && flood.victimAlliance !== null && sameTag(flood.alliance, flood.victimAlliance),
    };
  });
}

export function playerAnalysisOf(
  id: number,
  hourly: { moves: { since: Date; at: Date; delta: number }[]; floods: StoredFlood[]; players: Named[]; days: number },
): PlayerAnalysis {
  return {
    days: hourly.days,
    quietHours: hourly.days >= 7 ? quietHours(hourly.moves, hourly.days) : null,
    grid: activityGrid(hourly.moves),
    floods: floodLines(id, hourly.floods, hourly.players),
  };
}
