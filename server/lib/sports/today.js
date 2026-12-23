// server/lib/sports/today.js — what's on today for the teams a viewer follows.
import { findLeague, listSports } from "./registry.js";
import { readBoard, readSchedule } from "./espn-client.js";
import { addTo, localDay, onDay } from "./events.js";
export { localDay };

export function safeZone(tz) {
  try { new Intl.DateTimeFormat("en-CA", { timeZone: tz }); return tz || "UTC"; } catch { return "UTC"; }
}
export const shift = (day, n) => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

const RANK = { live: 0, delayed: 1, final: 2, scheduled: 3, postponed: 4, canceled: 5 };
const byUrgency = (a, b) => RANK[a.state] - RANK[b.state] || a.start.localeCompare(b.start);

/** The all-sports view shows who's leading; the full field is on the tournament's own page. */
const trimmed = (e) => (e.kind === "leaderboard" ? { ...e, detail: { ...e.detail, players: e.detail.players.slice(0, 5), courses: [] } } : e);

/**
 * The boards a viewer's day can be on. ESPN's plain board is a US day, and it
 * stays on last night's games until mid-morning, so the viewer's own day is
 * read as well whenever that isn't the one that came back.
 */
export async function boardsToday(found, date) {
  const boards = [await readBoard(found)];
  if (found.sport.nav === "day" && boards[0].date !== date) boards.push(await readBoard(found, date.replaceAll("-", "")));
  return boards;
}
/** Each event once, with only the part of it that's on that day. */
function eventsOn(boards, date, tz) {
  const seen = new Map();
  for (const e of boards.flatMap((b) => b.events)) { const on = onDay(e, date, tz); if (on) addTo(seen, on); }
  return [...seen.values()];
}

/** What's on in one sport: live now, on the viewer's today, and when it's next played. null means ESPN didn't answer. */
export async function sportNow(sport, tz) {
  const now = Date.now(), date = localDay(now, tz);
  const answered = (await Promise.allSettled(sport.leagues.map((league) => boardsToday({ sport, league }, date)))).filter((b) => b.status === "fulfilled").map((b) => b.value);
  if (!answered.length) return { live: null, today: null, nextStart: null };
  // At a tennis tournament what's counted is its matches.
  const each = (list) => list.flatMap((e) => (e.kind === "tournament" ? e.detail.matches : [e]));
  const on = answered.flatMap((boards) => each(eventsOn(boards, date, tz))), boards = answered.flat();
  // A day with games and no times yet is given at midday in the US, so it's the right day wherever it's read.
  const later = boards.map((b) => b.playDays?.find((d) => d > date)).filter(Boolean).map((d) => `${d}T17:00:00.000Z`);
  const ahead = [...each(boards.flatMap((b) => b.events)).filter((e) => e.state === "scheduled").map((e) => e.start), ...boards.map((b) => b.next), ...later]
    .filter((d) => d && Date.parse(d) > now).sort();
  return { live: on.filter((e) => e.state === "live").length, today: on.length, nextStart: ahead[0] || null };
}

/** Today's games in every league, grouped, for the all-sports view. */
export async function todayEverywhere(tzInput) {
  const tz = safeZone(tzInput);
  const date = localDay(Date.now(), tz);
  const failed = [];
  const groups = await Promise.all(listSports().flatMap((sport) => sport.leagues.map(async (league) => {
    const found = { sport, league };
    try {
      const events = eventsOn(await boardsToday(found, date), date, tz).map(trimmed);
      return { sport: sport.id, league: league.id, leagueName: league.name, events: events.sort(byUrgency) };
    } catch {
      failed.push({ league: league.id, name: league.name, sport: sport.id });
      return null;
    }
  })));
  const answered = groups.filter(Boolean);
  return { date, tz, fetchedAt: new Date().toISOString(), failed, allFailed: answered.length === 0, groups: answered.filter((g) => g.events.length) };
}

export async function todayFor(follows, tzInput) {
  const tz = safeZone(tzInput);
  const now = Date.now();
  const date = localDay(now, tz);
  const byLeague = new Map();
  for (const f of follows) {
    if (!byLeague.has(f.league)) byLeague.set(f.league, new Set());
    byLeague.get(f.league).add(f.teamId);
  }

  const failed = [], events = new Map(), next = [];
  await Promise.all([...byLeague].map(async ([code, ids]) => {
    const found = findLeague(code);
    if (!found) return;
    try {
      // ESPN files games under the US day, so the viewer's today can sit on
      // the board before or after. A game still running from last night counts.
      const boards = await Promise.all([-1, 0, 1].map((n) => readBoard(found, shift(date, n).replaceAll("-", ""))));
      const playing = new Set(), mine = new Map();
      for (const ev of boards.flatMap((b) => b.events)) {
        const on = onDay(ev, date, tz, ids);
        if (!on) continue;
        addTo(mine, on);
        for (const id of [ev.away?.id, ev.home?.id]) if (ids.has(id)) playing.add(id);
      }
      for (const ev of mine.values()) events.set(`${code}:${ev.id}`, ev);
      // Players have no schedule of their own to look ahead in.
      if (found.sport.follows === "player") return;
      await Promise.all([...ids].filter((id) => !playing.has(id)).map(async (teamId) => {
        const { upcoming } = await readSchedule(found, teamId);
        const event = upcoming.find((e) => Date.parse(e.start) > now);
        if (event) next.push({ teamId, league: code, event });
      }));
    } catch {
      failed.push({ league: code, name: found.league.name });
    }
  }));

  return {
    date, tz, fetchedAt: new Date(now).toISOString(), failed,
    allFailed: byLeague.size > 0 && failed.length === byLeague.size && events.size === 0,
    events: [...events.values()].sort(byUrgency),
    next: next.sort((a, b) => a.event.start.localeCompare(b.event.start)),
  };
}
