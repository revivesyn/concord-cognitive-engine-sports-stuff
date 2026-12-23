'use client';

/* eslint-disable @next/next/no-img-element */

/** Today's running order beside the chosen game, shown through its sport's own gear. */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BoardFrame, MissingLeagues, UpdatedAt } from '../shared/BoardFrame';
import { useFollows } from '../shared/follows';
import { gameHref, Logo, sidesOf, Status } from '../shared/game-parts';
import { boardDay, clockTime } from '../shared/time';
import { SportIcon } from '../shell/SportIcon';
import { leagueLabel } from '../sports/leagues';
import { sportById } from '../sports/registry';
import { hasFollowed } from '../sports/useSportBoard';
import { sized } from '../team/pieces';
import type { AllScoresResult, Side, SportEvent } from '../types';
import { Facts } from './Facts';
import { eventName, runningOrder, useAllScores } from './front';
import { fetchGear, Gear } from './Gear';

const MOST = 6;
const started = (e: SportEvent) => e.state === 'live' || e.state === 'final';
const league = (e: SportEvent) => { const s = sportById(e.sport); return s ? leagueLabel(s, { name: e.leagueName }) : e.leagueName; };

function Star({ side }: { side: Side }) {
  const [broken, setBroken] = useState<string | null>(null);
  const star = side.star;
  if (!star) return null;
  return (
    <p className="hm-star">
      {star.photo && broken !== star.photo && <img src={sized(star.photo, 192, 140)} alt="" width={96} height={70} loading="lazy" onError={() => setBroken(star.photo)} />}
      <span><strong>{star.name}</strong>{star.line && <span className="sb-muted">{star.line}</span>}</span>
    </p>
  );
}

function Feature({ event, room }: { event: SportEvent; room: boolean }) {
  const match = event.kind === 'match';
  const keys = match ? sidesOf(event) : [];
  const place = [event.venue, event.city].filter(Boolean).join(', ');
  return (
    <figure className="hm-feature" data-sport={event.sport} data-room={room || undefined}>
      <Gear key={`${event.league}-${event.id}`} event={event} />
      <figcaption>
        <p className="hm-feature-when"><Status event={event} /><span className="sb-muted">{[league(event), event.broadcast].filter(Boolean).join(', ')}</span></p>
        {match ? (
          <div className="hm-versus">
            {keys.map((k) => (
              <div key={k}>
                <p className="hm-side"><strong>{event[k].short}</strong>{started(event) ? <span className={`hm-points${event[k].winner ? ' hm-won' : ''}`}>{event[k].score}</span> : event[k].record && <span className="sb-muted sb-num">{event[k].record}</span>}</p>
                <Star side={event[k]} />
              </div>
            ))}
          </div>
        ) : <p className="hm-side"><strong>{eventName(event)}</strong></p>}
        <Facts event={event} />
        {(event.note || place) && <p className="sb-muted text-sm">{[event.note, place].filter(Boolean).join('. ')}</p>}
      </figcaption>
    </figure>
  );
}

function Line({ event, on, mine, onPick }: { event: SportEvent; on: boolean; mine: boolean; onPick: () => void }) {
  const match = event.kind === 'match';
  return (
    <li data-sport={event.sport}>
      {/* Mouse and keyboard only: on a phone the picture is above the list, and changing it mid-tap would move the link away. */}
      <Link href={gameHref(event)} data-on={on || undefined} onPointerEnter={(e) => { if (e.pointerType === 'mouse') onPick(); }} onFocus={(e) => { if (e.currentTarget.matches(':focus-visible')) onPick(); }}>
        <span className="hm-when">{event.state === 'scheduled' && !event.timeTbd ? clockTime(event.start) : <Status event={event} />}<span className="sb-muted"><SportIcon sport={event.sport} size={15} />{league(event)}</span></span>
        {match ? (
          <span className="hm-teams">
            {sidesOf(event).map((k) => (
              <span key={k} className={event.state === 'final' && !event[k].winner ? 'hm-lost' : undefined}>
                <Logo side={event[k]} size={24} /><span>{event[k].rank ? <span className="sb-muted sb-rank">{event[k].rank}</span> : null}{event[k].short}</span>
                <b className="sb-num">{started(event) ? event[k].score : ''}</b>
              </span>
            ))}
          </span>
        ) : <span className="hm-teams"><span><span>{eventName(event)}</span></span></span>}
        {mine && <span className="sr-only">You follow this one</span>}
      </Link>
    </li>
  );
}

function Order({ data }: { data: AllScoresResult }) {
  const { isFollowing } = useFollows();
  const mine = (e: SportEvent) => hasFollowed(e, isFollowing);
  const events = runningOrder(data.groups, mine, MOST);
  const total = data.groups.reduce((n, g) => n + g.events.length, 0);
  const id = (e: SportEvent) => `${e.league}-${e.id}`;
  const [picked, setPicked] = useState<string | null>(null);
  const shown = events.find((e) => id(e) === picked) || events[0];
  const [room, setRoom] = useState(false);
  const pick = (e: SportEvent) => { setPicked(id(e)); if (started(e)) setRoom(true); };
  // The other games' pictures come after the first one, so they never hold it up.
  const sports = [...new Set(events.map((e) => e.sport))].join();
  useEffect(() => { const t = setTimeout(() => fetchGear(events), 1200); return () => clearTimeout(t); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sports]);
  return (
    <div className="hm-on">
      <Feature event={shown} room={room || started(shown)} />
      <div className="min-w-0">
        <ol className="hm-order">{events.map((e) => <Line key={id(e)} event={e} on={e === shown} mine={mine(e)} onPick={() => pick(e)} />)}</ol>
        {total > events.length && <Link href="/lenses/sports?view=scores" className="sb-open">All {total} games today</Link>}
      </div>
    </div>
  );
}

export function WhatsOn() {
  const board = useAllScores();
  return (
    <section className="hm-band" aria-labelledby="hm-on">
      <header className="hm-head">
        <h2 id="hm-on">{board.data ? boardDay(board.data.date) : 'Today'}</h2>
        {board.data && <UpdatedAt at={board.data.fetchedAt} error={board.error} onRefresh={board.refresh} />}
      </header>
      <BoardFrame<AllScoresResult> board={board} isEmpty={(d) => !d.groups.length && !d.failed.length} empty={{ title: 'No games today', why: 'None of the leagues here play today. The week ahead is further down.' }}>
        {(d) => <div className="space-y-4"><MissingLeagues failed={d.failed} />{d.groups.length > 0 && <Order data={d} />}</div>}
      </BoardFrame>
    </section>
  );
}
