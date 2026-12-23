/** What the front page reads, and the sentences it makes from it. */

import { lensCall } from '@/lib/lens-kit/api';
import { matchName, startLabel } from '../shared/game-parts';
import { dayName, viewerZone } from '../shared/time';
import { useLiveBoard } from '../shared/useLiveBoard';
import { SPORT_INFO } from '../sports/leagues';
import type { AllScoresResult, FailedLeague, Side, SportEvent, SportNow } from '../types';

export interface Story {
  sport: string; league: string; leagueName: string; headline: string; about: string | null; url: string; at: string;
  photo: { url: string; width: number; height: number; alt: string | null; credit: string | null; drawn: boolean };
}
export interface Run { sport: string; league: string; leagueName: string; wins: number; record: string | null; team: { id: string; name: string; short: string; abbrev: string | null; logo: string | null } }
export interface FrontPageResult {
  tz: string; fetchedAt: string; stories: Story[] | null; runs: Run[] | null;
  week: { days: { date: string; events: SportEvent[] }[] } | null;
  failed: (FailedLeague & { part: string })[];
}

export const useSportsNow = () => useLiveBoard<{ sports: SportNow[] }>('now', () => lensCall('sports', 'sport-catalog', { counts: true, tz: viewerZone() }), (d) => d.sports.some((s) => s.live));
export const useAllScores = () => useLiveBoard<AllScoresResult>('all', () => lensCall<AllScoresResult>('sports', 'all-scores', { tz: viewerZone() }), (d) => d.groups.some((g) => g.events.some((e) => e.state === 'live')));
export const useFront = () => useLiveBoard<FrontPageResult>('front', () => lensCall<FrontPageResult>('sports', 'front-page', { tz: viewerZone() }), () => false);

export function nowLine(s: SportNow | undefined): string {
  if (!s) return '';
  if (s.live === null) return 'Scores unavailable';
  if (s.live > 0) return `${s.live} live`;
  const [one, many] = SPORT_INFO.find((x) => x.id === s.id)?.unit || ['game', 'games'];
  if (s.today) return `${s.today} ${s.today === 1 ? one : many} today`;
  return s.nextStart ? `Next: ${dayName(s.nextStart)}` : `No ${many} today`;
}

const NUMBERS = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'];
const sentence = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
function named(sports: SportNow[]): string {
  const all = sports.map((s) => s.name.toLowerCase());
  if (all.length > 3) return `${NUMBERS[all.length] || all.length} sports`;
  return sentence(all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`);
}
/** The front page's headline: what's on, said from the counts. */
export function headline(sports: SportNow[] | undefined): string {
  const live = sports?.filter((s) => s.live) || [], today = sports?.filter((s) => s.today) || [];
  if (live.length) return `${named(live)} ${live.length > 1 ? 'are' : 'is'} live now`;
  if (today.length) return `${named(today)} ${today.length > 1 ? 'are' : 'is'} on today`;
  const next = sports?.filter((s) => s.nextStart).sort((a, b) => a.nextStart!.localeCompare(b.nextStart!))[0];
  if (next) return `${next.name} is back ${dayName(next.nextStart!)}`;
  return 'Every sport, one place';
}

/** How a followed team's game stands, from that team's side. */
export function sideLine(e: SportEvent, teamId: string): string {
  const home = e.home.id === teamId, [us, them] = home ? [e.home, e.away] : [e.away, e.home];
  const other = `${e.state === 'final' ? 'v' : home ? 'v' : 'at'} ${them.short}`;
  if (e.state === 'scheduled') return `${startLabel(e)} ${other}`;
  const score = us.score == null || them.score == null ? '' : `${us.score}–${them.score}`;
  if (e.state === 'live') return `${score} ${other}, ${e.statusText || 'live'}`.trim();
  if (e.state !== 'final') return `${e.statusText || sentence(e.state)} ${other}`;
  return `${us.winner ? 'Won' : them.winner ? 'Lost' : e.sport === 'soccer' ? 'Drew' : 'Tied'} ${score} ${other}`;
}

/** A tournament has a name of its own; a game is named by its two sides. */
export const eventName = (e: SportEvent) => (e.kind === 'match' ? matchName(e) : (e as unknown as { name: string }).name);

const ORDER: Record<SportEvent['state'], number> = { live: 0, delayed: 1, scheduled: 1, final: 2, postponed: 3, canceled: 3 };
/** Today's running order: yours first, then live, then the next to start, one sport after another so no league fills it. */
export function runningOrder(groups: AllScoresResult['groups'], mine: (e: SportEvent) => boolean, most: number): SportEvent[] {
  const turn = new Map<string, number>();
  const all = groups.flatMap((g) => [...g.events]
    .sort((a, b) => Number(mine(b)) - Number(mine(a)) || ORDER[a.state] - ORDER[b.state] || a.start.localeCompare(b.start))
    .map((e) => ({ e, turn: (turn.set(g.league, (turn.get(g.league) ?? -1) + 1), turn.get(g.league)!) })));
  const chosen = all.sort((a, b) => Number(mine(b.e)) - Number(mine(a.e)) || ORDER[a.e.state] - ORDER[b.e.state] || a.turn - b.turn || a.e.start.localeCompare(b.e.start)).slice(0, most);
  return chosen.map((c) => c.e).sort((a, b) => Number(mine(b)) - Number(mine(a)) || ORDER[a.state] - ORDER[b.state] || a.start.localeCompare(b.start));
}

/** Which of a team's two colours to paint with, so the two halves of a floor never match. */
export function floorColors(away: Side, home: Side): [Pick<Side, 'color'>, Pick<Side, 'color'>] {
  const far = (a?: string | null, b?: string | null) => {
    if (!a || !b) return true;
    const [x, y] = [a, b].map((h) => [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)));
    return x.reduce((n, c, i) => n + Math.abs(c - y[i]), 0) > 130;
  };
  if (far(away.color, home.color)) return [{ color: away.color }, { color: home.color }];
  return [{ color: away.alt && far(away.alt, home.color) ? away.alt : '3a4648' }, { color: home.color }];
}
