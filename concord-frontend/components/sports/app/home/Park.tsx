'use client';

/* eslint-disable @next/next/no-img-element */

/**
 * The way in: one park with all seven grounds, at night, seen from above. A
 * ground's floodlights are on when there's play there today, and each ground is
 * the way into its sport. The pictures are ours (public/sports/park).
 */

import { useMemo, useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { SectionBar } from '../shell/SportBar';
import { SPORT_INFO } from '../sports/leagues';
import type { SportNow } from '../types';
import { headline, nowLine, useSportsNow } from './front';
import { PARK, type Ground } from './park-map';

const pct = (v: number) => `${v}%`;
const box = (g: Ground) => ({ left: pct(g.crop[0]), top: pct(g.crop[1]), width: pct(g.crop[2]), height: pct(g.crop[3]) });

function Picture({ shape, on }: { shape: 'wide' | 'tall'; on: string[] | null }) {
  const [ready, setReady] = useState(false);
  const map = PARK[shape];
  return (
    <div className="hm-picture" data-ready={ready || undefined}>
      <img src={`/sports/park/${shape}.webp`} alt="" width={map.width} height={map.height} fetchPriority="high" ref={(el) => { if (el?.complete) setReady(true); }} onLoad={() => setReady(true)} />
      {on?.map((id, i) => <img key={id} src={`/sports/park/${shape}-${id}.webp`} alt="" className="hm-lights" data-ground={id} style={{ ...box(map.grounds[id]), '--turn': i } as CSSProperties} />)}
    </div>
  );
}

export function Park({ tabs }: { tabs: { id: string; label: string; href: string; on: boolean }[] }) {
  const board = useSportsNow();
  const by = useMemo(() => new Map<string, SportNow>(board.data?.sports.map((s) => [s.id, s])), [board.data]);
  const down = board.error && !board.data;
  // A sport we couldn't ask about stays dark: lights mean we know there's play.
  const on = board.data ? SPORT_INFO.filter((s) => by.get(s.id)?.live || by.get(s.id)?.today).map((s) => s.id) : null;
  return (
    <header className="hm-park">
      <Picture shape="wide" on={on} /><Picture shape="tall" on={on} />
      <div className="hm-park-words">
        <SectionBar label="Sports home" items={tabs} />
        <div className="hm-hello">
          <h1>{down ? 'The scores aren’t loading' : headline(board.data?.sports)}</h1>
          <p>{down ? 'ESPN isn’t answering right now. Every sport is still open below.' : 'Live scores, teams, players and Pick’em across seven sports. Where the lights are on, there’s play today.'}</p>
        </div>
      </div>
      <nav aria-label="Pick a sport" className="hm-grounds">
        {SPORT_INFO.map((s) => {
          const now = by.get(s.id), at = (k: 'wide' | 'tall') => PARK[k].grounds[s.id];
          const place = Object.fromEntries((['wide', 'tall'] as const).flatMap((k) => { const g = at(k); return g ? [[`--${k}-x`, pct(g.x)], [`--${k}-y`, pct(g.top)], [`--${k}-w`, pct(g.w)], [`--${k}-h`, pct(g.foot - g.top)]] : []; }));
          return (
            <Link key={s.id} href={`/lenses/sports/${s.id}`} data-sport={s.id} data-on={on?.includes(s.id) || undefined} style={place as CSSProperties}>
              <span className="hm-sign">
                <strong>{s.name}</strong>
                <span>{now?.live ? <i className="sb-lamp" aria-hidden /> : null}<span>{down ? 'Scores unavailable' : nowLine(now)}</span></span>
              </span>
            </Link>
          );
        })}
      </nav>
    </header>
  );
}
