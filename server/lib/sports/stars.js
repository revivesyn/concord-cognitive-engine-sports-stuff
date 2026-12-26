// server/lib/sports/stars.js: the one player to picture for a side, from what ESPN sends with the game.
//
// Before a game ESPN's figures are for the season, and once it starts they're for
// the game, under the same names, so the words say which. A side ESPN names
// nobody for has no star; nobody is picked for it.
const one = (n, word) => `${n} ${word}${String(n) === "1" ? "" : "s"}`;
// Team schedules send a lone object where the scoreboard sends a list.
const many = (v) => (Array.isArray(v) ? v : v ? [v] : []);
const lead = (list, name) => many(list).find((x) => name.test(x.name || ""))?.leaders?.[0];
const thousands = (v) => String(v).replace(/\B(?=(\d{3})+$)/g, ",");

/** ESPN leaves minus passing yards out of the words ("1/2, YDS") but keeps them in the value. */
export const yardsLine = (l) => {
  const line = l?.displayValue || null;
  return line && Number.isFinite(l.value) ? line.replace(/(^|, )YDS/, `$1${l.value} YDS`) : line;
};

const PICKS = {
  basketball(c, _comp, before) {
    const l = lead(c.leaders, /^points/);
    return l && { who: l.athlete, line: before ? `${l.displayValue} points a game` : one(l.displayValue, "point") };
  },
  hockey(c, _comp, before) {
    const l = lead(c.leaders, /^points$/);
    return l && { who: l.athlete, line: `${one(l.displayValue, "point")}${before ? " this season" : ""}` };
  },
  football(c, comp, before) {
    for (const [kind, name] of [["passing", /^passing/], ["rushing", /^rushing/], ["receiving", /^receiving/]]) {
      // Once a game starts ESPN names one player for both teams together, so check whose he is.
      const l = lead(c.leaders, name) || many(comp.leaders).find((x) => name.test(x.name || ""))?.leaders?.find((x) => String(x.team?.id ?? x.athlete?.team?.id) === String(c.team?.id));
      const yards = /(?:^|\s)(-?\d[\d,]*) YDS/.exec(yardsLine(l) || "")?.[1];
      if (l?.athlete && yards) return { who: l.athlete, line: `${thousands(yards.replaceAll(",", ""))} ${kind} yards${before ? " this season" : ""}` };
    }
    return null;
  },
  baseball(c, _comp, before) {
    if (before) { const p = many(c.probables).find((x) => x.name === "probableStartingPitcher"); return p && { who: p.athlete, line: "Starting pitcher" }; }
    // ESPN files some of these under the wrong side.
    const l = many(c.leaders).filter((x) => x.name === "MLBRating").map((x) => x.leaders?.[0]).find((x) => String(x?.athlete?.team?.id) === String(c.team?.id));
    return l && { who: l.athlete, line: l.displayValue || null };
  },
};

export function starOf(c, comp, sport, state) {
  const found = PICKS[sport.id]?.(c || {}, comp || {}, state === "scheduled" || state === "postponed" || state === "canceled");
  const a = found?.who, name = a?.shortName || a?.displayName;
  if (!name) return null;
  const photo = typeof a.headshot === "string" ? a.headshot : a.headshot?.href;
  return { id: a.id != null ? String(a.id) : null, name, photo: /^https:\/\/a\.espncdn\.com\/i\/headshots\//.test(photo || "") ? photo : null, line: found.line };
}
