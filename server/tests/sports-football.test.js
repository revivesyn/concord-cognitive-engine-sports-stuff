// Football: the week's board, the ball on the field, drives and box scores.
// Real ESPN replies, trimmed: an NFL week, and a college bowl recorded while it was being played.

import { describe, it, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import registerSportsActions from "../domains/sports.js";
import { clearExternalFetchCache } from "../lib/external-fetch.js";
import { clearEspnCache } from "../lib/sports/espn-client.js";
import { ballSpot } from "../lib/sports/football.js";
import { __setPublicFetchTestTransport } from "../lib/public-fetch.js";

__setPublicFetchTestTransport((url, init) => globalThis.fetch(url, init));
const fx = (name) => JSON.parse(readFileSync(new URL(`./fixtures/sports-espn/${name}.json`, import.meta.url), "utf8"));
const ACTIONS = new Map();
const call = (name, params) => ACTIONS.get(name)({ actor: { userId: "anon" } }, { id: null, data: {}, meta: {} }, params);
let urls = [];
const espn = (body) => { urls = []; globalThis.fetch = async (url) => { urls.push(String(url)); return { ok: true, status: 200, json: async () => body }; }; };

before(() => registerSportsActions((_d, name, fn) => ACTIONS.set(name, fn)));
beforeEach(() => { clearExternalFetchCache(); clearEspnCache(); });

const boardOf = async (raw, params = {}) => { espn(raw); const r = await call("sport-board", { league: "nfl", ...params }); assert.equal(r.ok, true, r.error); return r.result; };
const LIVE = "401874412";
const liveBoard = (raw = fx("ncaaf-board-live")) => boardOf(raw, { league: "ncaaf" });
const game = (b, id) => b.events.find((e) => e.id === id);

describe("the football board", () => {
  it("lists the season's weeks, which one this is, and who's off", async () => {
    const b = await boardOf(fx("nfl-board-week"));
    assert.equal(b.weekKey, "2026-2-14");
    // Four preseason weeks, eighteen, and four rounds of playoffs. ESPN's "Off Season" has none.
    assert.equal(b.weeks.length, 26);
    assert.deepEqual([b.weeks[0].key, b.weeks[4].key, b.weeks[21].key], ["2026-1-1", "2026-2-1", "2026-2-18"]);
    assert.deepEqual(b.weeks.at(-1), { key: "2026-3-4", label: "Super Bowl", part: "Postseason", dates: "Feb 3-15" });
    assert.deepEqual(b.byes, ["Cowboys", "Cardinals"]);
  });

  it("asks ESPN for the week it's given, and ignores anything that isn't one", async () => {
    await boardOf(fx("nfl-board-week"), { week: "2026-3-1" });
    assert.match(urls[0], /scoreboard\?dates=2026&seasontype=3&week=1$/);
    clearEspnCache(); clearExternalFetchCache();
    await boardOf(fx("nfl-board-week"), { week: "2026-3-1&x=/../" });
    assert.match(urls[0], /scoreboard$/);
  });

  it("college's playoff, which ESPN numbers 999, can be picked like any week", async () => {
    const raw = fx("nfl-board-week");
    raw.leagues[0].calendar.find((c) => c.label === "Postseason").entries = [{ label: "Bowls", value: "1", detail: "Dec 19-Jan 25" }, { label: "CFP", value: "999", detail: "Dec 19-Jan 25" }];
    assert.deepEqual((await boardOf(raw, { league: "ncaaf" })).weeks.slice(-2).map((w) => w.key), ["2026-3-1", "2026-3-999"]);
    clearEspnCache(); clearExternalFetchCache();
    await boardOf(raw, { league: "ncaaf", week: "2026-3-999" });
    assert.match(urls[0], /&seasontype=3&week=999$/);
    for (const week of ["2026-3-998", "2026-3-9999"]) {
      clearEspnCache(); clearExternalFetchCache();
      await boardOf(raw, { league: "ncaaf", week });
      assert.doesNotMatch(urls[0], /week=/, week);
    }
  });

  it("each week is kept apart, so one never shows another's games", async () => {
    await boardOf(fx("nfl-board-week"), { week: "2026-2-15" });
    assert.equal((await boardOf({ events: [] }, { week: "2026-2-16" })).events.length, 0);
  });

  it("a reply without a calendar still gives the games", async () => {
    const raw = fx("nfl-board-week"); delete raw.leagues; delete raw.season; delete raw.week;
    const b = await boardOf(raw);
    assert.deepEqual([b.weeks, b.weekKey, b.byes, b.events.length], [[], null, [], 2]);
  });

  it("a live game has the ball, the down, timeouts and the last play", async () => {
    const g = game(await liveBoard(), LIVE);
    assert.deepEqual([g.detail.away, g.detail.home], [[7, 0, null, null], [3, 0, null, null]]);
    assert.deepEqual(g.detail.situation, {
      possession: "away", down: "3rd & Goal", toGo: 1, spotText: "JXST 1", spot: { side: "home", yard: 1 }, redZone: true,
      timeouts: { away: 3, home: 3 }, lastPlay: "(12:10) No Huddle-Shotgun #24 S.Blanco rush middle for 1 yard gain to the Jax St01 (#29 J.Allison; #8 J.Brooks)",
    });
    assert.deepEqual(g.detail.leaders.map((l) => [l.kind, l.side, l.name]), [["passing", "away", "L. Winfield"], ["rushing", "away", "S. Blanco"], ["receiving", "away", "L. Strother"]]);
  });

  it("halftime and a finished game have no ball on the field, and overtime gets a column", async () => {
    const raw = fx("ncaaf-board-live");
    Object.assign(raw.events[0].status.type, { name: "STATUS_HALFTIME", shortDetail: "Halftime" });
    assert.equal(game(await liveBoard(raw), LIVE).detail.situation, null);
    clearEspnCache(); clearExternalFetchCache();
    const f = game(await boardOf(fx("nfl-board-week")), "401873113");
    assert.equal(f.detail.situation, null);
    assert.deepEqual(f.detail.periods, ["1", "2", "3", "4", "OT"]);
    assert.deepEqual([f.detail.away.at(-1), f.detail.home.at(-1), f.home.winner], [0, 3, true]);
  });

  it("a kickoff has no down, rather than a made-up one", async () => {
    const raw = fx("ncaaf-board-live");
    raw.events[0].competitions[0].situation = { down: 0, distance: 10, possession: "55", lastPlay: { text: "Kickoff" } };
    const s = game(await liveBoard(raw), LIVE).detail.situation;
    assert.deepEqual([s.possession, s.down, s.toGo, s.spot, s.timeouts], ["home", null, null, null, null]);
  });

  it("a passer on minus yards has his yards, which ESPN leaves out of the line", async () => {
    const raw = fx("ncaaf-board-live");
    Object.assign(raw.events[0].competitions[0].leaders[0].leaders[0], { displayValue: "1/2, YDS", value: -6 });
    assert.equal(game(await liveBoard(raw), LIVE).detail.leaders[0].line, "1/2, -6 YDS");
  });

  it("NFL timeouts show all through regulation: ESPN starts both teams on three again after halftime", async () => {
    const at = async (period) => {
      clearEspnCache(); clearExternalFetchCache();
      const raw = fx("nfl-board-live");
      raw.events[0].status.period = period;
      return game(await boardOf(raw), "401873140").detail.situation.timeouts;
    };
    for (const period of [1, 2, 3, 4]) assert.deepEqual(await at(period), { away: 2, home: 3 }, `period ${period}`);
    // Overtime hasn't been watched yet, so it isn't claimed.
    assert.equal(await at(5), null);
  });

  it("college timeouts are left out after halftime, when ESPN stops counting them correctly", async () => {
    for (const [period, want] of [[1, { away: 3, home: 3 }], [2, { away: 3, home: 3 }], [3, null], [4, null], [5, null]]) {
      clearEspnCache(); clearExternalFetchCache();
      const raw = fx("ncaaf-board-live");
      raw.events[0].status.period = period;
      const s = game(await liveBoard(raw), LIVE).detail.situation;
      assert.deepEqual([s.timeouts, s.down], [want, "3rd & Goal"], `period ${period}`);
    }
  });

  it("betting lines never leave the server", async () => {
    const raw = fx("ncaaf-board-live");
    const { details, overUnder } = raw.events[1].competitions[0].odds[0];
    const sent = JSON.stringify(await liveBoard(raw));
    assert.ok(details && overUnder);
    for (const line of [details, `${overUnder}`, "odds", "overUnder"]) assert.ok(!sent.includes(line), line);
  });
});

describe("where the ball is", () => {
  const event = { away: { abbrev: "BUF" }, home: { abbrev: "KC" } };
  it("reads a side's yard line and midfield, and refuses what it can't place", () => {
    assert.deepEqual(ballSpot("BUF 32", event), { side: "away", yard: 32 });
    assert.deepEqual(ballSpot("50", event), { side: null, yard: 50 });
    for (const t of ["NYJ 20", "32", "KC 72", "", null]) assert.equal(ballSpot(t, event), null, String(t));
  });
  it("reads the shorter letters ESPN's plays use for a few college teams, when they can only mean one side", () => {
    const of = (away, home) => ({ away: { abbrev: away }, home: { abbrev: home } });
    assert.deepEqual(ballSpot("BUF 32", of("CMU", "BUFF")), { side: "home", yard: 32 });
    assert.deepEqual(ballSpot("AF 8", of("UTEP", "AFA")), { side: "home", yard: 8 });
    // Could be either, so it's neither.
    assert.equal(ballSpot("MI 20", of("MIA", "MICH")), null);
    assert.equal(ballSpot("M 20", of("MIA", "OSU")), null);
  });
});

describe("the football game page", () => {
  const page = async (raw = fx("ncaaf-summary-live")) => { espn(raw); const r = await call("sport-event", { league: "ncaaf", eventId: LIVE }); assert.equal(r.ok, true, r.error); return r.result; };

  it("has drives by team, scoring plays, team stats and a table per kind of player line", async () => {
    const p = await page();
    assert.deepEqual(p.drives.map((d) => [d.side, d.result, d.scored]), [["home", "Punt", false], ["away", "Touchdown", true], ["away", null, false]]);
    assert.equal(p.drives[1].plays.at(-1).down, "1st & Goal at JXST 5");
    // A kickoff has no down of its own.
    assert.equal(p.drives[0].plays[0].down, null);
    assert.deepEqual(p.scoring.map((s) => [s.side, s.kind, s.away, s.home]), [["away", "Touchdown", 7, 0], ["home", "Field Goal", 7, 3]]);
    assert.deepEqual(p.teamStats[0], { label: "First downs", away: "8", home: "3" });
    // Nobody fumbled and only one side has an interception, so there are no empty tables for them.
    assert.deepEqual(p.box.away.map((t) => t.name), ["Passing", "Rushing", "Receiving", "Defense", "Kicking", "Punt returns"]);
    assert.deepEqual(p.box.home.map((t) => t.name), ["Passing", "Rushing", "Receiving", "Defense", "Interceptions", "Kicking", "Punting"]);
    assert.equal(p.box.home[0].table.players[0].name, "Jack Moran");
    assert.equal(p.attendance, null);
  });

  it("calls a college by the same name as the scores do, not by its mascot", async () => {
    const g = game(await liveBoard(), LIVE), e = (await page()).event;
    assert.deepEqual([e.away.short, e.home.short], ["Louisiana", "Jax State"]);
    assert.deepEqual([e.away.short, e.home.short], [g.away.short, g.home.short]);
  });

  it("betting lines never leave the server", async () => {
    const raw = { ...fx("ncaaf-summary-live"), pickcenter: [{ details: "UL -97.5" }], odds: [{ spread: -97.5 }] };
    assert.doesNotMatch(JSON.stringify(await page(raw)), /97\.5|odds|pickcenter/i);
  });

  it("works out the situation from the last play when ESPN leaves it off this page", async () => {
    const s = (await page()).event.detail.situation;
    assert.deepEqual([s.possession, s.down, s.spot, s.timeouts], ["away", "3rd & Goal", { side: "home", yard: 1 }, null]);
  });

  it("the drive in progress isn't listed twice once ESPN also files it as finished", async () => {
    const raw = fx("ncaaf-summary-live");
    raw.drives.previous.push(raw.drives.current);
    assert.equal((await page(raw)).drives.length, 3);
  });

  it("a game that hasn't started opens with nothing invented", async () => {
    const raw = fx("ncaaf-summary-live");
    Object.assign(raw.header.competitions[0].status, { period: 0, type: { name: "STATUS_SCHEDULED", state: "pre" } });
    for (const k of ["drives", "scoringPlays", "boxscore"]) delete raw[k];
    const p = await page(raw);
    assert.deepEqual([p.drives, p.scoring, p.teamStats, p.box, p.event.detail.situation], [[], [], [], { away: null, home: null }, null]);
  });
});
