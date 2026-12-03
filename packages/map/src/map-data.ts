// What a server map needs, in columns: the site serves it (`/api/[server]/map`), the site's map and the extension's
// read it — see docs/features/site-carte.md. About 1 MB compressed for S4's 216 000 players, against 44 MB of export.
import { allianceSchema, type Alliance, type Player } from "@optizzz/game/exports";
import { z } from "zod";

const column = <T extends z.ZodType>(item: T) => z.array(item);

export const mapDataSchema = z.object({
  /** Players export version, AAAAMMJJHHmm. */
  version: z.string(),
  players: z.object({
    id: column(z.number().int()),
    pseudo: column(z.string()),
    alliance: column(z.string().nullable()),
    master: column(z.number().int().nullable()),
    x: column(z.number().int()),
    y: column(z.number().int()),
    field: column(z.number()),
    building: column(z.number()),
    technology: column(z.number()),
    /** 1 on holiday. */
    holiday: column(z.union([z.literal(0), z.literal(1)])),
    /** 1 banned. Optional: a map the cron wrote before 2026-12-03 has none, its banned players left out. */
    banned: column(z.union([z.literal(0), z.literal(1)])).optional(),
  }),
  alliances: z.array(allianceSchema),
});

export type MapData = z.infer<typeof mapDataSchema>;

/** The map's columns, every player (the banned too: the map draws them on demand). */
export function encodeMapData(version: string, players: readonly Player[], alliances: readonly Alliance[]): MapData {
  return {
    version,
    players: {
      id: players.map((player) => player.id),
      pseudo: players.map((player) => player.pseudo),
      alliance: players.map((player) => player.alliance),
      master: players.map((player) => player.masterPlayerId),
      x: players.map((player) => player.x),
      y: players.map((player) => player.y),
      field: players.map((player) => player.field),
      building: players.map((player) => player.buildingScore),
      technology: players.map((player) => player.technologyScore),
      holiday: players.map((player) => (player.onHoliday ? 1 : 0)),
      banned: players.map((player) => (player.isBanned ? 1 : 0)),
    },
    alliances: [...alliances],
  };
}

/**
 * Players and alliances back from the columns. What the map does not use is left at its neutral value: no grade,
 * no Combat score.
 */
export function decodeMapData(data: MapData): { version: string; players: Player[]; alliances: Alliance[] } {
  const { players: columns } = data;
  const players = columns.id.map((id, i): Player => ({
    id,
    pseudo: columns.pseudo[i] ?? "",
    alliance: columns.alliance[i] ?? null,
    masterPlayerId: columns.master[i] ?? null,
    x: columns.x[i] ?? 0,
    y: columns.y[i] ?? 0,
    field: columns.field[i] ?? 0,
    grade: null,
    buildingScore: columns.building[i] ?? 0,
    technologyScore: columns.technology[i] ?? 0,
    trophyScore: 0,
    onHoliday: columns.holiday[i] === 1,
    isBanned: columns.banned?.[i] === 1,
  }));
  return { version: data.version, players, alliances: data.alliances };
}
