// Entries Optizzz adds to the game's menus (present on every page): the alliance menu, in a fixed order after
// « Membres », the Fourmilière menu and the Communauté menu.
import { svgElement } from "./html";

/** Display order of the Optizzz entries; each one goes after those before it that are present. */
const ENTRY_ORDER = [
  "optizzz-alliance-map",
  "optizzz-tdc-chain",
  "optizzz-history",
  "optizzz-alliance-stats",
  "optizzz-alliance-sharing",
  "optizzz-recruitment",
] as const;

/** Display order of the Optizzz entries of the Fourmilière menu, after « Ma Fourmilière ». */
const COLONY_ENTRY_ORDER = ["optizzz-my-state", "optizzz-site"] as const;

interface MenuEntry {
  className: string;
  href: string;
  label: string;
  /** SVG markup, drawn in the link colour like the game's sprite icons (24×26 box). */
  icon: string;
  /** Opens in a new tab (another site). */
  newTab?: boolean;
  /** Runs instead of following `href`. */
  onClick?: () => void;
}

export interface AllianceMenuEntry extends MenuEntry {
  className: (typeof ENTRY_ORDER)[number];
}

/** Adds the entry once, after « Membres » and the Optizzz entries that come before it. */
export function addAllianceMenuEntry(doc: Document, entry: AllianceMenuEntry): void {
  const before = ENTRY_ORDER.slice(0, ENTRY_ORDER.indexOf(entry.className)).reverse();
  addMenuEntry(doc, "#menuAlliance", [...before.map((name) => `.${name}`), "a.boutonMembres"], entry);
}

export interface ColonyMenuEntry extends MenuEntry {
  className: (typeof COLONY_ENTRY_ORDER)[number];
}

/** Adds the entry once to the Fourmilière menu, after « Ma Fourmilière » and the Optizzz entries before it. */
export function addColonyMenuEntry(doc: Document, entry: ColonyMenuEntry): void {
  const before = COLONY_ENTRY_ORDER.slice(0, COLONY_ENTRY_ORDER.indexOf(entry.className)).reverse();
  addMenuEntry(doc, "#menuFourmiliere", [...before.map((name) => `.${name}`), "a.boutonMaFourmiliere"], entry);
}

/** Adds the entry once to the Communauté menu, after « Classement Alliances ». */
export function addCommunityMenuEntry(doc: Document, entry: MenuEntry): void {
  addMenuEntry(doc, "#menuCommunaute", ["a.boutonClassementAlliance", "a.boutonClassementJoueurs"], entry);
}

/** Adds the entry once, with the game's structure: <li><a><span>icon</span>Label</a></li>, after the first found. */
function addMenuEntry(doc: Document, menuSelector: string, afterSelectors: string[], entry: MenuEntry): void {
  const menu = doc.querySelector(menuSelector);
  if (!menu || menu.querySelector(`.${entry.className}`)) return;
  const after = afterSelectors
    .map((selector) => menu.querySelector(selector))
    .find((element) => element !== null)
    ?.closest("li");
  if (!after) return;

  const icon = doc.createElement("span");
  icon.append(svgElement(doc, entry.icon));
  icon.style.background = "none";
  icon.style.display = "flex";
  icon.style.alignItems = "center";
  icon.style.justifyContent = "center";

  const link = doc.createElement("a");
  link.className = entry.className;
  link.href = entry.href;
  if (entry.newTab) {
    link.target = "_blank";
    link.rel = "noreferrer";
  }
  const { onClick } = entry;
  if (onClick)
    link.addEventListener("click", (event) => {
      event.preventDefault();
      onClick();
    });
  link.append(icon, entry.label);

  const item = doc.createElement("li");
  item.append(link);
  after.after(item);
}
