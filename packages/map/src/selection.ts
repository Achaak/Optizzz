// Who the server map shows in colour: chips of players and alliances. See docs/features/carte-serveur.md.
import type { Alliance, Player } from "@optizzz/game/exports";
import { sameTag } from "@optizzz/game/diplomacy";
import { formatAmount } from "@optizzz/game/format/number-format";
import { colorDistance, lightness, MIN_COLOR_DISTANCE, mixed } from "./color-distance";
import { passesFilter, type ChipFilter } from "./filter";

/** `unaffiliated`: every player without an alliance. */
export type ChipTarget = { kind: "player"; id: number } | { kind: "alliance"; tag: string } | { kind: "unaffiliated" };
/** `filter`: only the players within it are drawn in colour (alliances and « Sans alliance »). */
export type Chip = ChipTarget & { color: string; filter?: ChipFilter };

export interface Suggestion {
  target: ChipTarget;
  label: string;
  /** Alliance and coordinates of a player, name and size of an alliance. */
  detail: string;
}

const normalize = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

export const UNAFFILIATED_LABEL = "Sans alliance";

export function sameTarget(a: ChipTarget, b: ChipTarget): boolean {
  if (a.kind === "player") return b.kind === "player" && a.id === b.id;
  if (a.kind === "alliance") return b.kind === "alliance" && sameTag(a.tag, b.tag);
  return b.kind === "unaffiliated";
}

/**
 * The players a map shows: the banned only when asked (« les bannis »). Every function below takes these: a banned
 * player left in is searched, chosen and drawn like the others.
 */
export const shownPlayers = (players: readonly Player[], withBanned: boolean): Player[] =>
  withBanned ? [...players] : players.filter((player) => !player.isBanned);

/** Players without an alliance. */
export const countUnaffiliated = (players: readonly Player[]) => players.filter((player) => !player.alliance).length;

/** 0: whole match, 1: starts with the query, 2: contains it, null: no match. */
function rank(texts: readonly string[], query: string): number | null {
  let best: number | null = null;
  for (const text of texts.map(normalize)) {
    const at = text.indexOf(query);
    const score = at < 0 ? null : text === query ? 0 : at === 0 ? 1 : 2;
    if (score !== null && (best === null || score < best)) best = score;
  }
  return best;
}

/** Whether one of `texts` contains `query`, without case nor accents; an empty query matches all. */
export const matchesQuery = (texts: readonly string[], query: string) => rank(texts, normalize(query)) !== null;

/** Players and alliances matching the search box, best first, without those already chosen. */
export function searchSuggestions(
  query: string,
  players: readonly Player[],
  alliances: readonly Alliance[],
  chips: readonly ChipTarget[],
  limit = 10,
): Suggestion[] {
  const wanted = normalize(query);
  if (!wanted) return [];
  const found: (Suggestion & { score: number })[] = [];
  const chosen = (target: ChipTarget) => chips.some((chip) => sameTarget(chip, target));
  const unaffiliated = { kind: "unaffiliated" } as const;
  const unaffiliatedScore = rank([UNAFFILIATED_LABEL], wanted);
  if (unaffiliatedScore !== null && !chosen(unaffiliated)) {
    const count = countUnaffiliated(players);
    const detail = `${formatAmount(count)} joueur${count > 1 ? "s" : ""}`;
    found.push({ target: unaffiliated, label: UNAFFILIATED_LABEL, detail, score: unaffiliatedScore });
  }
  for (const alliance of alliances) {
    const score = rank([alliance.tag, alliance.name], wanted);
    const target = { kind: "alliance", tag: alliance.tag } as const;
    if (score === null || chosen(target)) continue;
    const members = `${formatAmount(alliance.playersCount)} membre${alliance.playersCount > 1 ? "s" : ""}`;
    found.push({ target, label: alliance.tag, detail: `${alliance.name} · ${members}`, score });
  }
  for (const player of players) {
    const score = rank([player.pseudo], wanted);
    const target = { kind: "player", id: player.id } as const;
    if (score === null || chosen(target)) continue;
    const banned = player.isBanned ? " · banni" : "";
    const detail = `${player.alliance ?? "sans alliance"} · ${String(player.x)} ; ${String(player.y)}${banned}`;
    found.push({ target, label: player.pseudo, detail, score });
  }
  // « Sans alliance », then alliances before players at the same rank: stable sort keeps them first.
  found.sort((a, b) => a.score - b.score || a.label.length - b.label.length);
  return found.slice(0, limit).map(({ target, label, detail }) => ({ target, label, detail }));
}

/** The players an alliance or « Sans alliance » chip stands for, before its filter. */
export function playersOf(target: ChipTarget, players: readonly Player[]): Player[] {
  return players.filter((player) => {
    if (target.kind === "player") return player.id === target.id;
    if (target.kind === "alliance") return player.alliance !== null && sameTag(player.alliance, target.tag);
    return !player.alliance;
  });
}

/**
 * Whether a chip stands only for banned players (a banned player, an alliance banned whole): the map then shows the
 * banned, or it would open on nothing. `players`: all of them, the banned in.
 */
export function needsBanned(chips: readonly ChipTarget[], players: readonly Player[]): boolean {
  return chips.some((chip) => {
    const found = playersOf(chip, players);
    return found.length > 0 && found.every((player) => player.isBanned);
  });
}

/** Darker and lighter shades of a palette, no lighter nor darker than its own colours: they show on its background. */
function shadesOf(palette: readonly string[]): string[] {
  const range = palette.map(lightness);
  const [darkest, lightest] = [Math.min(...range), Math.max(...range)];
  return palette
    .flatMap((color) => [0.2, 0.35, 0.5, 0.65].flatMap((share) => [mixed(color, 0, share), mixed(color, 255, share)]))
    .filter((color) => lightness(color) >= darkest && lightness(color) <= lightest);
}

/**
 * The first colour of `palette` that no colour of `used` looks like; when there is none left, the colour or shade of
 * the palette the furthest from them, so that two chips do not share a colour.
 */
export function freeColor(used: readonly string[], palette: readonly string[]): string {
  const gap = (color: string) => Math.min(...used.map((other) => colorDistance(color, other)));
  const free = palette.find((color) => gap(color) >= MIN_COLOR_DISTANCE);
  if (free) return free;
  let best = { color: palette[0] ?? "#000000", gap: -1 };
  for (const color of [...palette, ...shadesOf(palette)]) {
    const apart = gap(color);
    if (apart > best.gap) best = { color, gap: apart };
  }
  return best.color;
}

/** Adds a target once, in a colour of `palette` of its own. */
export function addChip(chips: readonly Chip[], target: ChipTarget, palette: readonly string[]): Chip[] {
  if (chips.some((chip) => sameTarget(chip, target))) return [...chips];
  const used = chips.map((chip) => chip.color);
  return [...chips, { ...target, color: freeColor(used, palette) }];
}

/**
 * Chips at opening: what was chosen last, else my alliance (in its own colour). Opened on a target (« Voir sur la
 * carte »): my alliance and that target only, the target in the first of `palette`.
 */
export function initialChips(
  stored: readonly Chip[] | null,
  mine: { tag: string; color: string } | null,
  target: ChipTarget | null,
  palette: readonly string[],
): Chip[] {
  const myChips: Chip[] = mine ? [{ kind: "alliance", tag: mine.tag, color: mine.color }] : [];
  if (target) return addChip(myChips, target, palette);
  return stored ? [...stored] : myChips;
}

/**
 * Players drawn in colour, with their chip: a player's own chip wins over their alliance's (or « Sans alliance »).
 * Those its filter rules out stay in grey.
 */
export function highlightedPlayers(chips: readonly Chip[], players: readonly Player[]): Map<Player, Chip> {
  const byId = new Map<number, Chip>();
  const byTag = new Map<string, Chip>();
  let unaffiliated: Chip | undefined;
  for (const chip of chips) {
    if (chip.kind === "player") byId.set(chip.id, chip);
    else if (chip.kind === "alliance") byTag.set(chip.tag.toLowerCase(), chip);
    else unaffiliated = chip;
  }
  const highlighted = new Map<Player, Chip>();
  for (const player of players) {
    const chip = byId.get(player.id) ?? (player.alliance ? byTag.get(player.alliance.toLowerCase()) : unaffiliated);
    if (chip && passesFilter(player, chip.filter)) highlighted.set(player, chip);
  }
  return highlighted;
}
