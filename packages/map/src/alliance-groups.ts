// The alliances one may tick on the server map: mine and its diplomacy first, then the others.
// See docs/features/carte-serveur.md.
import { diplomacyWith, sameTag, WAR_LABELS } from "@optizzz/game/diplomacy";
import type { Alliance } from "@optizzz/game/exports";
import { matchesQuery } from "./selection";

export type AllianceGroupKind = "mine" | "pacts" | "wars" | "others";

export interface AllianceEntry {
  alliance: Alliance;
  /** The kind of pact as the alliances wrote it (« PNA »), or who declared the war; null without diplomacy. */
  relation: string | null;
}

export interface AllianceGroup {
  kind: AllianceGroupKind;
  entries: AllianceEntry[];
}

/** Groups with at least one alliance matching `query` (tag or name), each by decreasing TDC as the game's ranking. */
export function allianceGroups(alliances: readonly Alliance[], myTag: string | null, query = ""): AllianceGroup[] {
  const mine = myTag === null ? undefined : alliances.find((alliance) => sameTag(alliance.tag, myTag));
  const groups: Record<AllianceGroupKind, AllianceEntry[]> = { mine: [], pacts: [], wars: [], others: [] };
  for (const alliance of [...alliances].sort((a, b) => b.totalField - a.totalField)) {
    if (!matchesQuery([alliance.tag, alliance.name], query)) continue;
    const diplomacy = diplomacyWith(mine, alliance);
    if (alliance === mine) groups.mine.push({ alliance, relation: null });
    else if (diplomacy?.kind === "pact") groups.pacts.push({ alliance, relation: diplomacy.name || "Pacte" });
    else if (diplomacy?.kind === "war") groups.wars.push({ alliance, relation: WAR_LABELS[diplomacy.declaredBy] });
    else groups.others.push({ alliance, relation: null });
  }
  return (["mine", "pacts", "wars", "others"] as const)
    .map((kind) => ({ kind, entries: groups[kind] }))
    .filter((group) => group.entries.length > 0);
}
