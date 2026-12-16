import { formatCountdown, formatEndTime } from "@optizzz/game/format/time-format";
import { progressOf } from "./progress";
import { readWorkQueue, type WorkQueue } from "@optizzz/game/pages/work-queue";
import { htmlElement } from "@/utils/html";

const EMPTY: Record<WorkQueue["kind"], string> = {
  construction: "Aucune construction en cours",
  research: "Aucune recherche en cours",
};

export interface MountedWorkQueue {
  table: HTMLTableElement;
  /** Redraws the remaining times and progress bars, in place. */
  update: (now: Date) => void;
  /** An item still running when the page was read has ended, a moment ago: time to reload the page. */
  ended: (now: Date) => boolean;
}

/** Leaves the game a moment to finish the work on its side before the page is read again. */
const RELOAD_GRACE_MS = 2_000;

/**
 * Hides the game's « - Champignonnière 9 se termine dans : … » lines and shows a table in their place.
 * The lines are only hidden, so the game's own countdown scripts keep finding their elements.
 */
export function mountWorkQueue(doc: Document, loadedAt: Date): MountedWorkQueue {
  const queue = readWorkQueue(doc, loadedAt);
  const anchor = hideGameLines(doc);

  const table = htmlElement(
    doc,
    "table",
    `<table class="optizzz-work-queue optizzz-table optizzz-table--framed"><thead><tr><th>${queue.kind === "construction" ? "Construction" : "Recherche"}</th>
    <th>État</th><th>Progression</th><th>Temps restant</th><th>Fin</th><th></th></tr></thead>
    <tbody></tbody><tfoot><tr><td colspan="6"></td></tr></tfoot></table>`,
  );
  if (anchor) anchor.before(table);
  else doc.querySelector("#centre")?.prepend(table);

  const rows = buildRows(table, queue);
  const update = (now: Date) => {
    render(table, queue, rows, now);
  };
  update(loadedAt);
  // Only items that were still running at load count: one the game shows at 0 s cannot reload the page over and over.
  const ended = (now: Date) =>
    queue.items.some((item) => item.endsAt > loadedAt && item.endsAt.getTime() + RELOAD_GRACE_MS <= now.getTime());
  return { table, update, ended };
}

interface Row {
  state: HTMLTableCellElement;
  bar: HTMLElement;
  percent: Text;
  remaining: HTMLTableCellElement;
  end: HTMLTableCellElement;
}

/** Builds one row per item, once: the update only rewrites texts, so a hovered or focused « Annuler » stays put. */
function buildRows(table: HTMLTableElement, queue: WorkQueue): Row[] {
  const doc = table.ownerDocument;
  const cell = (text = "") => {
    const td = doc.createElement("td");
    td.textContent = text;
    return td;
  };
  return queue.items.map((item) => {
    const bar = doc.createElement("div");
    bar.className = "optizzz-work-queue-bar";
    bar.setAttribute("role", "progressbar");
    bar.setAttribute("aria-valuemin", "0");
    bar.setAttribute("aria-valuemax", "100");
    const percent = doc.createTextNode("");
    const progress = cell();
    progress.append(bar, percent);
    const row: Row = { state: cell(), bar, percent, remaining: cell(), end: cell() };
    row.remaining.className = "optizzz-work-queue-remaining";
    const cancel = cell();
    if (item.cancelHref) {
      const link = doc.createElement("a");
      link.setAttribute("href", item.cancelHref);
      link.textContent = "Annuler";
      cancel.append(link);
    }
    const tr = doc.createElement("tr");
    tr.append(
      cell(`${item.name} ${String(item.targetLevel - 1)} → ${String(item.targetLevel)}`),
      row.state,
      progress,
      row.remaining,
      row.end,
      cancel,
    );
    table.tBodies[0]?.append(tr);
    return row;
  });
}

function render(table: HTMLTableElement, queue: WorkQueue, rows: Row[], now: Date) {
  const footer = table.querySelector("tfoot td");
  if (!footer) return;
  queue.items.forEach((item, index) => {
    const row = rows[index];
    if (!row) return;
    const previousEnd = queue.items[index - 1]?.endsAt ?? null;
    const sameLater = queue.items.slice(index + 1).filter((other) => other.name === item.name).length;
    const progress = progressOf(item, previousEnd, now, sameLater);
    // The page is not reloaded by the game: the queue moves on by itself.
    const state = item.endsAt <= now ? "terminé" : !previousEnd || previousEnd <= now ? "en cours" : "en attente";
    const percent = progress ? Math.round(progress.progress * 100) : null;
    setText(row.state, state);
    setText(row.percent, percent === null ? "" : `${String(percent)} %`);
    // The bar is drawn to the thousandth, so that it moves every second even on a long build.
    row.bar.style.setProperty("--progress", progress ? `${(progress.progress * 100).toFixed(2)}%` : "0%");
    if (percent === null) row.bar.removeAttribute("aria-valuenow");
    else row.bar.setAttribute("aria-valuenow", String(percent));
    setText(row.remaining, formatCountdown(item.endsAt.getTime() - now.getTime()));
    setText(row.end, formatEndTime(item.endsAt, now));
  });
  const first = queue.items[0];
  const header = table.querySelector("thead");
  if (header) header.hidden = !first;
  if (!first) setText(footer, EMPTY[queue.kind]);
  else if (queue.full && first.endsAt <= now) {
    setText(footer, "Une place s'est libérée : actualisation de la page…");
  } else if (queue.full) setText(footer, `File pleine : prochaine place libre ${formatEndTime(first.endsAt, now)}`);
  else setText(footer, "");
}

/** Writes only what changed: a redraw every second leaves the page alone otherwise. */
function setText(node: Node, text: string) {
  if (node.textContent !== text) node.textContent = text;
}

/** Hides each work line and what follows it (end time, line breaks); returns the first line, where the table goes. */
function hideGameLines(doc: Document): Element | null {
  let first: Element | null = null;
  for (const line of doc.querySelectorAll("strong")) {
    if (!line.querySelector('span[id^="batiment_"], span[id^="recherche_"]')) continue;
    first ??= line;
    line.hidden = true;
    let next = line.nextElementSibling;
    while (next instanceof HTMLElement && (next.tagName === "BR" || next.tagName === "SMALL")) {
      next.hidden = true;
      next = next.nextElementSibling;
    }
  }
  return first ?? doc.querySelector("#centre .Bas");
}
