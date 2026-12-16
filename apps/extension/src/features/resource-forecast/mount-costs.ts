// The forecast line added to each row of construction.php and laboratoire.php, under its description.
import { formatAmount } from "@optizzz/game/format/number-format";
import { placeInRow } from "@/utils/row-extras";
import { formatDuration, formatEndTime } from "@optizzz/game/format/time-format";
import type { WorkQueue } from "@optizzz/game/pages/work-queue";
import { forecastFor, type ColonyState, type Forecast, type Resource } from "@optizzz/game/forecast";
import { readCosts, type Cost } from "@optizzz/game/pages/resources";

const LINE_CLASS = "optizzz-forecast";
const RESOURCE_NAMES: Record<Resource, string> = { food: "nourriture", materials: "matériaux" };

/** Forecasts of each row, computed once per state: only the countdowns move afterwards. */
const computed = new WeakMap<ColonyState, Map<Element, Forecast>>();

/**
 * Adds (or redraws) a forecast line under the cost of every row that cannot be started right now.
 * `readAt` is when `state` was read (the page load); `now` only moves the countdowns on.
 */
export function renderCostForecasts(
  doc: Document,
  state: ColonyState,
  queue: WorkQueue | null,
  readAt: Date,
  now = readAt,
): void {
  for (const old of doc.querySelectorAll(`.${LINE_CLASS}`)) old.remove();
  const forecasts = computed.get(state) ?? new Map<Element, Forecast>();
  computed.set(state, forecasts);

  for (const { cost, locked, description } of readCosts(doc)) {
    if (locked || !description) continue;
    const forecast = forecasts.get(description) ?? forecastFor(state, cost, queue, readAt);
    forecasts.set(description, forecast);
    // With Compte+, the game shows the time left before paying (clock icon): only the hour is added. That clock
    // forgets the colony's pillage (seen on S5, 2026-12-16): a colony gets its own time left, and why it differs.
    const gameShowsDelay = !!description.closest("tr")?.querySelector('.cout_amelioration img[src$="horloge.png"]');
    const pillaged = gameShowsDelay && state.taxRate > 0 && forecast.affordability.kind === "at";
    const parts = [
      describe(forecast, now, gameShowsDelay && !pillaged),
      pillaged && `pillage de ${String(Math.round(state.taxRate * 100))} % compté`,
      describeMissing(state, cost, forecast),
    ].filter(Boolean);
    if (!parts[0]) continue;

    const line = doc.createElement("div");
    line.title = "Optizzz : estimation d'après les récoltes, la champignonnière et l'armée";
    line.textContent = parts.join(" · ");
    placeInRow(description, LINE_CLASS, line);
  }
}

function describe({ affordability, readyAt, blockedBy }: Forecast, now: Date, hourOnly: boolean): string | null {
  switch (affordability.kind) {
    case "workers":
      return `Il manque ${formatAmount(affordability.missing)} ouvrières`;
    case "warehouse":
      return `Entrepôt trop petit (capacité ${formatAmount(affordability.capacity)})`;
    case "never":
      return "Jamais au rythme actuel";
    case "now":
    case "at": {
      if (!readyAt) return null;
      const remaining = Math.max(0, readyAt.getTime() - now.getTime());
      const when = hourOnly
        ? formatEndTime(readyAt, now)
        : `dans ${formatDuration(remaining)} (${formatEndTime(readyAt, now)})`;
      return blockedBy === "queue" ? `Disponible ${when} · file pleine` : `Disponible ${when}`;
    }
  }
}

function describeMissing(state: ColonyState, cost: Cost, { affordability }: Forecast): string | null {
  if (affordability.kind === "now" || affordability.kind === "workers" || affordability.kind === "warehouse")
    return null;
  const missing = (["food", "materials"] as const)
    .filter((resource) => cost[resource] > state[resource])
    .map((resource) => `${formatAmount(Math.ceil(cost[resource] - state[resource]))} ${RESOURCE_NAMES[resource]}`);
  return missing.length ? `manque ${missing.join(", ")}` : null;
}
