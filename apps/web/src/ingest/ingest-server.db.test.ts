// Against a real database (TEST_DATABASE_URL, migrations applied): the local Docker one, or CI's. Skipped without it.
import { PrismaPg } from "@prisma/adapter-pg";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { PrismaClient } from "~/generated/prisma/client";
import { ingestServer } from "./ingest";

const url = process.env.TEST_DATABASE_URL;

const server = { id: `t${randomUUID().slice(0, 6)}`, name: "Test", origin: "https://exports.test" };

const player = (id: number, alliance: string | null, field = 100 * id) => ({
  id,
  pseudo: `Player${String(id)}`,
  alliance,
  masterPlayerId: null,
  x: id,
  y: id,
  field,
  grade: null,
  buildingScore: 1,
  technologyScore: 1,
  trophyScore: 1,
  onHoliday: false,
  isBanned: false,
});
const alliance = (tag: string, playersCount: number) => ({
  tag,
  name: tag,
  playersCount,
  totalField: 1,
  totalBuildingScore: 1,
  totalTechnologyScore: 1,
  totalTrophyScore: 1,
  diplomacy: { pacts: [], wars: [] },
});

/** What the game publishes: the versions (latest first) and each version's players and alliances. */
let published: Record<string, { players: unknown[]; alliances: unknown[] }> = {};
/** Every address the pass asked for, and those the fake server does not know. */
const requested: string[] = [];
const unknown: string[] = [];

/** The fake game: a thrown error would be retried for 30 seconds, so unknown addresses are also checked per test. */
function fakeFetch(input: string | URL | Request): Promise<Response> {
  const address = input instanceof Request ? input.url : String(input);
  requested.push(address);
  const versions = Object.keys(published).sort().reverse();
  if (address === `${server.origin}/api/exports/`)
    return Promise.resolve(Response.json({ players: versions, alliances: versions }));
  const match = /^https:\/\/exports\.test\/api\/exports\/(players|alliances)\/\?version=(\d+)$/.exec(address);
  const kind = match?.[1] as "players" | "alliances" | undefined;
  const version = match?.[2];
  const reading = version === undefined ? undefined : published[version];
  if (!kind || !reading) {
    unknown.push(address);
    throw new Error(`Unexpected address: ${address}`);
  }
  return Promise.resolve(Response.json(reading[kind]));
}

// The tests build on each other: each pass starts from what the previous one stored.
describe.skipIf(!url)("the cron's pass over a server on Postgres", () => {
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: url ?? "" }) });
  const where = { where: { server: server.id } };
  const counts = async () => ({
    players: await db.player.count(where),
    alliances: await db.alliance.count(where),
    journal: await db.journalEntry.count(where),
    playerDays: await db.playerDay.count(where),
    allianceDays: await db.allianceDay.count(where),
  });
  const readVersions = async () =>
    (await db.exportRead.findMany({ ...where, orderBy: { kind: "asc" } })).map((read) => [read.kind, read.version]);
  const mapVersion = async () => (await db.mapFile.findUnique({ where: { server: server.id } }))?.version;

  beforeAll(() => {
    vi.stubGlobal("fetch", fakeFetch);
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await db.player.deleteMany(where);
    await db.alliance.deleteMany(where);
    await db.playerDay.deleteMany(where);
    await db.allianceDay.deleteMany(where);
    await db.journalEntry.deleteMany(where);
    await db.exportRead.deleteMany(where);
    await db.mapFile.deleteMany(where);
    await db.playerHour.deleteMany(where);
    await db.probableFlood.deleteMany(where);
    await db.$disconnect();
  });

  it("stores the first export: players, alliances, the map and the night, without a Journal", async () => {
    published = {
      "202611010005": {
        players: [player(1, "AAA"), player(2, "AAA"), player(3, null)],
        alliances: [alliance("AAA", 2)],
      },
    };
    const report = await ingestServer(db, server, new Date("2026-11-01T02:00:00Z"));
    expect(report).toEqual({ updated: true, changes: 0, days: 1 });
    expect(await counts()).toEqual({ players: 3, alliances: 1, journal: 0, playerDays: 3, allianceDays: 1 });
    expect(await readVersions()).toEqual([
      ["alliances", "202611010005"],
      ["players", "202611010005"],
    ]);
    expect(await mapVersion()).toBe("202611010005");
    expect(unknown).toEqual([]);
  });

  it("does nothing when no newer export is published", async () => {
    const before = await counts();
    const report = await ingestServer(db, server, new Date("2026-11-01T02:00:00Z"));
    expect(report).toEqual({ updated: false, changes: 0, days: 0 });
    expect(await counts()).toEqual(before);
    expect(unknown).toEqual([]);
  });

  it("writes what changed since the last pass, and says it in the Journal", async () => {
    published["202611010105"] = {
      players: [player(1, "AAA"), player(2, null), player(4, null)],
      alliances: [alliance("AAA", 1)],
    };
    const report = await ingestServer(db, server, new Date("2026-11-01T03:00:00Z"));
    expect(report.updated).toBe(true);
    expect(report.days).toBe(0);
    expect(report.changes).toBeGreaterThan(0);
    expect(await db.journalEntry.count(where)).toBe(report.changes);
    const players = await db.player.findMany({ ...where, orderBy: { id: "asc" } });
    expect(players.map((row) => row.id)).toEqual([1, 2, 4]);
    expect(players.find((row) => row.id === 2)?.alliance).toBeNull();
    expect(await mapVersion()).toBe("202611010105");
    expect(await readVersions()).toEqual([
      ["alliances", "202611010105"],
      ["players", "202611010105"],
    ]);
    expect(await db.playerDay.count(where)).toBe(3);
    expect(unknown).toEqual([]);
  });

  it("takes the previous reading from the database when the game no longer publishes it", async () => {
    const journalBefore = await db.journalEntry.count(where);
    published = {
      "202611010205": {
        players: [player(1, "BBB"), player(2, null), player(4, null)],
        alliances: [alliance("AAA", 0), alliance("BBB", 1)],
      },
    };
    requested.length = 0;
    const report = await ingestServer(db, server, new Date("2026-11-01T04:00:00Z"));
    expect(report.updated).toBe(true);
    expect(await db.journalEntry.count(where)).toBeGreaterThan(journalBefore);
    expect((await db.player.findUnique({ where: { server_id: { server: server.id, id: 1 } } }))?.alliance).toBe("BBB");
    expect(await db.alliance.count(where)).toBe(2);
    expect(requested.filter((address) => address.includes("version=202611010105"))).toEqual([]);
    expect(unknown).toEqual([]);
  });

  it("stores a new night once", async () => {
    const latest = published["202611010205"];
    if (!latest) throw new Error("The previous test's export is missing");
    published["202611020005"] = latest;
    const report = await ingestServer(db, server, new Date("2026-11-02T02:00:00Z"));
    expect(report.days).toBe(1);
    const days = await db.playerDay.groupBy({ by: ["day"], where: { server: server.id } });
    expect(await db.playerDay.count(where)).toBe(6);
    expect(days).toHaveLength(2);
    expect(unknown).toEqual([]);
  });

  it("keeps the hour's moves of the field and its probable floods, 30 days long", async () => {
    // Left from 40 days before: purged by the pass.
    const old = new Date("2026-09-23T10:00:00Z");
    await db.playerHour.create({
      data: { server: server.id, playerId: 4, at: old, since: old, field: 1, delta: 1 },
    });
    await db.probableFlood.create({
      data: { server: server.id, since: old, at: old, victimId: 4, amount: 1, sureness: "unknown" },
    });
    // Player 1 loses 10 of 100 (10 %); player 2, in range (100 is 50 % of 200), wins them.
    published["202611020105"] = {
      players: [player(1, "BBB", 90), player(2, null, 210), player(4, null)],
      alliances: [alliance("AAA", 0), alliance("BBB", 1)],
    };
    await ingestServer(db, server, new Date("2026-11-02T03:00:00Z"));
    const hours = await db.playerHour.findMany({ ...where, orderBy: { playerId: "asc" } });
    expect(
      hours.map((row) => [row.playerId, row.field, row.delta, row.since.toISOString(), row.at.toISOString()]),
    ).toEqual([
      [1, 90, -10, "2026-11-02T00:05:00.000Z", "2026-11-02T01:05:00.000Z"],
      [2, 210, 10, "2026-11-02T00:05:00.000Z", "2026-11-02T01:05:00.000Z"],
    ]);
    const floods = await db.probableFlood.findMany(where);
    expect(floods).toMatchObject([
      { victimId: 1, victimAlliance: "BBB", amount: 10, attackers: [2], alliance: null, sureness: "sure" },
    ]);
    expect(unknown).toEqual([]);
  });

  it("reads each export published since the last pass, one hour at a time", async () => {
    const alliances = [alliance("AAA", 0), alliance("BBB", 1)];
    // Player 1 (90) wins 41 from player 2 (210), then loses 26 back to them: merged, only a gain of 15 is left.
    published["202611020210"] = {
      players: [player(1, "BBB", 131), player(2, null, 169), player(4, null)],
      alliances,
    };
    published["202611020305"] = {
      players: [player(1, "BBB", 105), player(2, null, 195), player(4, null)],
      alliances,
    };
    // A pass that failed after storing the missed hour: written again, not twice.
    await db.probableFlood.create({
      data: {
        server: server.id,
        since: new Date("2026-11-02T01:05:00Z"),
        at: new Date("2026-11-02T02:10:00Z"),
        victimId: 2,
        amount: 41,
        sureness: "unknown",
      },
    });
    await ingestServer(db, server, new Date("2026-11-02T04:00:00Z"));
    const recent = { server: server.id, at: { gt: new Date("2026-11-02T01:05:00Z") } };
    const moves = await db.playerHour.findMany({ where: recent, orderBy: [{ at: "asc" }, { playerId: "asc" }] });
    expect(moves.map((row) => [row.since.toISOString(), row.at.toISOString(), row.playerId, row.delta])).toEqual([
      ["2026-11-02T01:05:00.000Z", "2026-11-02T02:10:00.000Z", 1, 41],
      ["2026-11-02T01:05:00.000Z", "2026-11-02T02:10:00.000Z", 2, -41],
      ["2026-11-02T02:10:00.000Z", "2026-11-02T03:05:00.000Z", 1, -26],
      ["2026-11-02T02:10:00.000Z", "2026-11-02T03:05:00.000Z", 2, 26],
    ]);
    expect(await db.probableFlood.findMany({ where: recent, orderBy: { at: "asc" } })).toMatchObject([
      { victimId: 2, amount: 41, attackers: [1], alliance: "BBB", sureness: "sure" },
      { victimId: 1, amount: 26, attackers: [2], victimAlliance: "BBB", sureness: "sure" },
    ]);
    expect((await readVersions()).map(([, version]) => version)).toEqual(["202611020305", "202611020305"]);
    expect(unknown).toEqual([]);
  });

  it("reads the last 6 missed exports at most", async () => {
    const state = published["202611020305"];
    if (!state) throw new Error("The previous test's export is missing");
    for (let hour = 4; hour <= 12; hour++) published[`20261102${String(hour).padStart(2, "0")}05`] = state;
    requested.length = 0;
    await ingestServer(db, server, new Date("2026-11-02T12:10:00Z"));
    const read = requested.flatMap((address) => /players\/\?version=(\d+)$/.exec(address)?.[1] ?? []);
    // The last export read, the 6 before the latest, the latest: 04:05 and 05:05 are left to the backfill.
    expect(read.sort()).toEqual(["03", "06", "07", "08", "09", "10", "11", "12"].map((hour) => `20261102${hour}05`));
    expect(unknown).toEqual([]);
  });
});
