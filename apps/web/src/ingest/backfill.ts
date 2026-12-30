// Taking back the hourly moves and probable floods of the last 30 days from the exports the game still publishes
// (docs/features/site-analyse.md, « Reprise »). By hand, once: `pnpm backfill` (deploy/backfill.sh on the VPS).
import { versionDate } from "@optizzz/game/export-versions";
import { exportUrl, versionsSchema, type Player } from "@optizzz/game/exports";
import type { GameServer } from "@optizzz/game/servers";
import type { PrismaClient } from "~/generated/prisma/client";
import { getJson, HOURLY_DAYS, playersOf, writeFloods, writeHour } from "./ingest";

export interface BackfillReport {
  /** Hours written. */
  hours: number;
  /** Hours the cron (or a previous backfill) had already written on their own. */
  skipped: number;
}

/**
 * Each hour of the last 30 days up to the latest export the cron read, oldest first, written as the cron writes it,
 * unless its moves are already stored: it can run again, and beside the cron, which only writes the hours after it. An
 * hour stored merged with the one before (the cron skipped an export) is written again, cut in two. `pauseMs` between
 * two downloads spares the game's servers (S4's export weighs 44 MB).
 */
export async function backfillHourly(
  db: PrismaClient,
  server: GameServer,
  now: Date,
  { pauseMs = 2000, log = () => undefined }: { pauseMs?: number; log?: (line: string) => void } = {},
): Promise<BackfillReport> {
  const read = await db.exportRead.findUnique({ where: { server_kind: { server: server.id, kind: "players" } } });
  if (!read) return { hours: 0, skipped: 0 };
  const from = new Date(now.getTime() - HOURLY_DAYS * 24 * 3_600_000);
  const versions = versionsSchema
    .parse(await getJson(exportUrl(server.origin)))
    .players.filter((version) => versionDate(version) >= from && version <= read.version)
    .sort();
  /** The start of each hour stored, by its end. */
  const written = new Map(
    (
      await db.playerHour.findMany({
        where: { server: server.id, at: { gte: from } },
        distinct: ["at"],
        select: { at: true, since: true },
      })
    ).map((row) => [row.at.getTime(), row.since.getTime()]),
  );
  /** Whether the hour that ends at the version `i` is stored, from the version just before. */
  const stored = (i: number) => {
    const [start, end] = [versions[i - 1], versions[i]];
    return start === undefined || end === undefined
      ? true
      : written.get(versionDate(end).getTime()) === versionDate(start).getTime();
  };
  const report: BackfillReport = { hours: 0, skipped: 0 };
  let before: { version: string; players: Player[] } | null = null;
  for (const [i, version] of versions.entries()) {
    if (i > 0 && stored(i)) report.skipped++;
    // A version that neither ends nor starts an hour to write is not downloaded at all.
    if (stored(i) && stored(i + 1)) {
      before = null;
      continue;
    }
    if (pauseMs > 0 && before !== null) await new Promise((resolve) => setTimeout(resolve, pauseMs));
    const after = { version, players: await playersOf(server.origin, version) };
    if (before && !stored(i)) {
      const start = before;
      await db.$transaction((tx) => writeHour(tx, server.id, start, after), { timeout: 600_000, maxWait: 30_000 });
      report.hours++;
      log(`${server.name}: ${version} (${String(report.hours)} hours)`);
    }
    before = after;
  }
  return report;
}

export interface RecomputeReport {
  /** Hours whose floods were found again. */
  hours: number;
  floods: number;
}

/**
 * Finds the probable floods of the last 30 days again from the moves stored in PlayerHour, without downloading
 * anything: each row holds a field and its move, so the field before. For the hours stored before a change of the
 * rule (the 2 % margin dropped on 2026-11-20). The alliances are today's, the readings' being no longer kept.
 */
export async function recomputeFloods(db: PrismaClient, server: GameServer, now: Date): Promise<RecomputeReport> {
  const from = new Date(now.getTime() - HOURLY_DAYS * 24 * 3_600_000);
  const [moves, players] = await Promise.all([
    db.playerHour.findMany({
      where: { server: server.id, at: { gte: from } },
      select: { playerId: true, since: true, at: true, field: true, delta: true },
      orderBy: { at: "asc" },
    }),
    db.player.findMany({ where: { server: server.id }, select: { id: true, alliance: true } }),
  ]);
  const alliance = new Map(players.map((player) => [player.id, player.alliance]));
  const hours = new Map<number, typeof moves>();
  for (const move of moves) hours.set(move.at.getTime(), [...(hours.get(move.at.getTime()) ?? []), move]);
  const report: RecomputeReport = { hours: 0, floods: 0 };
  for (const hour of hours.values()) {
    const [first] = hour;
    if (!first) continue;
    const before = hour.map((move) => ({
      id: move.playerId,
      field: move.field - move.delta,
      alliance: alliance.get(move.playerId) ?? null,
    }));
    const after = hour.map((move) => ({
      id: move.playerId,
      field: move.field,
      alliance: alliance.get(move.playerId) ?? null,
    }));
    await db.$transaction(async (tx) => {
      await tx.probableFlood.deleteMany({ where: { server: server.id, at: first.at } });
      report.floods += await writeFloods(tx, server.id, first.since, first.at, before, after);
    });
    report.hours++;
  }
  return report;
}
