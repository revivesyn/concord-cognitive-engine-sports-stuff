// server/lib/sports/front.js
//
// The sports lens's front page, beyond today's scores: stories, the teams that
// keep winning, and the best games of the next six days. Everything is ESPN's
// and links back to it. Each part is null when ESPN answered nothing for it, so
// the screen can say what's missing instead of showing it empty.

import { listSports } from "./registry.js";
import { read, readBoard, SITE } from "./espn-client.js";
import { localDay, num, shapeEvent } from "./events.js";
import { BETTING, leaves, STANDINGS } from "./teams.js";
import { safeZone, shift } from "./today.js";

const MIN = 60_000, DAY = 24 * 60 * MIN;
const text = (v) => String(v ?? "").trim() || null;
const everyLeague = () => listSports().flatMap((sport) => sport.leagues.map((league) => ({ sport, league })));

/** One part of the page from every league that answered: { value, failed }. The value is null when none did. */
async function part(leagues, one, make) {
  const said = await Promise.allSettled(leagues.map(one));
  const answered = said.filter((r) => r.status === "fulfilled").map((r) => r.value);
  return { value: answered.length ? make(answered) : null, failed: leagues.filter((_, i) => said[i].status === "rejected" || said[i].value.short).map(({ sport, league }) => ({ league: league.id, name: league.name, sport: sport.id })) };
}

// ── Stories ─────────────────────────────────────────────────────────────────
const STORIES = 7, LEAD_WIDTH = 1000;

/** The biggest version ESPN lists of the story's own photo. Its other pictures are video stills and generated cards. */
function photoOf(article) {
  const own = (article.images || []).filter((i) => /^https:\/\/a\.espncdn\.com\/photo\//.test(i.url || "") && num(i.width) >= 576 && num(i.height));
  const best = own.sort((a, b) => b.width - a.width)[0];
  if (!best) return null;
  const credit = text(best.credit);
  return { url: best.url, width: best.width, height: best.height, alt: text(best.alt) || text(best.caption), credit, drawn: /illustration/i.test(credit || "") };
}

/** A league's own stories, in the order ESPN's editors put them. */
function readStories({ sport, league }) {
  return read(`stories:${league.id}`, `${SITE}/${league.path}/news?limit=25`, 10 * MIN, (raw) => {
    if (!Array.isArray(raw?.articles)) throw new Error("espn news: no articles");
    return {
      stories: raw.articles.flatMap((a) => {
        const url = text(a.links?.web?.href)?.replace(/^http:/, "https:");
        if (!["Story", "HeadlineNews"].includes(a.type) || a.premium || !text(a.headline) || !Date.parse(a.published)) return [];
        if (!/^https:\/\/([a-z0-9-]+\.)*espn\.com\//i.test(url || "") || BETTING.test(`${a.headline} ${a.description || ""} ${url}`)) return [];
        const photo = photoOf(a);
        return photo ? [{ sport: sport.id, league: league.id, leagueName: league.name, headline: text(a.headline), about: text(a.description), url, at: new Date(a.published).toISOString(), photo }] : [];
      }).slice(0, 5),
    };
  });
}

const newest = (a, b) => b.at.localeCompare(a.at);
const stories = () => part(everyLeague(), readStories, (desks) => {
  const since = new Date(Date.now() - 4 * DAY).toISOString(), seen = new Set(), bySport = new Map();
  // Editors' first choices come before their second ones, whatever the sport.
  const ranked = desks.flatMap((d) => d.stories.filter((s) => s.at > since).map((s, place) => ({ s, place })))
    .sort((a, b) => a.place - b.place || newest(a.s, b.s)).map((r) => r.s);
  for (const s of ranked) {
    if (seen.has(s.url)) continue;
    seen.add(s.url);
    bySport.set(s.sport, [...(bySport.get(s.sport) || []), s]);
  }
  // One from each sport, newest first, then a second round.
  const order = [];
  for (let round = 0; order.length < STORIES && [...bySport.values()].some((l) => l[round]); round++) order.push(...[...bySport.values()].flatMap((l) => l[round] || []).sort(newest));
  const wide = order.filter((s) => s.photo.width >= LEAD_WIDTH);
  const lead = wide.find((s) => !s.photo.drawn) || wide[0] || order[0];
  return lead ? [lead, ...order.filter((s) => s !== lead)].slice(0, STORIES) : [];
});

// ── Winning streaks ─────────────────────────────────────────────────────────
const RUNS = 8, PER_LEAGUE = 2, WORTH_SAYING = 3;

/** Teams that have won their last three or more, longest first. Only sports whose table carries a streak have any. */
function readRuns({ sport, league }) {
  return read(`runs:${league.id}`, `${STANDINGS}/${league.path}/standings`, 30 * MIN, (raw) => {
    const entries = [...leaves(raw)].flatMap((g) => g.entries);
    if (!entries.length) throw new Error("espn standings: no tables");
    // Between seasons ESPN keeps showing the old table under the new season's dates.
    if (Date.parse(raw.season?.startDate) > Date.now()) return { runs: [] };
    return {
      runs: entries.flatMap((e) => {
        const stat = (name) => e.stats?.find((s) => s.name === name);
        const wins = num(stat("streak")?.value);
        if (!(wins >= WORTH_SAYING) || !e.team?.id) return [];
        const t = e.team;
        return [{
          sport: sport.id, league: league.id, leagueName: league.name, wins,
          record: text(stat("overall")?.summary),
          team: { id: String(t.id), name: t.displayName, short: t.shortDisplayName || t.displayName, abbrev: text(t.abbreviation), logo: t.logos?.[0]?.href || null },
        }];
      }).sort((a, b) => b.wins - a.wins).slice(0, PER_LEAGUE),
    };
  });
}
const runs = () => part(everyLeague().filter(({ sport }) => sport.streaks), readRuns, (tables) => tables
  .flatMap((t) => t.runs).sort((a, b) => b.wins - a.wins || a.team.name.localeCompare(b.team.name)).slice(0, RUNS));

// ── The week ahead ──────────────────────────────────────────────────────────
const AHEAD = 6, PER_DAY = 3;

/** One day of a league. College leagues answer with their ranked teams' games, which is what this wants. */
const readDay = ({ sport, league }, day) => read(`ahead:${league.id}:${day}`, `${SITE}/${league.path}/scoreboard?dates=${day.replaceAll("-", "")}`, 30 * MIN, (raw) => {
  if (!Array.isArray(raw?.events)) throw new Error("espn scoreboard: no events list");
  return { events: raw.events.map((e) => shapeEvent(e, sport, league)) };
});

/** How much of what a side could win it has: 0 to 1, from its "21-8" (soccer counts three points a win, one a draw). */
function form(side, sport) {
  const [w, b = 0, c = 0] = String(side.record || "").split("-").map(Number);
  if (![w, b, c].every(Number.isInteger) || !(w + b + c)) return 0;
  return sport === "soccer" ? (3 * w + b) / (3 * (w + b + c)) : (w + c / 2) / (w + b + c);
}
/** A game is as good as its weaker side; the stronger one only settles a tie. */
const worth = (e) => { const a = form(e.away, e.sport), h = form(e.home, e.sport); return Math.min(a, h) + Math.max(a, h) / 1000; };

function week(tz) {
  const today = localDay(Date.now(), tz), days = Array.from({ length: AHEAD }, (_, i) => shift(today, i + 1));
  return part(everyLeague().filter(({ sport }) => sport.follows === "team"), async (found) => {
    const board = await readBoard(found);
    // ESPN's day is a US one, so the viewer's days can start a day before and end a day after it.
    const wanted = [today, ...days, shift(days.at(-1), 1)].filter((d) => !board.playDays?.length || board.playDays.includes(d));
    const read = await Promise.allSettled(wanted.map((d) => readDay(found, d)));
    const events = read.flatMap((r) => r.value?.events || []), short = read.some((r) => r.status === "rejected");
    if (short && !events.length) throw new Error("espn scoreboard: no days answered");
    return { events, short };
  }, (leagues) => {
    const all = leagues.flatMap((l) => l.events).filter((e) => e.state === "scheduled" && e.home.id && e.away.id);
    return {
      days: days.map((date) => {
        const best = new Map();
        for (const e of all) {
          if (localDay(Date.parse(e.start), tz) !== date) continue;
          const had = best.get(e.league);
          if (!had || worth(e) > worth(had)) best.set(e.league, e);
        }
        return { date, events: [...best.values()].sort((a, b) => worth(b) - worth(a)).slice(0, PER_DAY).sort((a, b) => a.start.localeCompare(b.start)) };
      }),
    };
  });
}

export async function frontPage(tzInput) {
  const tz = safeZone(tzInput);
  const [s, r, w] = await Promise.all([stories(), runs(), week(tz)]);
  // Which leagues are missing from a list that would otherwise look complete.
  const failed = [["runs", r], ["week", w]].flatMap(([part, p]) => (p.value ? p.failed.map((f) => ({ part, ...f })) : []));
  return { tz, stories: s.value, runs: r.value, week: w.value, failed, allFailed: !s.value && !r.value && !w.value, fetchedAt: new Date().toISOString() };
}
