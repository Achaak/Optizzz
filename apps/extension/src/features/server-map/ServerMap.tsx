import { Amount } from "@/utils/Amount";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { loadAlliancesExport, loadPlayersExport, type AlliancesExport, type PlayersExport } from "@/data/exports";
import { loadSiteMap } from "@/data/site-map";
import { type Player } from "@optizzz/game/exports";
import { loadStoredLevels } from "@/data/levels";
import { levelOf, type KnownLevels } from "@/features/alliance-map/neighbor-table";
import { readSettings as readAllianceMapSettings, type Settings } from "@/features/alliance-map/settings";
import { enteredAtOf, useSharedAttackSpeeds } from "@/features/alliance-map/shared-levels";
import { CHART_COLORS } from "@/theme";
import { formatExportVersion } from "@/utils/export-date";
import type { AllianceGroupKind } from "@optizzz/map/alliance-groups";
import { fittedBounds } from "@optizzz/map/axes";
import { withinReach } from "@optizzz/map/reach";
import { ChipBar } from "./ChipBar";
import { PlayerTable } from "./PlayerTable";
import { ServerMapChart } from "./ServerMapChart";
import {
  addChip,
  highlightedPlayers,
  initialChips,
  needsBanned,
  sameTarget,
  shownPlayers,
  type Chip,
  type ChipTarget,
} from "@optizzz/map/selection";
import {
  DEFAULT_DISPLAY,
  loadPlayerPseudo,
  readServerMapSettings,
  writeServerMapSettings,
  type MapDisplay,
} from "./settings";
import { frameRequest, tableRows, zoomAround, type ZoomRequest } from "@optizzz/map/view";

interface Props {
  origin: string;
  /** Opened by « Voir sur la carte ». */
  target: ChipTarget | null;
  embedded: boolean;
  /** « Partage d'alliance » is on: the Attack Speed members shared counts. */
  sharing: boolean;
  /** The option « Lire les positions sur optizzz.fr » is on. */
  siteAllowed: boolean;
}

/**
 * The positions: from the Optizzz site when allowed (much lighter), else, or when it does not answer, from the export
 * (its cache when the API does not answer). `fromSite` tells where they came from.
 */
function usePositions(origin: string, siteAllowed: boolean) {
  const [players, setPlayers] = useState<PlayersExport | null>(null);
  const [alliances, setAlliances] = useState<AlliancesExport | null>(null);
  const [fromSite, setFromSite] = useState(false);
  const [error, setError] = useState(false);
  useEffect(() => {
    let current = true;
    const fromExport = () => {
      loadPlayersExport(origin).then(
        (loaded) => current && setPlayers(loaded),
        (e: unknown) => {
          console.error("[Optizzz] server map: loading the players export failed", e);
          if (current) setError(true);
        },
      );
      // Without alliances, only the pacts and wars buttons are missing.
      loadAlliancesExport(origin).then(
        (loaded) => current && setAlliances(loaded),
        (e: unknown) => {
          console.warn("[Optizzz] server map: loading the alliances export failed", e);
        },
      );
    };
    if (!siteAllowed) fromExport();
    else
      void loadSiteMap(origin).then((site) => {
        if (!current) return;
        if (!site) {
          fromExport();
          return;
        }
        setFromSite(true);
        setPlayers(site.players);
        setAlliances(site.alliances);
      });
    return () => {
      current = false;
    };
  }, [origin, siteAllowed]);
  return { players, alliances, fromSite, error };
}

const PALETTES: Record<AllianceGroupKind, readonly string[]> = {
  mine: [CHART_COLORS.member],
  pacts: CHART_COLORS.allies,
  wars: CHART_COLORS.enemies,
  others: CHART_COLORS.chips,
};

/** What a player or another alliance is coloured with: not my alliance's own colour, kept for it. */
const paletteFor = (group: AllianceGroupKind, myTag: string | null) =>
  group === "others" && myTag ? PALETTES.others.filter((color) => color !== CHART_COLORS.member) : PALETTES[group];

export function ServerMap({ origin, target, embedded, sharing, siteAllowed }: Props) {
  const host = new URL(origin).host;
  const { players: playersExport, alliances: alliancesExport, fromSite, error } = usePositions(origin, siteAllowed);
  /** Null until the chips at opening are known. */
  const [storedChips, setStoredChips] = useState<Chip[] | null>(null);
  const [display, setDisplay] = useState<MapDisplay>(DEFAULT_DISPLAY);
  const showMe = display.showMe;
  const [pseudo, setPseudo] = useState<string | null | undefined>(undefined);
  const [mapSettings, setMapSettings] = useState<Settings | null>(null);
  const [labLevel, setLabLevel] = useState<number | null>(null);
  const [referenceId, setReferenceId] = useState<number | null>(null);
  const [focusedId, setFocusedId] = useState<number | null>(null);
  const [zoom, setZoom] = useState<ZoomRequest | null>(null);

  useEffect(() => {
    void loadPlayerPseudo(origin).then(setPseudo);
    // Levels entered on the alliance map, and mine as last read on the Laboratory: no request from here.
    void readAllianceMapSettings(host).then(setMapSettings);
    void loadStoredLevels(origin).then((levels) => setLabLevel(levels.attackSpeed ?? null));
  }, [origin, host]);

  const allPlayers = useMemo(() => playersExport?.players ?? [], [playersExport]);
  const players = useMemo(() => shownPlayers(allPlayers, display.banned), [allPlayers, display.banned]);
  // On every player: showing the banned does not move the map.
  const bounds = useMemo(() => fittedBounds(allPlayers.length > 0 ? allPlayers : [{ x: 0, y: 0 }]), [allPlayers]);
  const me = useMemo(() => players.find((player) => player.pseudo === pseudo) ?? null, [players, pseudo]);
  const myTag = me?.alliance ?? null;
  /** The players drawn and listed: those within the reach asked. */
  const reached = useMemo(
    () => (me ? players.filter((player) => withinReach(player.field, me.field, display.reach)) : players),
    [players, me, display.reach],
  );

  // The chips at opening, once the export says who I am and where my alliance is; then saved at each change.
  const ready = playersExport !== null && pseudo !== undefined;
  /** The players of `chips`, and me when my marker is shown, framed. */
  const frame = useCallback(
    (chips: readonly Chip[], withMe: boolean, among: readonly Player[] = reached) => {
      const points = [...highlightedPlayers(chips, among).keys()];
      setZoom(frameRequest(withMe && me && !points.includes(me) ? [me, ...points] : points, Date.now()));
    },
    [reached, me],
  );
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || opened.current) return;
    opened.current = true;
    void readServerMapSettings(host).then(({ chips: stored, ...settings }) => {
      const mine = myTag ? { tag: myTag, color: CHART_COLORS.member } : null;
      const chips = initialChips(stored, mine, target, CHART_COLORS.chips);
      setStoredChips(chips);
      // A banned player or an alliance banned whole (« Voir sur la carte » from its page): the banned are shown.
      const banned = settings.banned || needsBanned(chips, allPlayers);
      // Opened on someone (« Voir sur la carte »): shown even out of reach.
      const reach = target ? "all" : settings.reach;
      setDisplay({ ...settings, banned, reach });
      frame(
        chips,
        settings.showMe,
        shownPlayers(allPlayers, banned).filter((player) => !me || withinReach(player.field, me.field, reach)),
      );
    });
  }, [host, ready, me, myTag, target, frame, allPlayers]);
  useEffect(() => {
    if (!storedChips) return;
    writeServerMapSettings(host, { chips: storedChips, ...display }).catch((error: unknown) => {
      console.error("[Optizzz] saving the server map failed", error);
    });
  }, [host, storedChips, display]);

  const chips = useMemo(() => storedChips ?? [], [storedChips]);
  const highlighted = useMemo(() => highlightedPlayers(chips, reached), [chips, reached]);
  const outOfReach = useMemo(
    () => (reached === players ? 0 : highlightedPlayers(chips, players).size - highlighted.size),
    [chips, players, reached, highlighted],
  );

  const members = useMemo(() => players.filter((player) => myTag && player.alliance === myTag), [players, myTag]);
  const shared = useSharedAttackSpeeds(origin, myTag, members, sharing);
  const levels = useMemo<KnownLevels>(
    () => ({
      myId: me?.id ?? null,
      labLevel: labLevel ?? mapSettings?.labLevel ?? null,
      manualLevel: mapSettings?.manualLevel ?? null,
      byPlayer: new Map(Object.entries(mapSettings?.playerLevels ?? {}).map(([id, level]) => [Number(id), level])),
      enteredAt: enteredAtOf(mapSettings?.playerLevelsAt ?? {}),
      shared,
    }),
    [me?.id, labLevel, mapSettings, shared],
  );

  const reference = players.find((player) => player.id === referenceId) ?? me;
  const level = useMemo(
    () => (reference ? levelOf(reference.id, levels) : { level: 0, estimated: true }),
    [reference, levels],
  );
  const rows = useMemo(
    () => (reference ? tableRows(reference, highlighted, level) : []),
    [reference, highlighted, level],
  );

  const setChips = (next: Chip[], { reframe = false } = {}) => {
    setStoredChips(next);
    if (reframe) frame(next, showMe);
  };

  const profileUrl = (player: Player) => `${origin}/Membre.php?Pseudo=${encodeURIComponent(player.pseudo)}`;
  const linkTarget = embedded ? "_top" : "_blank";

  if (error) {
    return (
      <div className="optizzz-server-map server-map optizzz-panel optizzz-panel--danger">
        Impossible de charger les positions : l'export public de Fourmizzz ne répond pas. Réessayez dans quelques
        minutes.
      </div>
    );
  }
  if (!playersExport || !storedChips)
    return <div className="optizzz-server-map server-map optizzz-panel">Chargement des positions…</div>;

  return (
    <div className="optizzz-server-map server-map optizzz-panel">
      <h2 className="optizzz-panel-title">Carte du serveur {host.split(".")[0]?.toUpperCase()}</h2>
      <p className="optizzz-note">
        <Amount value={players.length} /> joueurs · positions du {formatExportVersion(playersExport.version)}
        {fromSite && " (via optizzz.fr)"}
        {!me && " · connectez-vous au jeu sur ce serveur pour vous situer sur la carte"}
      </p>
      <ChipBar
        players={players}
        alliances={alliancesExport?.alliances ?? []}
        chips={chips}
        myTag={myTag}
        onAdd={(target) => setChips(addChip(chips, target, paletteFor("others", myTag)), { reframe: true })}
        onToggle={(targets, shown, group) => {
          if (!shown) {
            setChips(chips.filter((chip) => !targets.some((target) => sameTarget(chip, target))));
            return;
          }
          // One hue family per camp: each alliance takes the next colour of its camp.
          const next = targets.reduce<Chip[]>(
            (added, target) => addChip(added, target, paletteFor(group, myTag)),
            [...chips],
          );
          setChips(next, { reframe: true });
        }}
        onRemove={(chip) => setChips(chips.filter((other) => !sameTarget(other, chip)))}
        onColor={(chip, color) =>
          setChips(chips.map((other) => (sameTarget(other, chip) ? { ...other, color } : other)))
        }
        myField={me?.field ?? null}
        onFilter={(chip, filter) =>
          setChips(chips.map((other) => (sameTarget(other, chip) ? { ...other, filter } : other)))
        }
      />
      <ServerMapChart
        players={reached}
        everyone={allPlayers}
        outOfReach={outOfReach}
        highlighted={highlighted}
        me={me}
        display={display}
        onDisplay={(change) => setDisplay((current) => ({ ...current, ...change }))}
        reference={reference}
        level={level}
        focusedId={focusedId}
        bounds={bounds}
        zoom={zoom}
        onFrame={() => frame(chips, showMe)}
        onZoom={setZoom}
        onReference={(player) => setReferenceId(player.id)}
        onOpenProfile={(player) => window.open(profileUrl(player), linkTarget)}
      />
      {reference ? (
        <PlayerTable
          rows={rows}
          open={display.tableOpen}
          onOpen={(tableOpen) => setDisplay((current) => ({ ...current, tableOpen }))}
          reference={reference}
          profileUrl={profileUrl}
          linkTarget={linkTarget}
          onFocus={setFocusedId}
          onZoom={(player) => setZoom(zoomAround(player, Date.now()))}
          onReference={(player) => setReferenceId(player.id)}
          onReferenceMe={me && reference.id !== me.id ? () => setReferenceId(null) : undefined}
        />
      ) : (
        <p className="optizzz-note">Cliquez sur un joueur de la carte pour mesurer les distances depuis lui.</p>
      )}
    </div>
  );
}
