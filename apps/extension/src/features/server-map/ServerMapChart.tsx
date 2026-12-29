import { ScatterChart } from "echarts/charts";
import { DataZoomComponent, GridComponent, TooltipComponent } from "echarts/components";
import * as echarts from "echarts/core";
import { LabelLayout } from "echarts/features";
import { CanvasRenderer } from "echarts/renderers";
// The ESM build: the CommonJS one (lib/core) resolves to the module object instead of the component.
import ReactECharts from "echarts-for-react/esm/core";
import { useMemo } from "react";
import type { Player } from "@optizzz/game/exports";
import type { Level } from "@optizzz/game/travel";
import { formatNumber } from "@optizzz/game/format/number-format";
import { fittedHeight, type MapWindow } from "@optizzz/map/axes";
import { CHART_COLORS } from "@/theme";
import { useMapChart } from "@optizzz/map/use-map-chart";
import { useMapView } from "@optizzz/map/use-map-view";
import { REACHES, type Reach } from "@optizzz/map/reach";
import { buildServerMapOption, playerAt } from "@optizzz/map/chart-option";
import type { Chip } from "@optizzz/map/selection";
import type { MapDisplay } from "./settings";
import { showPseudos, type ZoomRequest } from "@optizzz/map/view";
import { Dropdown } from "./Dropdown";

echarts.use([ScatterChart, GridComponent, TooltipComponent, DataZoomComponent, LabelLayout, CanvasRenderer]);

interface ChartEvent {
  seriesIndex?: number;
  dataIndex: number;
}

interface Props {
  /** The players within the reach asked (`display.reach`). */
  players: readonly Player[];
  /** Every player of the server, to name who colonized one. */
  everyone: readonly Player[];
  /** Chosen players left out by the reach. */
  outOfReach: number;
  highlighted: ReadonlyMap<Player, Chip>;
  me: Player | null;
  /**
   * « Affichage » my marker (hidden, I am a point of my alliance like the others), the other players, every name, the
   * banned (`players` holds them only then).
   */
  display: MapDisplay;
  onDisplay: (change: Partial<MapDisplay>) => void;
  reference: Player | null;
  level: Level;
  focusedId: number | null;
  /** The whole server (`fittedBounds`). */
  bounds: MapWindow;
  /** The part of the map asked last: opening, a chip added, the table's magnifier, the buttons. */
  zoom: ZoomRequest | null;
  /** « Réinitialiser le zoom »: back to the chosen players. */
  onFrame: () => void;
  onZoom: (request: ZoomRequest) => void;
  onReference: (player: Player) => void;
  onOpenProfile: (player: Player) => void;
}

const REACH_LABELS: Record<Reach, string> = { all: "Tous", mine: "À ma portée", theirs: "À leur portée" };
const REACH_TITLES: Record<Reach, string> = {
  all: "Tous les joueurs, quel que soit leur TDC",
  mine: "Les joueurs que votre TDC vous permet d'attaquer (de 50 % à 300 % du vôtre)",
  theirs: "Les joueurs que leur TDC autorise à vous attaquer",
};

interface DisplayOptionProps {
  className: string;
  label: string;
  detail: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

function DisplayOption({ className, label, detail, checked, onChange }: DisplayOptionProps) {
  return (
    <label className={className}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span>
        {label}
        <span className="detail">{detail}</span>
      </span>
    </label>
  );
}

const MAX_HEIGHT = 720;
/** What stays visible above the map in the window: title, search, chips, toolbar. */
const ABOVE_MAP = 230;

/** The map fits the window (the in-game dialog or a tab): its bottom is seen without scrolling. */
const maxHeight = () => Math.max(320, Math.min(MAX_HEIGHT, window.innerHeight - ABOVE_MAP));

export function ServerMapChart(props: Props) {
  const {
    players,
    everyone,
    outOfReach,
    highlighted,
    me,
    display,
    onDisplay,
    reference,
    level,
    focusedId,
    bounds,
    zoom,
    onFrame,
    onZoom,
    onReference,
    onOpenProfile,
  } = props;
  const { showMe, others, allNames, banned, reach } = display;
  /** Drawn apart with its marker; hidden, I am drawn as a member of my alliance's chip. */
  const marked = showMe ? me : null;
  const { chartRef, boxRef, width, height, zoomTo } = useMapChart((width) => fittedHeight(width, maxHeight(), bounds));
  // The chart is drawn once the width is known: a request made before waits for it.
  const drawn = width > 0;
  const { axes, view, onZoomed } = useMapView({ server: bounds, zoom, size: { width, height }, ready: drawn, zoomTo });

  const chosen = useMemo(() => [...highlighted.keys()], [highlighted]);
  const pseudos = showPseudos(view, chosen);
  const option = useMemo(
    () =>
      buildServerMapOption({
        palette: CHART_COLORS,
        players,
        everyone,
        highlighted,
        me: marked,
        plainId: showMe ? null : (me?.id ?? null),
        reference,
        level,
        pseudos,
        allNames,
        others,
        focusedId,
        axes,
        server: bounds,
        view,
        size: { width, height },
      }),
    [
      players,
      everyone,
      highlighted,
      marked,
      showMe,
      me,
      reference,
      level,
      pseudos,
      allNames,
      others,
      focusedId,
      axes,
      bounds,
      view,
      width,
      height,
    ],
  );

  const onEvents = {
    click: (event: ChartEvent) => {
      const player = playerAt({ players, highlighted, me: marked }, event);
      if (player) onReference(player);
    },
    dblclick: (event: ChartEvent) => {
      const player = playerAt({ players, highlighted, me: marked }, event);
      if (player) onOpenProfile(player);
    },
    // Zoomed or moved by hand, or a request applied: pseudos or tags.
    datazoom: onZoomed,
  };

  return (
    <div className="chart optizzz-well">
      <div className="chart-toolbar">
        {me && (
          <div className="optizzz-segmented reach" role="group" aria-label="Joueurs montrés">
            {REACHES.map((value) => (
              <button
                key={value}
                type="button"
                aria-pressed={reach === value}
                title={REACH_TITLES[value]}
                onClick={() => onDisplay({ reach: value })}
              >
                {REACH_LABELS[value]}
              </button>
            ))}
          </div>
        )}
        <Dropdown className="display" label="Affichage" title="Ce que la carte montre en plus des joueurs choisis">
          {me && (
            <DisplayOption
              className="show-me"
              label="Ma position"
              detail="Votre losange, toujours nommé"
              checked={showMe}
              onChange={(checked) => onDisplay({ showMe: checked })}
            />
          )}
          <DisplayOption
            className="others"
            label="Les autres joueurs"
            detail="Les joueurs non choisis, en gris"
            checked={others}
            onChange={(checked) => onDisplay({ others: checked })}
          />
          <DisplayOption
            className="all-names"
            label="Tous les noms"
            detail="Le pseudo de chaque joueur choisi, même dézoomé"
            checked={allNames}
            onChange={(checked) => onDisplay({ allNames: checked })}
          />
          <DisplayOption
            className="banned"
            label="Les bannis"
            detail="Marqués d'une croix"
            checked={banned}
            onChange={(checked) => onDisplay({ banned: checked })}
          />
        </Dropdown>
        {outOfReach > 0 && (
          <span className="optizzz-note" role="status">
            {formatNumber(outOfReach)} joueur{outOfReach > 1 ? "s choisis masqués" : " choisi masqué"}, hors de portée
          </span>
        )}
        <div className="zoom-buttons">
          <button type="button" onClick={onFrame} title="Revenir sur vous et les joueurs ou alliances choisis">
            Cadrer la sélection
          </button>
          <button
            type="button"
            onClick={() => onZoom({ full: true, at: Date.now() })}
            title="Dézoomer pour voir toute la carte du serveur"
          >
            Voir tout le serveur
          </button>
        </div>
      </div>
      <div ref={boxRef}>
        {drawn && (
          <ReactECharts
            ref={chartRef}
            echarts={echarts}
            option={option}
            onEvents={onEvents}
            lazyUpdate
            style={{ width: "100%", height }}
          />
        )}
      </div>
      <p className="optizzz-note">
        <span className="hint-mouse">
          Ctrl + molette : zoom · Glisser : déplacer · Clic : distances depuis ce joueur · Double-clic : profil
        </span>
        <span className="hint-touch">
          Pincer : zoom · Glisser : déplacer · Toucher un joueur : distances depuis lui
        </span>
      </p>
    </div>
  );
}
