// Multi-sport lens: registry, ESPN client, per-sport modules, following, today.
// Fixtures in tests/fixtures/sports-espn are trimmed from real ESPN responses
// (Dec 2026). The odds/pickcenter blocks in them stand in for the betting data
// ESPN sends, so the "no betting" tests have something to strip.

import { describe, it, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import registerSportsActions from "../domains/sports.js";
import { clearExternalFetchCache } from "../lib/external-fetch.js";
import { clearEspnCache, readSchedule } from "../lib/sports/espn-client.js";
import { listSports, getSport, findLeague, registerSport, unregisterSport } from "../lib/sports/registry.js";
import { __setPublicFetchTestTransport } from "../lib/public-fetch.js";

// The outbound guard looks up DNS before it fetches; this hook hands requests
// to whatever globalThis.fetch a test has installed.
__setPublicFetchTestTransport((url, init) => globalThis.fetch(url, init));

const fx = (name) => JSON.parse(readFileSync(new URL(`./fixtures/sports-espn/${name}.json`, import.meta.url), "utf8"));
const ACTIONS = new Map();
const call = (name, ctx, params = {}) => {
  const fn = ACTIONS.get(name);
  assert.ok(fn, `sports.${name} not registered`);
  return fn(ctx, { id: null, data: {}, meta: {} }, params);
};
const ctxA = { actor: { userId: "user_a" }, userId: "user_a" };
const ctxB = { actor: { userId: "user_b" }, userId: "user_b" };
const anon = { actor: { userId: "anon" } };

let urls = [];
/** routes: [[regex, payload | Error | (url)=>payload]] */
function espn(routes) {
  urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    for (const [re, body] of routes) {
      if (!re.test(String(url))) continue;
      if (body instanceof Error) throw body;
      const payload = typeof body === "function" ? body(String(url)) : body;
      return { ok: true, status: 200, json: async () => payload };
    }
    return { ok: true, status: 200, json: async () => ({ events: [] }) };
  };
}
const down = () => { globalThis.fetch = async () => { throw new Error("socket hang up"); }; };

const SPECS = new Map();
before(() => { registerSportsActions((_d, name, fn, spec) => { ACTIONS.set(name, fn); if (spec) SPECS.set(name, spec); }); });
beforeEach(() => {
  clearExternalFetchCache();
  clearEspnCache();
  globalThis._concordSTATE = { dtus: new Map() };
  globalThis._concordSaveStateDebounced = () => {};
  down();
});

describe("sports registry", () => {
  it("lists every sport in the bar, and finds a league's sport", () => {
    assert.deepEqual(listSports().map((s) => s.id), ["football", "basketball", "baseball", "hockey", "soccer", "tennis", "golf"]);
    assert.equal(findLeague("nba").sport.id, "basketball");
    assert.equal(findLeague("eng.1").sport.id, "soccer");
    assert.equal(findLeague("../../evil"), null);
  });

  it("a new sport works end to end with no shared code changed", async () => {
    registerSport({
      id: "kabaddi", name: "Kabaddi", experience: "simple", follows: "team",
      leagues: [{ id: "pkl", name: "PKL", path: "kabaddi/pkl" }],
      module: { boardDetail: () => ({ raids: 7 }) },
    });
    try {
      espn([[/kabaddi\/pkl\/scoreboard/, fx("nba-board-final")]]);
      const cat = await call("sport-catalog", anon, {});
      assert.ok(cat.result.sports.some((s) => s.id === "kabaddi"));
      const r = await call("sport-board", anon, { league: "pkl" });
      assert.equal(r.ok, true);
      assert.equal(r.result.sport, "kabaddi");
      assert.equal(r.result.events[0].detail.raids, 7);
    } finally { unregisterSport("kabaddi"); }
    assert.equal(getSport("kabaddi"), null);
  });
});

describe("sport-board", () => {
  it("refuses an unknown league without calling ESPN", async () => {
    espn([]);
    for (const league of ["cricket", "eng.1/../../x", "", null, 7]) {
      const r = await call("sport-board", anon, { league });
      assert.equal(r.ok, false);
    }
    assert.equal(urls.length, 0);
  });

  it("basketball: quarters, scores, leaders, and the day ESPN used", async () => {
    espn([[/basketball\/nba\/scoreboard/, fx("nba-board-final")]]);
    const r = await call("sport-board", anon, { league: "nba", date: "20261221" });
    const g = r.result.events.find((e) => e.id === "401910160");
    assert.equal(g.kind, "match");
    assert.equal(g.state, "final");
    assert.equal(g.away.name, "New York Knicks");
    assert.equal(g.away.score, 100);
    assert.equal(g.home.score, 107);
    assert.equal(g.home.winner, true);
    assert.deepEqual(g.detail.periods, ["1", "2", "3", "4"]);
    assert.deepEqual(g.detail.away, [22, 25, 19, 34]);
    assert.deepEqual(g.detail.home, [31, 22, 22, 32]);
    assert.ok(g.detail.leaders.home.name);
    assert.match(urls[0], /dates=20261221/);
    assert.ok(Date.parse(r.result.fetchedAt));
  });

  it("basketball: two overtimes are labelled OT and 2OT", async () => {
    espn([[/scoreboard/, fx("nba-board-2ot")]]);
    const g = (await call("sport-board", anon, { league: "nba" })).result.events[0];
    assert.deepEqual(g.detail.periods, ["1", "2", "3", "4", "OT", "2OT"]);
    assert.equal(g.detail.home.reduce((a, b) => a + b, 0), g.home.score);
  });

  it("basketball: a live college game uses halves and shows the clock", async () => {
    espn([[/scoreboard/, fx("ncaab-board-live")]]);
    const g = (await call("sport-board", anon, { league: "ncaab" })).result.events[0];
    assert.equal(g.state, "live");
    assert.equal(g.statusText, "17:54 - 1st");
    assert.deepEqual(g.detail.periods, ["1H", "2H"]);
    assert.deepEqual(g.detail.home, [2, null]);
    assert.match(urls[0], /groups=50/);
  });

  it("a game that hasn't started has no score, not zero", async () => {
    espn([[/scoreboard/, fx("nba-board-pre")]]);
    const g = (await call("sport-board", anon, { league: "nba" })).result.events[0];
    assert.equal(g.state, "scheduled");
    assert.equal(g.away.score, null);
    assert.equal(g.home.score, null);
  });

  it("baseball: innings, hits, errors, an unplayed bottom inning, and decisions", async () => {
    espn([[/baseball\/mlb\/scoreboard/, fx("mlb-board-final")]]);
    const { events } = (await call("sport-board", anon, { league: "mlb" })).result;
    const g = events.find((e) => e.id === "401816943");
    assert.deepEqual(g.detail.home.innings, [0, 1, 0, 0, 0, 0, 0, 0, 1]);
    assert.deepEqual([g.home.score, g.detail.home.hits, g.detail.home.errors], [2, 6, 0]);
    assert.equal(g.detail.decisions.win, "Bryan Baker");
    const extra = events.find((e) => e.id !== "401816943");
    assert.equal(extra.detail.innings, 11);
    assert.equal(extra.statusText, "Final/11");
  });

  it("baseball: a live game shows half, bases, outs and count", async () => {
    // No live MLB game exists in December, so this one is built by hand from
    // ESPN's documented situation shape.
    const d = fx("mlb-board-final");
    d.events = d.events.slice(0, 1);
    const e = d.events[0];
    const type = { name: "STATUS_IN_PROGRESS", state: "in", completed: false, description: "In Progress", shortDetail: "Top 7th" };
    e.status = { period: 7, displayClock: "0:00", type };
    e.competitions[0].status = e.status;
    e.competitions[0].situation = { balls: 2, strikes: 1, outs: 1, onFirst: false, onSecond: true, onThird: false,
      batter: { athlete: { shortName: "J. Soto" } }, pitcher: { athlete: { shortName: "G. Jax" } } };
    for (const c of e.competitions[0].competitors) c.linescores = c.linescores.slice(0, c.homeAway === "away" ? 7 : 6);
    espn([[/scoreboard/, d]]);
    const g = (await call("sport-board", anon, { league: "mlb" })).result.events[0];
    assert.equal(g.state, "live");
    assert.equal(g.detail.half, "top");
    assert.equal(g.detail.inning, 7);
    assert.deepEqual(g.detail.situation, { first: false, second: true, third: false, outs: 1, balls: 2, strikes: 1, batter: "J. Soto", pitcher: "G. Jax" });
    assert.equal(g.detail.home.innings.length, 9);
    assert.equal(g.detail.home.innings[6], null);
  });

  it("a postponed game has no score and says why", async () => {
    espn([[/scoreboard/, fx("mlb-board-postponed")]]);
    const g = (await call("sport-board", anon, { league: "mlb" })).result.events[0];
    assert.equal(g.state, "postponed");
    assert.equal(g.home.score, null);
    assert.equal(g.away.score, null);
    assert.match(g.note, /Makeup/);
  });

  it("a doubleheader stays two games", async () => {
    espn([[/scoreboard/, fx("mlb-board-doubleheader")]]);
    const { events } = (await call("sport-board", anon, { league: "mlb" })).result;
    assert.equal(events.length, 2);
    assert.notEqual(events[0].id, events[1].id);
  });

  it("ESPN down is a plain failure, never an empty board", async () => {
    const r = await call("sport-board", anon, { league: "nba" });
    assert.equal(r.ok, false);
    assert.equal(r.reason, "source_down");
    assert.doesNotMatch(r.error, /socket|fetch|undefined/);
  });

  it("two viewers inside 30 seconds cost ESPN one request", async () => {
    espn([[/scoreboard/, fx("nba-board-final")]]);
    await call("sport-board", ctxA, { league: "nba" });
    await call("sport-board", ctxB, { league: "nba" });
    assert.equal(urls.length, 1);
  });
});

describe("sport-event", () => {
  it("basketball: line, team comparison, player box and plays", async () => {
    espn([[/summary/, fx("nba-summary-final")]]);
    const r = await call("sport-event", anon, { league: "nba", eventId: "401910160" });
    const g = r.result;
    assert.equal(g.event.home.score, 107);
    assert.deepEqual(g.event.detail.away, [22, 25, 19, 34]);
    assert.equal(g.box.away.columns[0], "MIN");
    const og = g.box.away.players.find((p) => p.name === "OG Anunoby");
    assert.equal(og.starter, true);
    assert.equal(og.stats[1], "15");
    assert.ok(g.teamStats.some((s) => s.label === "Rebounds" && s.home === "47"));
    const last = g.plays.at(-1);
    assert.equal(typeof last.text, "string");
    assert.equal(last.period, "4");
    assert.match(g.recap.headline, /Cavaliers defeat Knicks/);
    assert.doesNotMatch(g.recap.body, /<a|<\//);
  });

  it("baseball: batting and pitching boxes, plays grouped by half inning without every pitch", async () => {
    espn([[/summary/, fx("mlb-summary-final")]]);
    const g = (await call("sport-event", anon, { league: "mlb", eventId: "401816943" })).result;
    assert.deepEqual(g.event.detail.home.innings, [0, 1, 0, 0, 0, 0, 0, 0, 1]);
    assert.equal(g.event.detail.home.hits, 6);
    assert.equal(g.box.away.batting.columns[1], "AB");
    assert.equal(g.box.away.batting.players[0].name, "Henry Bolte");
    assert.ok(g.box.home.pitching.players.length > 0);
    assert.equal(g.halves[0].label, "Top 1st");
    assert.equal(g.halves[0].plays[0].text, "Bolte struck out looking.");
    assert.equal(g.halves.at(-1).label, "Bottom 9th");
    assert.equal(g.halves.at(-1).plays.at(-1).scoring, true);
    assert.ok(!g.halves.some((h) => h.plays.some((p) => /pitches to|^Pitch /.test(p.text))));
  });

  it("no betting data leaves the server for any sport action", async () => {
    espn([
      [/basketball\/nba\/summary/, fx("nba-summary-final")], [/mlb\/summary/, fx("mlb-summary-final")],
      [/basketball\/nba\/scoreboard/, fx("nba-board-final")], [/mlb\/scoreboard/, fx("mlb-board-final")],
    ]);
    const out = JSON.stringify([
      await call("sport-board", anon, { league: "nba" }), await call("sport-board", anon, { league: "mlb" }),
      await call("sport-event", anon, { league: "nba", eventId: "1" }), await call("sport-event", anon, { league: "mlb", eventId: "1" }),
      await call("scoreboard", anon, { sport: "nba" }), await call("espn-game-summary", anon, { sport: "nba", eventId: "1" }),
    ]);
    assert.doesNotMatch(out, /odds|overUnder|spread|pickcenter|TestBook|predictor|228\.5|210\.5/i);
  });

  it("refuses a non-numeric event id and an unknown league", async () => {
    espn([]);
    assert.equal((await call("sport-event", anon, { league: "nba", eventId: "1&x=2" })).ok, false);
    assert.equal((await call("sport-event", anon, { league: "nope", eventId: "1" })).ok, false);
    assert.equal(urls.length, 0);
  });
});

describe("following real teams", () => {
  const teams = () => espn([[/basketball\/nba\/teams$|nba\/teams\?/, fx("nba-teams")]]);

  it("espn-teams searches a league by city, name or abbreviation", async () => {
    teams();
    const r = await call("espn-teams", anon, { league: "nba", q: "knick" });
    assert.deepEqual(r.result.teams.map((t) => t.id), ["18"]);
    assert.equal((await call("espn-teams", anon, { league: "nba" })).result.teams.length, 30);
  });

  it("takes the name from ESPN, and following twice doesn't undo it", async () => {
    teams();
    const p = { league: "nba", teamId: "18", following: true, name: "<b>spoof</b>" };
    const one = await call("team-follow", ctxA, p);
    assert.equal(one.result.following, true);
    assert.equal(one.result.name, "New York Knicks");
    await call("team-follow", ctxA, p);
    const list = call("team-list", ctxA).result.teams;
    assert.equal(list.length, 1);
    assert.equal(list[0].teamId, "18");
    assert.equal(call("team-list", ctxB).result.teams.length, 0);
  });

  it("unfollowing works even when ESPN is down", async () => {
    teams();
    await call("team-follow", ctxA, { league: "nba", teamId: "18", following: true });
    down();
    const r = await call("team-follow", ctxA, { league: "nba", teamId: "18", following: false });
    assert.equal(r.result.following, false);
    assert.equal(call("team-list", ctxA).result.teams.length, 0);
  });

  it("refuses a team that isn't in the league, and anonymous callers", async () => {
    teams();
    assert.equal((await call("team-follow", ctxA, { league: "nba", teamId: "99999", following: true })).ok, false);
    assert.equal((await call("team-follow", anon, { league: "nba", teamId: "18", following: true })).ok, false);
    assert.equal(call("team-list", ctxA).result.teams.length, 0);
  });

  it("matching an old typed-in follow replaces it", async () => {
    teams();
    const old = call("team-follow", ctxA, { name: "Knicks", league: "nba" });
    assert.equal(old.result.following, true);
    const id = call("team-list", ctxA).result.teams[0].id;
    await call("team-follow", ctxA, { league: "nba", teamId: "18", following: true, replaces: id });
    const list = call("team-list", ctxA).result.teams;
    assert.equal(list.length, 1);
    assert.equal(list[0].name, "New York Knicks");
  });
});

describe("today", () => {
  const follow = async (league, teamId) => {
    const r = await call("team-follow", ctxA, { league, teamId, following: true });
    assert.equal(r.ok, true, r.error);
  };
  const NIGHT = Date.parse("2026-12-22T03:30:00Z"); // 10:30 pm in New York on the 21st

  it("a late New York game is still today there, though UTC says tomorrow", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: NIGHT });
    espn([[/basketball\/nba\/teams$/, fx("nba-teams")], [/scoreboard\?dates=20261221/, fx("nba-board-final")]]);
    await follow("nba", "18");
    const r = await call("today", ctxA, { tz: "America/New_York" });
    assert.equal(r.result.date, "2026-12-21");
    assert.deepEqual(r.result.events.map((e) => e.id), ["401910160"]);
  });

  it("only shows followed teams, each game once", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: NIGHT });
    espn([[/basketball\/nba\/teams$/, fx("nba-teams")], [/scoreboard/, fx("nba-board-final")]]);
    await follow("nba", "18");
    await follow("nba", "5");
    const r = await call("today", ctxA, { tz: "America/New_York" });
    assert.deepEqual(r.result.events.map((e) => e.id), ["401910160"]);
  });

  it("with no game today, gives the team's next one", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-20T17:00:00Z") });
    espn([[/basketball\/nba\/teams$/, fx("nba-teams")], [/teams\/18\/schedule/, fx("nba-schedule-ny")]]);
    await follow("nba", "18");
    const r = await call("today", ctxA, { tz: "America/New_York" });
    assert.equal(r.result.events.length, 0);
    assert.equal(r.result.next.length, 1);
    assert.equal(r.result.next[0].teamId, "18");
    assert.ok(r.result.next[0].event.start > "2026-12-20");
  });

  it("one league down is named, and the other still shows", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: NIGHT });
    const mlbTeams = { sports: [{ leagues: [{ teams: [{ team: { id: "30", displayName: "Tampa Bay Rays", abbreviation: "TB", logos: [] } }] }] }] };
    espn([[/basketball\/nba\/teams$/, fx("nba-teams")], [/mlb\/teams$/, mlbTeams], [/mlb\//, new Error("boom")], [/basketball\/nba\/scoreboard/, fx("nba-board-final")]]);
    await follow("nba", "18");
    await follow("mlb", "30");
    const r = await call("today", ctxA, { tz: "America/New_York" });
    assert.equal(r.ok, true);
    assert.equal(r.result.events.length, 1);
    assert.deepEqual(r.result.failed.map((f) => f.league), ["mlb"]);
  });

  it("every league down is a failure, and a bad time zone falls back to UTC", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: NIGHT });
    espn([[/basketball\/nba\/teams$/, fx("nba-teams")]]);
    await follow("nba", "18");
    const ok = await call("today", ctxA, { tz: "Mars/Olympus" });
    assert.equal(ok.result.date, "2026-12-22");
    clearEspnCache(); down();
    assert.equal((await call("today", ctxA, { tz: "UTC" })).ok, false);
  });

  it("old typed-in follows are listed as needing a match, not dropped", async () => {
    call("team-follow", ctxA, { name: "Comets", league: "x" });
    const r = await call("today", ctxA, { tz: "UTC" });
    assert.equal(r.ok, true);
    assert.deepEqual(r.result.unmatched.map((u) => u.name), ["Comets"]);
  });
});

describe("signed-out visitors", () => {
  it("can read public scores and nothing personal, and the frontend's list agrees", () => {
    const open = [...SPECS].filter(([, s]) => s.guestRead).map(([n]) => n).sort();
    assert.deepEqual(open, ["all-scores", "espn-teams", "front-page", "pickem-board", "sport-board", "sport-catalog", "sport-event", "sport-player", "sport-ranking", "sport-season", "sport-team"]);
    const mirror = readFileSync(new URL("../../concord-frontend/lib/guest-constants.ts", import.meta.url), "utf8");
    assert.deepEqual([...mirror.matchAll(/'sports\.([a-z-]+)'/g)].map((m) => m[1]).sort(), open);
  });
});

describe("sport-catalog counts", () => {
  it("counts live games per sport, and unknown (null) when ESPN fails", async () => {
    espn([[/mens-college-basketball\/scoreboard/, fx("ncaab-board-live")], [/hockey/, new Error("boom")]]);
    const r = await call("sport-catalog", anon, { counts: true });
    const by = Object.fromEntries(r.result.sports.map((s) => [s.id, s]));
    assert.equal(by.basketball.live, 1);
    assert.equal(by.hockey.live, null);
    assert.equal(by.soccer.live, 0);
  });
});

describe("all sports at once", () => {
  it("all-scores groups today's games by league and names the ones that failed", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-22T03:30:00Z") });
    espn([[/hockey/, new Error("boom")], [/basketball\/nba\/scoreboard/, fx("nba-board-final")], [/mlb\/scoreboard/, fx("mlb-board-pre")]]);
    const r = await call("all-scores", anon, { tz: "America/New_York" });
    assert.deepEqual(r.result.groups.map((g) => g.league), ["nba"]);
    assert.deepEqual(r.result.failed.map((f) => f.league), ["nhl"]);
    down(); clearEspnCache();
    assert.equal((await call("all-scores", anon, { tz: "UTC" })).ok, false);
  });
  it("espn-teams without a league searches every league and says which it couldn't", async () => {
    espn([[/basketball\/nba\/teams$/, fx("nba-teams")]]);
    const r = await call("espn-teams", anon, { q: "knicks" });
    assert.deepEqual(r.result.teams.map((x) => [x.league, x.id]), [["nba", "18"]]);
    assert.ok(r.result.failed.includes("NHL"));
  });
});

describe("sport-catalog out of season", () => {
  it("doesn't count February's games as today's, and says when the sport is back", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-22T17:00:00Z") });
    espn([[/mlb\/scoreboard/, fx("mlb-board-pre")]]);
    const r = await call("sport-catalog", anon, { counts: true, tz: "America/New_York" });
    const mlb = r.result.sports.find((s) => s.id === "baseball");
    assert.equal(mlb.today, 0);
    assert.match(mlb.nextStart, /^2027-02-19/);
  });
});

describe("sport-catalog in the morning", () => {
  // Until mid-morning ESPN's plain scoreboard is still last night's.
  const lastNight = { ...fx("nba-board-final"), day: { date: "2026-12-22" }, leagues: [{ calendarIsWhitelist: true, calendar: ["2026-12-22T08:00Z", "2026-12-23T08:00Z", "2026-12-25T08:00Z"] }] };
  const tonight = { ...lastNight, day: { date: "2026-12-23" }, events: fx("nba-board-pre").events.map((e) => ({ ...e, date: "2026-12-24T00:30Z", competitions: e.competitions.map((c) => ({ ...c, date: "2026-12-24T00:30Z" })) })) };
  const nothing = { events: [], day: { date: "2026-12-23" }, leagues: [{ calendarIsWhitelist: true, calendar: ["2026-12-22T08:00Z", "2026-12-26T08:00Z"] }] };
  it("counts tonight's games while ESPN is still showing last night's, and finds the next day with games", async (t) => {
    t.mock.timers.enable({ apis: ["Date"], now: Date.parse("2026-12-23T13:00:00Z") });
    espn([[/basketball\/nba\/scoreboard\?dates=20261223/, tonight], [/basketball\/nba\/scoreboard/, lastNight], [/hockey\/nhl\/scoreboard/, nothing]]);
    const r = await call("sport-catalog", anon, { counts: true, tz: "America/New_York" });
    const by = Object.fromEntries(r.result.sports.map((s) => [s.id, s]));
    assert.equal(by.basketball.today, tonight.events.length);
    assert.equal(by.basketball.nextStart, "2026-12-24T00:30:00.000Z");
    assert.equal(by.hockey.today, 0);
    assert.match(by.hockey.nextStart, /^2026-12-26/);
  });
});

describe("the player pictured for a side", () => {
  const pro = (sport, state, over = {}) => ({ sport: { id: sport }, state, c: { team: { id: "7" }, ...over } });
  const star = async ({ sport, state, c }, comp = {}) => (await import("../lib/sports/stars.js")).starOf(c, comp, sport, state);
  const who = (id, team = "7") => ({ id, shortName: `P. ${id}`, team: { id: team }, headshot: `https://a.espncdn.com/i/headshots/x/${id}.png` });
  const board = (name, displayValue, athlete) => ({ name, leaders: [{ displayValue, athlete, team: athlete.team }] });
  it("says season figures before a game and the game's own after it starts", async () => {
    const c = { leaders: [board("points", "25.1", who("1"))] };
    assert.deepEqual(await star(pro("basketball", "scheduled", c)), { id: "1", name: "P. 1", photo: "https://a.espncdn.com/i/headshots/x/1.png", line: "25.1 points a game" });
    assert.equal((await star(pro("basketball", "live", { leaders: [board("points", "1", who("1"))] }))).line, "1 point");
    assert.equal((await star(pro("hockey", "scheduled", { leaders: [board("points", "44", who("2"))] }))).line, "44 points this season");
    // Hockey team schedules send one object here, not a list; it must not take the whole league down.
    assert.equal(await star(pro("hockey", "scheduled", { leaders: board("rating", "2.2", who("2")) })), null);
    assert.equal((await star(pro("football", "scheduled", { leaders: [board("passingLeader", "241/355, 2852 YDS, 19 TD", who("3"))] }))).line, "2,852 passing yards this season");
  });
  it("fills in the yards ESPN leaves blank, and never reads them out of the completions", async () => {
    // Texans at Eagles, 2026-12-25: a passer on minus six was sent as "1/2, YDS" with a value of -6.
    const blank = (value) => ({ leaders: [{ name: "passingYards", leaders: [{ displayValue: "1/2, YDS", value, athlete: who("4") }] }] });
    assert.equal((await star(pro("football", "live"), blank(-6))).line, "-6 passing yards");
    assert.equal(await star(pro("football", "live"), blank(undefined)), null);
  });
  it("never gives a side the other side's player", async () => {
    const comp = { leaders: [board("passingYards", "21/31, 215 YDS", who("4", "9")), board("rushingYards", "25 CAR, 143 YDS", who("5", "7"))] };
    assert.equal((await star(pro("football", "final"), comp)).line, "143 rushing yards");
    assert.equal(await star(pro("baseball", "final", { leaders: [board("MLBRating", "2-4, HR", who("6", "9"))] })), null);
  });
  it("has the starting pitcher before a ballgame, nobody where ESPN names nobody, and only ESPN's own pictures", async () => {
    assert.equal((await star(pro("baseball", "scheduled", { probables: [{ name: "probableStartingPitcher", athlete: who("8") }] }))).line, "Starting pitcher");
    assert.equal(await star(pro("soccer", "scheduled", { leaders: [board("goals", "9", who("1"))] })), null);
    assert.equal(await star(pro("basketball", "scheduled")), null);
    assert.equal((await star(pro("basketball", "scheduled", { leaders: [board("points", "9", { ...who("1"), headshot: "https://elsewhere.example/x.png" })] }))).photo, null);
  });
});

describe("a followed team's next game", () => {
  it("asks for soccer fixtures by name, since the plain schedule holds only results", async () => {
    espn([]);
    await readSchedule(findLeague("eng.1"), "359");
    await readSchedule(findLeague("nhl"), "7");
    assert.match(urls[0], /teams\/359\/schedule\?fixture=true$/);
    assert.match(urls[1], /teams\/7\/schedule$/);
  });
});

describe("honest failures in the existing actions", () => {
  it("espn-schedule: a total outage fails", async () => {
    assert.equal((await call("espn-schedule", ctxA, { sport: "nba", days: 2 })).ok, false);
  });
  it("espn-schedule: a partial outage names the missing days", async () => {
    globalThis.fetch = async (url) => {
      if (/dates=20261102/.test(url)) throw new Error("boom");
      return { ok: true, json: async () => ({ events: [] }) };
    };
    const r = await call("espn-schedule", ctxA, { sport: "nba", days: 2, date: "20261103" });
    assert.equal(r.ok, true);
    assert.deepEqual(r.result.missingDays, ["20261102"]);
  });
  it("espn-standings: a changed response shape fails instead of an empty table", async () => {
    espn([[/standings/, { surprise: true }]]);
    assert.equal((await call("espn-standings", ctxA, { sport: "nba" })).ok, false);
  });
  it("the soccer league code can't rewrite the ESPN address", async () => {
    espn([]);
    for (const a of ["scoreboard", "espn-schedule", "espn-standings", "espn-news"]) {
      assert.equal((await call(a, ctxA, { sport: "soccer", league: "eng.1/../../x?" })).ok, false, a);
    }
    assert.equal(urls.length, 0);
  });
});
