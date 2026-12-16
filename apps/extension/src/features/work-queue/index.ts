import type { Feature } from "../feature";
import { safeUrl } from "../safe-reload/safe-url";
import { mountWorkQueue } from "./mount";

/** Every second: the countdown shows the seconds under an hour, and the bar moves with it. */
const REFRESH_MS = 1_000;

// Close to the game's own tables: thin dark borders, bold headers, inherited font and colours.
const STYLE = `
.optizzz-work-queue { margin: var(--optizzz-space-4) 0 var(--optizzz-space-6); }
.optizzz-work-queue tfoot td { border: none; padding-top: var(--optizzz-space-3); font-weight: normal; font-size: var(--optizzz-font-size-small); color: var(--optizzz-text-muted); }
.optizzz-work-queue tfoot td:empty { display: none; }
.optizzz-work-queue td:nth-child(3) { white-space: nowrap; }
.optizzz-work-queue-remaining { white-space: nowrap; font-variant-numeric: tabular-nums; }
.optizzz-work-queue-bar {
  display: inline-block; vertical-align: middle; width: 80px; height: var(--optizzz-space-4); margin-right: var(--optizzz-space-3);
  border: 1px solid var(--optizzz-table-border); border-radius: var(--optizzz-radius-pill);
  background: linear-gradient(to right, var(--optizzz-action) var(--progress, 0%), transparent 0);
}
.optizzz-work-queue td:nth-child(3) { font-variant-numeric: tabular-nums; }
/* Phone: « Fin » says when, the remaining time goes, so that « Annuler » stays on screen. */
@media screen and (max-width: 41em) {
  .optizzz-work-queue th:nth-child(4), .optizzz-work-queue td:nth-child(4) { display: none; }
  .optizzz-work-queue :is(th, td) { padding: var(--optizzz-space-1) var(--optizzz-space-2); }
  .optizzz-work-queue-bar { width: 40px; margin-right: var(--optizzz-space-2); }
}`;

/** Table of the buildings / research in progress, on construction.php and laboratoire.php. */
export const workQueue: Feature = {
  id: "work-queue",
  toggle: "work-queue",
  matches: (url) => /^\/(construction|laboratoire)\.php$/i.test(url.pathname),
  run(ctx) {
    if (document.querySelector(".optizzz-work-queue")) return;
    const style = document.createElement("style");
    style.textContent = STYLE;
    document.head.append(style);

    const { update, ended } = mountWorkQueue(document, new Date());
    let reloading = false;
    ctx.setInterval(() => {
      const now = new Date();
      update(now);
      if (reloading || !ended(now)) return;
      // A plain visit, without the action token: reloading cannot replay a construction or a cancellation.
      reloading = true;
      location.replace(safeUrl(new URL(location.href)));
    }, REFRESH_MS);
  },
};
