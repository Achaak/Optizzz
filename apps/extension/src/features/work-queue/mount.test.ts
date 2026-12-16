import { describe, expect, it } from "vitest";
import constructionFullHtml from "@optizzz/game/pages/__fixtures__/construction-full.html?raw";
import constructionIdleHtml from "@optizzz/game/pages/__fixtures__/construction-idle.html?raw";
import laboratoryOneHtml from "@optizzz/game/pages/__fixtures__/laboratory-one.html?raw";
import { mountWorkQueue } from "./mount";

const parse = (html: string) => new DOMParser().parseFromString(html, "text/html");
const now = new Date(2026, 9, 7, 12, 50, 0);

const rowsOf = (table: HTMLElement) =>
  [...table.querySelectorAll("tbody tr")].map((row) =>
    [...row.querySelectorAll("td")].map((cell) => cell.textContent.trim()),
  );

describe("mountWorkQueue", () => {
  it("replaces the game's lines with a table of the queue", () => {
    const doc = parse(constructionFullHtml);
    const { table } = mountWorkQueue(doc, now);

    expect(rowsOf(table)).toEqual([
      ["Champignonnière 8 → 9", "en cours", "0 %", "1 h 26", "aujourd'hui 14 h 15", "Annuler"],
      ["Entrepôt de Nourriture 5 → 6", "en attente", "0 %", "1 h 57", "aujourd'hui 14 h 46", "Annuler"],
    ]);
    expect(table.querySelector("a")?.getAttribute("href")).toBe("construction.php?annuler=1791375374&t=abcd");
  });

  it("hides the game's lines without removing them", () => {
    const doc = parse(constructionFullHtml);
    mountWorkQueue(doc, now);

    const gameLines = [...doc.querySelectorAll("strong")].filter((line) => line.querySelector('span[id^="batiment_"]'));
    expect(gameLines).toHaveLength(2);
    for (const line of gameLines) expect(line.hidden).toBe(true);
    for (const end of doc.querySelectorAll("small")) expect(end.hidden).toBe(true);
  });

  it("tells when the next slot frees up if the queue is full", () => {
    const { table } = mountWorkQueue(parse(constructionFullHtml), now);
    expect(table.querySelector("tfoot")?.textContent.trim()).toBe(
      "File pleine : prochaine place libre aujourd'hui 14 h 15",
    );
  });

  it("shows a running research's progress, with no footer while a slot is free", () => {
    const { table } = mountWorkQueue(parse(laboratoryOneHtml), now);
    expect(rowsOf(table)).toEqual([
      ["Architecture 0 → 1", "en cours", "6 %", "3 min 09 s", "aujourd'hui 12 h 53", "Annuler"],
    ]);
    expect(table.querySelector("tfoot")?.textContent.trim()).toBe("");
  });

  it("counts down to the second and moves the bar in place, keeping the same rows", () => {
    const { table, update } = mountWorkQueue(parse(laboratoryOneHtml), now);
    const row = table.querySelector("tbody tr");
    const bar = table.querySelector<HTMLElement>(".optizzz-work-queue-bar");
    const before = bar?.style.getPropertyValue("--progress");
    update(new Date(now.getTime() + 1_000));
    expect(table.querySelector("tbody tr")).toBe(row);
    expect(rowsOf(table)[0]?.[3]).toBe("3 min 08 s");
    expect(bar?.style.getPropertyValue("--progress")).not.toBe(before);
    expect(bar?.getAttribute("aria-valuenow")).toBe("6");
    update(new Date(now.getTime() + 200_000));
    expect(rowsOf(table)[0]?.slice(1, 4)).toEqual(["terminé", "100 %", "0 s"]);
  });

  it("asks for a reload a moment after an item still running at load has ended", () => {
    // Architecture ends 189 s after `now`.
    const { ended } = mountWorkQueue(parse(laboratoryOneHtml), now);
    expect(ended(new Date(now.getTime() + 189_000))).toBe(false);
    expect(ended(new Date(now.getTime() + 191_000))).toBe(true);
  });

  it("never asks for a reload with nothing in progress", () => {
    const { ended } = mountWorkQueue(parse(constructionIdleHtml), now);
    expect(ended(new Date(now.getTime() + 3_600_000))).toBe(false);
  });

  it("says when nothing is in progress", () => {
    const { table } = mountWorkQueue(parse(constructionIdleHtml), now);
    expect(rowsOf(table)).toEqual([]);
    expect(table.querySelector("tfoot")?.textContent.trim()).toBe("Aucune construction en cours");
    expect(table.querySelector("thead")?.hidden).toBe(true);
  });
});
