'use client';

/* eslint-disable @next/next/no-img-element */

/**
 * The chosen game told through its sport's own gear: helmets on the yard line,
 * sticks at a face-off, caps at the plate. The pictures are drawn with the team
 * parts left white; two masks say where each team's colour goes.
 */

import { useState, type CSSProperties } from 'react';
import { logoSources, sidesOf } from '../shared/game-parts';
import { gearColor } from '../shared/teamColor';
import { par } from '../sports/golf/Leaderboard';
import type { GolfEvent } from '../sports/golf/types';
import type { TennisEvent, TennisMatch } from '../sports/tennis/types';
import type { Side, SportEvent } from '../types';
import { pairColors } from './front';

const PICTURED = new Set(['football', 'basketball', 'baseball', 'hockey', 'soccer', 'tennis', 'golf']);
const TEAM_GEAR = new Set(['football', 'basketball', 'baseball', 'hockey', 'soccer']);
const file = (name: string) => `/sports/gear/${name}.webp`;

/** Clay and grass only where everyone knows the tournament is played on it; ESPN doesn't say. */
export function gearOf(e: SportEvent): string | null {
  if (!PICTURED.has(e.sport)) return null;
  if (e.sport !== 'tennis') return e.sport;
  const name = (e as unknown as TennisEvent).name || '';
  return /roland.garros|french open/i.test(name) ? 'tennis-clay' : /wimbledon/i.test(name) ? 'tennis-grass' : 'tennis';
}

/** Fetches the pictures a list of games will need, so changing game never waits on one. */
export function fetchGear(events: SportEvent[]) {
  for (const name of new Set(events.map(gearOf))) {
    if (!name) continue;
    new Image().src = file(name);
    if (TEAM_GEAR.has(name)) for (const k of 'ab') {
      // A mask is fetched the cross-origin way; asking the same way lets the page reuse it.
      const mask = new Image();
      mask.crossOrigin = 'anonymous';
      mask.src = file(`${name}-${k}`);
    }
  }
}

/** The match on the rackets: one being played, else the next one, else the last to finish. Singles where there are any. */
export function featured(matches: TennisMatch[]): TennisMatch | null {
  const two = matches.filter((m) => m.sides.length === 2), singles = two.filter((m) => m.sides.every((s) => s.players.length === 1)), list = singles.length ? singles : two;
  const by = (state: string) => list.filter((m) => m.state === state).sort((a, b) => a.start.localeCompare(b.start));
  return by('live')[0] || by('scheduled')[0] || by('final').at(-1) || list[0] || null;
}

/** ESPN draws most crests twice, for light and dark grounds. The ice is light; everything else is a team's own colour. */
function Crest({ side, light }: { side: Pick<Side, 'logo' | 'abbrev'>; light: boolean }) {
  const [broken, setBroken] = useState<string[]>([]);
  const all = logoSources(side.logo, 160), src = (light ? [...all].reverse() : all).find((s) => !broken.includes(s));
  return src ? <img src={src} alt="" width={160} height={160} onError={() => setBroken((b) => [...b, src])} /> : <b>{side.abbrev?.slice(0, 3)}</b>;
}

function Board({ event: e }: { event: GolfEvent }) {
  const top = e.detail.players.slice(0, 3), course = e.detail.courses[0];
  const rows = top.length
    ? top.map((p) => [p.position || '', p.players.length > 1 ? p.players.map((x) => x.name.split(' ').at(-1)).join(' / ') : p.players[0]?.short || p.name, par(p.score) ?? ''])
    : [['', course?.name || '', ''], ['', course?.par ? `Par ${course.par}` : '', ''], ['', e.detail.rounds ? `${e.detail.rounds} rounds` : '', '']];
  return (
    <div className="hm-board">
      <p>{e.name}</p>
      <ol>{rows.map(([pos, name, score], i) => <li key={i}><span>{pos}</span><span>{name}</span><b>{score}</b></li>)}</ol>
    </div>
  );
}

export function Gear({ event }: { event: SportEvent }) {
  const name = gearOf(event);
  if (!name) return null;
  const match = event.kind === 'match', keys = match ? sidesOf(event) : [];
  const wear = match ? pairColors(event.away, event.home) : [], [a, b] = keys.map((k) => wear[k === 'away' ? 0 : 1]);
  const flags = event.sport === 'tennis' ? featured((event as unknown as TennisEvent).detail.matches)?.sides.map((s) => s.players[0]?.flag) : null;
  const paint = match ? { '--a': gearColor(a), '--b': gearColor(b) } : {};
  return (
    <div className="hm-gear" data-gear={event.sport} style={paint as CSSProperties} aria-hidden={event.sport === 'golf' ? undefined : true}>
      <img className="hm-shot" src={file(name)} alt="" width={1280} height={800} />
      {match && TEAM_GEAR.has(name) && (['a', 'b'] as const).map((k) => <i key={k} className="hm-tint" data-side={k} style={{ '--mask': `url(${file(`${name}-${k}`)})` } as CSSProperties} />)}
      {keys.map((k, i) => <span key={k} className="hm-badge" data-side={'ab'[i]}><Crest key={event[k].logo} side={event[k]} light={event.sport === 'hockey'} /></span>)}
      {flags?.map((f, i) => f && <span key={i} className="hm-badge" data-side={'ab'[i]}><img src={logoSources(f, 160)[0]} alt="" width={160} height={160} /></span>)}
      {event.sport === 'golf' && <Board event={event as unknown as GolfEvent} />}
    </div>
  );
}
