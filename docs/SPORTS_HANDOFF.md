# Sports handoff

Owner of Sports from here: [revivesyn](https://github.com/revivesyn). Written 2026-12-23.

Every sport below has its own scoreboard and event pages, checked against real ESPN replies, plus Pick'em on real games.

## Where each sport stands

| Sport | Main page | Event page | Team or player pages | Checked on real events |
|---|---|---|---|---|
| Basketball | by day | full | teams and players | yes |
| Baseball | by day | full | teams and players | yes |
| Football | by week | full | teams and players | 71 games |
| Hockey | by day | full | teams and players | 29 games |
| Soccer (8 leagues) | by day | full | teams and players | 93 matches |
| Tennis (ATP, WTA) | tournaments, rankings | tournament | players | 11,860 matches |
| Golf (PGA, LPGA) | leaderboard, schedule, season points | tournament, scorecards | players | 19,017 scorecards |

## Still to check during a live game

Those checks were on finished and upcoming events. These need a game in progress:
- **Football:** checked through two whole games, final scores included: a college bowl on 2026-12-23 and an NFL game, Texans at Eagles, on 2026-12-25. Score, clock, possession, down, goal to go, red zone, timeouts, last play, kickoffs, touchdowns, turnovers and halftime all matched ESPN, usually within 25 seconds. ESPN's timeout count is wrong after halftime in college (it never goes back to three), so college timeouts show in the first half only. The NFL's do go back to three, so they show through the fourth quarter. Not yet watched: overtime, where no timeouts are shown.
- **Soccer:** checked on 2026-12-26 through three whole Premier League matches, plus four more after full time. Score, minute, stoppage time, halftime, goals and scorers, an own goal, cards, substitutions, line-ups and team stats all matched ESPN, usually within 25 seconds. Not yet watched live: a red card, a penalty, extra time and a shootout.
- **Hockey:** checked on 2026-12-26 beside ESPN through all eleven NHL games of the night: clock, shots, penalties, power plays, goals with assists, intermissions, every final, an overtime winner (TOR at MTL) and a shootout (VGK at SJ) all matched. ESPN names the winning and losing goalies a while after the final, and its scoreboard's shot count can differ from its game page by one for a minute or two.
- **Tennis and golf:** a match or round in progress. Both start again in January 2027.

## What ESPN doesn't send

These are left out rather than guessed:
- **Tennis:** aces and other match stats, career tables, photos beyond the top 50, and positions in the draw. Rounds are listed in order, not drawn as a bracket, because ESPN doesn't say who meets whom next.
- **Golf:** world rankings, sand saves (ESPN shows 0 for everyone) and a marked cut line. Course facts are the name, par and length only. Players who stopped after two rounds are grouped as "Didn't play round 3", because ESPN doesn't say whether they missed the cut or withdrew. Most LPGA events have no hole-by-hole scores.
- **Soccer:** smaller leagues often have no line-ups or commentary.

## How the code is laid out

Server, `server/lib/sports/`:
- `registry.js`: every sport and league. Adding a sport is one entry here plus a module.
- `espn-client.js`: the only file that calls ESPN for boards and games. It caches the small shaped result, not ESPN's reply.
- `events.js`: the event shape all sports share, plus helpers (`periodScores`, `compareStats`, `statTable`, `sideFinder`).
- `basketball.js`, `baseball.js`, `football.js`, `hockey.js`, `soccer.js`: each exports `boardDetail` and `eventDetail`.
- `tennis.js`, `golf.js`: sports without teams. Their events are the kinds `tournament` and `leaderboard`, and `away` and `home` are null.
- `pickem.js`: what can be picked, when it closes, and how it settles.
- `teams.js`, `players.js`: team and player pages for every sport.
- The actions are in `server/domains/sports.js`. They never name a sport.

Screen, `concord-frontend/components/sports/app/`:
- `sports/registry.ts` and `sports/leagues.ts`: must list the same sports as the server. A test compares them.
- `sports/<sport>/`: a `Row`, a `Board`, a `Game` and `types.ts`.
- `home/`: the lens's front page. `Display` is the way in: seven stands of gear, one a sport (`public/sports/display`), lit where there's play. `WhatsOn` is today's running order; `Gear` pictures the chosen game with its sport's own gear in both teams' colours (`public/sports/gear`: one picture a sport and two masks), and `Facts` says what matters in that sport. A sport with no picture yet simply shows its score.
- `picks/`: Pick'em, on Home and as the last page of every sport.
- `sports/BoardPage.tsx` and `sports/GamePage.tsx`: the frame around every sport's board and game.
- `shared/`: pieces more than one sport uses (`PeriodLine`, `TeamStats`, `StatTable`).
- `shell/scoreboard.css`: the whole look. Everything is scoped to `.scoreboard`.

## Pick'em

- A pick sits on a real ESPN game: a winner in team sports (or a draw in soccer), a match winner in tennis, a tournament winner in golf.
- It closes at ESPN's start time by the server's clock, and settles from ESPN's final result. In soccer the score on the day decides, extra time included, and a shootout goes to whoever won it. Postponed, cancelled and tied games don't count.
- One record covers every sport. A group has an invite code and a table. Games that started before the group did don't count in it, and removing someone changes the code.
- In a group, nobody's pick is shown until ESPN says the game is under way.
- Nothing can be staked. The server refuses a pick that carries a stake, odds, coins or a prize.
- Limits are at the top of `pickem.js`: 3,000 picks and 20 groups a person, 50 people a group.
- The older hand-typed picks (`prediction-*`) are untouched, under More, in the Fan hub.

## Adding another sport

1. Save a few real ESPN replies, trimmed, into `server/tests/fixtures/sports-espn/`: before, live, final, postponed, and whatever ends that sport oddly.
2. Add `server/lib/sports/<sport>.js`, then point to it in `registry.js` with `experience: "full"` and `module`. Set `periods` on each league if it scores by period.
3. Add `sports/<sport>/` on the screen side and one entry in `sports/registry.ts`. Include the Pick'em page in its `views`.
4. Give it the thing its fans look for first.

`docs/lens-specs/sports-product-sheet.md` lists the older parts under More (reminders, brackets, My games). It was written before the new pages, so check each item against the code.

## Rules that hold

- **No betting.** ESPN sends odds with most replies. Only named fields are copied across, and tests check that no odds get out.
- **Nothing made up.** A number ESPN doesn't send stays blank, not zero. When ESPN doesn't answer, the page says so.
- **League codes are matched, never put in a web address.** The same goes for weeks and dates: they are checked first.
- **Signed-out visitors can read scores, nothing personal.** A new signed-out action needs `guestRead`, a line in `concord-frontend/lib/guest-constants.ts` and one in `docs/audits/GUEST_READ_AUDIT.md`.
- **Don't weaken a test or a checker to get it to pass.**
- The lens owns everything below the top bar and right of the left bar. Don't add shared chrome inside it.

## Running it

```bash
cd server && npm install && node --test tests/sports-*.test.js && npx eslint lib/sports domains/sports.js
cd concord-frontend && npm install && npx vitest run components/sports && npx eslint components/sports && npm run type-check
```

`npm run dev` in each folder runs the site. Any new file under `components/` needs at least 60% of its lines covered, or the PR's coverage check fails.
