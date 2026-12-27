import React from 'react';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/lens-kit/api', () => ({ lensCall: vi.fn(async () => ({ ok: true, result: { teams: [] } })) }));
vi.mock('@/hooks/useAuth', () => ({ useAuth: () => ({ isAuthenticated: false, isLoading: false }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => '/lenses/sports' }));

import { FollowsProvider } from '../shared/follows';
import { Facts } from '../home/Facts';
import { featured, fetchGear, Gear, gearOf } from '../home/Gear';
import type { BaseballEvent } from '../sports/baseball/types';
import type { GolfEvent } from '../sports/golf/types';
import type { HockeyEvent } from '../sports/hockey/types';
import type { TennisEvent, TennisMatch } from '../sports/tennis/types';
import type { SportEvent } from '../types';
import { gearColor } from '../shared/teamColor';
import { board, solo } from './espn';

type One = { events: SportEvent[] };
const first = (name: string, league: string, n = 0) => board(name, league).events[n] as SportEvent;
const wimbledon = async () => (await solo<One>('atp', 'readBoard', [[/scoreboard/, 'tennis-final-day']], '20260712')).events[0];
const masters = async () => (await solo<One>('pga', 'readBoard', [[/leaderboard/, 'golf-leaderboard'], [/./, 'golf-season']])).events[0];
const facts = (event: SportEvent) => render(<FollowsProvider><Facts event={event} /></FollowsProvider>);
const shot = (box: HTMLElement) => box.querySelector('.hm-shot')?.getAttribute('src');

describe('the picture for the chosen game', () => {
  it('is that sport’s own gear, in both teams’ colours with both crests', () => {
    for (const [name, league, sport] of [['nfl-board-week', 'nfl', 'football'], ['nba-board-final', 'nba', 'basketball'], ['mlb-board-final', 'mlb', 'baseball'], ['nhl-board-final', 'nhl', 'hockey'], ['soccer-board', 'eng.1', 'soccer']]) {
      const v = render(<Gear event={first(name, league)} />);
      expect(shot(v.container)).toBe(`/sports/gear/${sport}.webp`);
      expect(v.container.querySelectorAll('.hm-tint')).toHaveLength(2);
      expect(v.container.querySelectorAll('.hm-badge')).toHaveLength(2);
      v.unmount();
    }
  });

  it('puts the home side first in soccer and the visitors first elsewhere', () => {
    const crests = (e: SportEvent) => [...render(<Gear event={e} />).container.querySelectorAll('.hm-badge')].map((b) => b.querySelector('img')?.getAttribute('src') || b.textContent);
    const s = first('soccer-board', 'eng.1'), h = first('nhl-board-final', 'nhl');
    expect(crests(s)[0]).toContain(new URL(s.home.logo!).pathname.split('/').at(-1));
    expect(crests(h)[0]).toContain(new URL(h.away.logo!).pathname.split('/').at(-1));
  });

  it('lets the home side keep its colour when the two clash, whichever is drawn first', () => {
    const e = first('soccer-board', 'eng.1');
    const box = render(<Gear event={e} />).container.querySelector<HTMLElement>('.hm-gear')!;
    expect([e.home.color, e.away.color, e.away.alt]).toEqual(['0606fa', '0000fa', 'f5f2dc']);
    expect([box.style.getPropertyValue('--a'), box.style.getPropertyValue('--b')]).toEqual([gearColor('0606fa'), gearColor('f5f2dc')]);
  });

  it('falls back to a team’s letters when its crest won’t load', () => {
    const e = first('nhl-board-final', 'nhl');
    const badge = render(<Gear event={e} />).container.querySelector<HTMLElement>('.hm-badge')!;
    while (badge.querySelector('img')) fireEvent.error(badge.querySelector('img')!);
    expect(badge).toHaveTextContent(e.away.abbrev!.slice(0, 3));
  });

  it('plays Wimbledon on grass and the French Open on clay, and guesses at no other court', async () => {
    const w = await wimbledon(), named = (name: string) => gearOf({ ...w, name } as unknown as SportEvent);
    expect(gearOf(w)).toBe('tennis-grass');
    expect(named('Roland Garros')).toBe('tennis-clay');
    expect(named('EFG Swiss Open Gstaad')).toBe('tennis');
    const { container } = render(<Gear event={w} />);
    expect([...container.querySelectorAll('.hm-badge img')].every((i) => i.getAttribute('src')!.includes('countries'))).toBe(true);
    expect(container.querySelectorAll('.hm-badge')).toHaveLength(2);
  });

  it('writes golf’s top three on the board, or the course before anyone has played', async () => {
    const e = await masters() as unknown as GolfEvent;
    const v = render(<Gear event={e as unknown as SportEvent} />);
    const rows = within(v.container).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent(/^1R\. McIlroy−12$/);
    v.unmount();
    render(<Gear event={{ ...e, detail: { ...e.detail, players: [] } } as unknown as SportEvent} />);
    expect(screen.getByText('Augusta National Golf Club')).toBeInTheDocument();
  });

  it('draws nothing for a sport that has no picture yet', () => {
    const e = { ...first('nhl-board-final', 'nhl'), sport: 'curling' };
    expect(render(<><Gear event={e} /><Facts event={e} /></>).container).toBeEmptyDOMElement();
  });

  it('fetches each picture a list needs once', () => {
    const asked: string[] = [];
    vi.stubGlobal('Image', class { set src(v: string) { asked.push(v); } });
    fetchGear([first('nhl-board-final', 'nhl'), first('nhl-board-final', 'nhl', 1), { ...first('nhl-board-final', 'nhl'), sport: 'curling' }]);
    vi.unstubAllGlobals();
    expect(asked).toEqual(['/sports/gear/hockey.webp', '/sports/gear/hockey-a.webp', '/sports/gear/hockey-b.webp']);
  });

  it('lifts black just enough to see, and leaves other colours alone', () => {
    expect(gearColor('c8102e')).toBe('rgb(200 16 46)');
    expect(gearColor('000000')).toBe('rgb(58 58 58)');
    expect(gearColor(null)).toBe('rgb(58 70 72)');
  });
});

describe('the facts under it', () => {
  it('football: the field, whose ball it is and the leaders not already named', () => {
    const e = first('ncaaf-board-live', 'ncaaf');
    const v = facts(e);
    expect(screen.getByRole('table', { name: 'Points by quarter' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Louisiana ball, 3rd & Goal at JXST 1/ })).toBeInTheDocument();
    expect(screen.queryByText('Receiving')).toBeNull();
    v.unmount();
    // Off the field, the leaders nobody has named yet.
    facts({ ...e, detail: { ...(e.detail as object), situation: null } } as SportEvent);
    expect(screen.getByText('Rushing')).toBeInTheDocument();
    expect(screen.getByText('Receiving')).toBeInTheDocument();
    expect(e).toMatchObject({ away: { star: { name: 'L. Winfield' } } });
    expect(screen.queryByText('Passing')).toBeNull();
  });

  it('basketball: points by period once it starts, nothing before', () => {
    facts(first('nba-board-final', 'nba'));
    expect(screen.getByRole('table', { name: 'Points by period' })).toBeInTheDocument();
    expect(facts(first('nba-board-pre', 'nba')).container).toBeEmptyDOMElement();
  });

  it('baseball: runs by inning and who pitched, then the bases while it’s live', () => {
    const e = first('mlb-board-final', 'mlb', 1) as unknown as BaseballEvent;
    const v = facts(e as unknown as SportEvent);
    const heads = within(screen.getByRole('table')).getAllByRole('columnheader').map((c) => c.textContent);
    expect(heads.slice(-3)).toEqual(['11', 'H', 'E']);
    expect(screen.getByText(/^Won: /)).toBeInTheDocument();
    v.unmount();
    facts({ ...e, state: 'live', detail: { ...e.detail!, inning: 7, situation: { first: true, second: false, third: true, outs: 1, balls: 2, strikes: 1, batter: 'P. Alonso', pitcher: 'F. Bautista' } } } as unknown as SportEvent);
    expect(screen.getByRole('img', { name: 'Runner on first and third' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: '7' })).toHaveAttribute('data-now');
  });

  it('hockey: shots and the goalies', () => {
    const e = first('nhl-board-final', 'nhl', 1) as unknown as HockeyEvent;
    facts(e as unknown as SportEvent);
    expect(screen.getByText('Shots').parentElement).toHaveTextContent(`${e.detail!.shots!.away}Shots${e.detail!.shots!.home}`);
    expect(screen.getByText(e.detail!.goalies!.home!.name)).toBeInTheDocument();
    expect(screen.getByText(/^In goal, won/)).toBeInTheDocument();
  });

  it('soccer: who scored and when, and the shootout, with nothing for a goalless game', () => {
    const e = first('soccer-board-knockout', 'uefa.champions');
    const v = facts(e);
    expect(screen.getByText('O. Dembélé').parentElement).toHaveTextContent('65\' (penalty)');
    expect(screen.getByText('4 in the shootout')).toBeInTheDocument();
    v.unmount();
    expect(facts({ ...e, detail: { goals: [], reds: [], shootout: null, aggregate: null } } as unknown as SportEvent).container).toBeEmptyDOMElement();
  });

  it('tennis: the match on the rackets, set by set', async () => {
    const e = await wimbledon();
    facts(e);
    const m = featured((e as unknown as TennisEvent).detail.matches)!;
    for (const s of m.sides) expect(screen.getAllByText(new RegExp(s.players[0].name.split(' ').at(-1)!)).length).toBeGreaterThan(0);
  });

  it('tennis: shows a match in play before one still to come, and singles before doubles', () => {
    const m = (id: string, state: string, start: string, players = 1) => ({ id, state, start, sides: [1, 2].map(() => ({ players: Array(players).fill({}) })) }) as unknown as TennisMatch;
    expect(featured([m('done', 'final', '1'), m('next', 'scheduled', '3'), m('now', 'live', '2')])!.id).toBe('now');
    expect(featured([m('pair', 'live', '1', 2), m('one', 'final', '1'), m('last', 'final', '2')])!.id).toBe('last');
    expect(featured([])).toBeNull();
  });

  it('golf: the course, the purse and the round while it’s on', async () => {
    const e = await masters() as unknown as GolfEvent;
    facts({ ...e, state: 'live', detail: { ...e.detail, round: 2 } } as unknown as SportEvent);
    expect(screen.getByText('2 of 4')).toBeInTheDocument();
    expect(screen.getByText(/Par 72, 7,565 yards/)).toBeInTheDocument();
    expect(screen.getByText('$22,500,000')).toBeInTheDocument();
  });
});
