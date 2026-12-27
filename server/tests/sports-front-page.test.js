// The sports lens's front page: stories, winning streaks and the week ahead.
// Fixtures are trimmed from real ESPN replies of 23 December 2026.

import { describe, it, before, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import registerSportsActions from "../domains/sports.js";
import { clearEspnCache } from "../lib/sports/espn-client.js";
import { __setPublicFetchTestTransport } from "../lib/public-fetch.js";

__setPublicFetchTestTransport((url, init) => globalThis.fetch(url, init));
const fx = (name) => JSON.parse(readFileSync(new URL(`./fixtures/sports-espn/${name}.json`, import.meta.url), "utf8"));
const ACTIONS = new Map();
const front = async (tz = "America/New_York") => ACTIONS.get("front-page")({ actor: { userId: "anon" } }, { id: null, data: {}, meta: {} }, { tz });

let urls = [];
function espn(routes) {
  urls = [];
  globalThis.fetch = async (url) => {
    urls.push(String(url));
    const [, body] = routes.find(([re]) => re.test(String(url))) || [];
    if (body instanceof Error) throw body;
    // A board nobody set up has no games on it; a table or a news desk nobody set up doesn't answer.
    if (!body && /\/scoreboard/.test(String(url)) && routes.boards !== false) return { ok: true, status: 200, json: async () => ({ events: [] }) };
    if (!body) return { ok: false, status: 404, json: async () => ({}) };
    return { ok: true, status: 200, json: async () => structuredClone(body) };
  };
}
const NOW = Date.parse("2026-12-23T14:00:00Z");
const clock = (t, at = NOW) => t.mock.timers.enable({ apis: ["Date"], now: at });

before(() => registerSportsActions((_d, name, fn) => ACTIONS.set(name, fn)));
beforeEach(() => { clearEspnCache(); globalThis._concordSTATE = { dtus: new Map() }; });

describe("front page stories", () => {
  it("opens with the newest story that has a photo big enough to lead, then the other sports' own", async (t) => {
    clock(t);
    espn([[/football\/nfl\/news/, fx("front-news-nfl")], [/basketball\/nba\/news/, fx("front-news-nba")]]);
    const { ok, result } = await front();
    assert.equal(ok, true);
    const [lead, ...rest] = result.stories;
    assert.equal(lead.headline, "Best NFL players at 107 different skills: Top QB, WR, CB, more in specific traits");
    assert.equal(lead.sport, "football");
    assert.equal(lead.leagueName, "NFL");
    assert.ok(lead.photo.width >= 1000);
    assert.equal(rest[0].sport, "basketball", "the next story is from another sport");
    assert.equal(new Set(result.stories.map((s) => s.url)).size, result.stories.length);
  });

  it("leaves out ESPN's betting and fantasy desks, videos, previews and paid stories", async (t) => {
    clock(t);
    const nba = fx("front-news-nba");
    nba.articles[4].premium = true;
    espn([[/basketball\/nba\/news/, nba], [/football\/nfl\/news/, fx("front-news-nfl")]]);
    const { stories } = (await front()).result;
    const said = stories.map((s) => s.headline).join("\n");
    assert.doesNotMatch(said, /fantasy|bets|streaming picks|Game Highlights|Los Angeles faces/i);
    assert.doesNotMatch(said, new RegExp(nba.articles[4].headline.slice(0, 20)));
  });

  it("only passes on ESPN's own photos and ESPN's own links, with the photographer's name", async (t) => {
    clock(t);
    const nba = fx("front-news-nba");
    nba.articles[0].links.web.href = "https://elsewhere.example/story";
    nba.articles[1].images[0].url = "https://elsewhere.example/x.jpg";
    nba.articles[1].images[1].url = "https://a.espncdn.com.evil.example/photo/x.jpg";
    espn([[/basketball\/nba\/news/, nba]]);
    const { stories } = (await front()).result;
    assert.ok(stories.length > 0);
    for (const s of stories) {
      assert.match(s.url, /^https:\/\/www\.espn\.com\//);
      assert.match(s.photo.url, /^https:\/\/a\.espncdn\.com\/photo\//);
      assert.ok(s.photo.credit);
    }
    assert.ok(!stories.some((s) => /Philly embraced/.test(s.headline)));
  });

  it("drops stories days old", async (t) => {
    clock(t, NOW + 9 * 86_400_000);
    espn([[/basketball\/nba\/news/, fx("front-news-nba")]]);
    assert.deepEqual((await front()).result.stories, []);
  });
});

describe("front page winning streaks", () => {
  it("lists the longest first, and no league twice as often as it needs", async (t) => {
    clock(t);
    espn([[/basketball\/nba\/standings/, fx("front-table-nba")], [/hockey\/nhl\/standings/, fx("front-table-nhl")]]);
    const { runs } = (await front()).result;
    assert.deepEqual(runs.map((r) => [r.team.abbrev, r.wins]), [["BOS", 9], ["BUF", 6], ["PHX", 5], ["SJ", 5]]);
    assert.equal(runs[0].team.name, "Boston Celtics");
    assert.equal(runs[0].sport, "basketball");
    assert.match(runs[0].record, /^\d+-\d+$/);
  });
  it("doesn't pass off last season's streaks as today's", async (t) => {
    clock(t);
    espn([[/baseball\/mlb\/standings/, fx("front-table-mlb")]]);
    assert.deepEqual((await front()).result.runs, []);
  });
});

describe("the week ahead", () => {
  const boards = [
    [/basketball\/nba\/scoreboard\?dates=20261225/, fx("front-day-nba")],
    [/basketball\/nba\/scoreboard$/, fx("front-now-nba")],
    [/football\/nfl\/scoreboard\?dates=20261226/, fx("front-day-nfl")],
    [/college-football\/scoreboard\?dates=20261226/, fx("front-day-ncaaf")],
  ];
  it("gives the next six days in the viewer's own calendar, strongest pairings first picked", async (t) => {
    clock(t);
    espn(boards);
    const { week } = (await front()).result;
    assert.deepEqual(week.days.map((d) => d.date), ["2026-12-24", "2026-12-25", "2026-12-26", "2026-12-27", "2026-12-28", "2026-12-29"]);
    const by = Object.fromEntries(week.days.map((d) => [d.date, d.events]));
    assert.deepEqual(by["2026-12-24"], []);
    // Miami 21-8 at Boston 20-9 is the only pairing where both sides win two in three.
    assert.equal(by["2026-12-25"][0].home.abbrev, "BOS");
    assert.equal(by["2026-12-25"].length, 1, "one game a league, so a day isn't all one sport");
    assert.deepEqual(by["2026-12-26"].map((e) => e.league), ["ncaaf", "nfl"], "in the order they're played");
    assert.equal(by["2026-12-26"][0].away.abbrev, "UVA", "7-5 against 7-5 beats 6-6 against 9-3");
  });
  it("puts a late game on the viewer's day, not ESPN's", async (t) => {
    clock(t);
    espn(boards);
    const { week } = (await front("Asia/Tokyo")).result;
    const boxing = week.days.find((d) => d.date === "2026-12-26").events.find((e) => e.league === "nba");
    assert.equal(boxing.home.abbrev, "BOS", "Christmas evening in Boston is the 26th in Tokyo");
  });
  it("only asks ESPN about days a league plays", async (t) => {
    clock(t);
    espn(boards);
    await front();
    const nba = urls.filter((u) => /basketball\/nba\/scoreboard\?dates/.test(u)).map((u) => u.slice(-8)).sort();
    assert.ok(!nba.includes("20261224"), "no NBA games on the 24th");
    assert.ok(nba.includes("20261225"));
  });
  it("keeps the days that answered when one didn't, and names the league", async (t) => {
    clock(t);
    espn([[/basketball\/nba\/scoreboard\?dates=20261227/, new Error("boom")], ...boards]);
    const { week, failed } = (await front()).result;
    assert.equal(week.days[1].events[0].home.abbrev, "BOS");
    assert.deepEqual(failed.filter((f) => f.part === "week").map((f) => f.league), ["nba"]);
  });
  it("carries no betting data", async (t) => {
    clock(t);
    const nba = fx("front-day-nba");
    nba.events[1].competitions[0].odds = [{ details: "BOS -4.5" }];
    espn([[/basketball\/nba\/scoreboard\?dates=20261225/, nba], [/basketball\/nba\/scoreboard$/, fx("front-now-nba")]]);
    assert.doesNotMatch(JSON.stringify((await front()).result), /odds|BOS -4\.5/);
  });
});

describe("the front page when ESPN fails", () => {
  it("says which part is missing instead of showing it empty, and fails only when nothing answered", async (t) => {
    clock(t);
    espn(Object.assign([[/basketball\/nba\/news/, fx("front-news-nba")]], { boards: false }));
    const { ok, result } = await front();
    assert.equal(ok, true);
    assert.ok(result.stories.length);
    assert.equal(result.runs, null);
    assert.equal(result.week, null);
    clearEspnCache();
    espn([[/basketball\/nba\/standings/, fx("front-table-nba")]]);
    const some = (await front()).result;
    assert.ok(some.runs.length);
    assert.ok(some.failed.some((f) => f.part === "runs" && f.name === "NFL"), "a list that's missing a league says so");
    clearEspnCache();
    globalThis.fetch = async () => { throw new Error("socket hang up"); };
    const down = await front();
    assert.equal(down.ok, false);
    assert.equal(down.reason, "source_down");
  });
});
