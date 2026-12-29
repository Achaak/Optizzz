import { useMemo, useState } from "react";
import type { Alliance, Player } from "@optizzz/game/exports";
import { allianceGroups, type AllianceGroupKind } from "@optizzz/map/alliance-groups";
import { countUnaffiliated, matchesQuery, sameTarget, UNAFFILIATED_LABEL } from "@optizzz/map/selection";
import type { Chip, ChipTarget } from "@optizzz/map/selection";
import { Amount } from "@/utils/Amount";
import { Dropdown } from "./Dropdown";

interface Props {
  players: readonly Player[];
  alliances: readonly Alliance[];
  chips: readonly Chip[];
  myTag: string | null;
  /** Ticks or unticks alliances of one group, which gives new chips their family of colours. */
  onToggle: (targets: ChipTarget[], shown: boolean, group: AllianceGroupKind) => void;
}

const GROUP_LABELS: Record<AllianceGroupKind, string> = {
  mine: "Votre alliance",
  pacts: "Vos pactes",
  wars: "Vos guerres",
  others: "Autres alliances, par TDC",
};

const targetOf = (alliance: Alliance): ChipTarget => ({ kind: "alliance", tag: alliance.tag });

/** Every alliance to tick on the map: my diplomacy first, then the others as the game ranks them. */
export function AllianceMenu(props: Props) {
  const chosen = props.chips.filter((chip) => chip.kind !== "player").length;
  return (
    <Dropdown
      className="alliance-menu"
      label={chosen > 0 ? `Alliances (${String(chosen)})` : "Alliances"}
      title="Cocher les alliances à montrer : vos pactes, vos guerres, puis toutes les autres"
    >
      <AllianceList {...props} />
    </Dropdown>
  );
}

function AllianceList({ players, alliances, chips, myTag, onToggle }: Props) {
  const [query, setQuery] = useState("");
  const groups = useMemo(() => allianceGroups(alliances, myTag, query), [alliances, myTag, query]);
  const unaffiliated = useMemo(() => countUnaffiliated(players), [players]);
  const showUnaffiliated = unaffiliated > 0 && matchesQuery([UNAFFILIATED_LABEL], query);
  const chipOf = (target: ChipTarget) => chips.find((chip) => sameTarget(chip, target));

  const dot = (chip: Chip | undefined) => (
    <span className="dot" style={{ background: chip?.color ?? "transparent" }} aria-hidden="true" />
  );

  return (
    <>
      <input
        type="search"
        aria-label="Chercher une alliance"
        placeholder="Chercher une alliance…"
        value={query}
        autoFocus
        onChange={(event) => setQuery(event.target.value)}
      />
      <div className="alliance-groups">
        {groups.map(({ kind, entries }) => {
          const targets = entries.map(({ alliance }) => targetOf(alliance));
          const allShown = targets.every(chipOf);
          return (
            <section key={kind} aria-label={GROUP_LABELS[kind]}>
              <h3>
                {GROUP_LABELS[kind]}
                {(kind === "pacts" || kind === "wars") && (
                  <button
                    type="button"
                    className="optizzz-button-link"
                    onClick={() => onToggle(targets, !allShown, kind)}
                  >
                    {allShown ? "tout décocher" : "tout cocher"}
                  </button>
                )}
              </h3>
              {entries.map(({ alliance, relation }) => {
                const target = targetOf(alliance);
                const chip = chipOf(target);
                return (
                  <label key={alliance.tag} title={alliance.name}>
                    <input
                      type="checkbox"
                      checked={chip !== undefined}
                      onChange={(event) => onToggle([target], event.target.checked, kind)}
                    />
                    {dot(chip)}
                    <b>{alliance.tag}</b>
                    <span className="detail">{relation ?? alliance.name}</span>
                    <span className="field">
                      <Amount value={alliance.totalField} /> cm²
                    </span>
                  </label>
                );
              })}
            </section>
          );
        })}
        {showUnaffiliated && (
          <section aria-label={UNAFFILIATED_LABEL}>
            <h3>{UNAFFILIATED_LABEL}</h3>
            <label>
              <input
                type="checkbox"
                checked={chipOf({ kind: "unaffiliated" }) !== undefined}
                onChange={(event) => onToggle([{ kind: "unaffiliated" }], event.target.checked, "others")}
              />
              {dot(chipOf({ kind: "unaffiliated" }))}
              <span className="detail">Tous les joueurs sans alliance</span>
              <span className="field">
                <Amount value={unaffiliated} /> joueur{unaffiliated > 1 ? "s" : ""}
              </span>
            </label>
          </section>
        )}
        {groups.length === 0 && !showUnaffiliated && (
          <p className="optizzz-note">
            {alliances.length === 0 ? "Les alliances ne sont pas encore chargées." : "Aucune alliance de ce nom."}
          </p>
        )}
      </div>
    </>
  );
}
