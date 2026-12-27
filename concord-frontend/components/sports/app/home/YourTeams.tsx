'use client';

/** The teams and players you follow, and where each one's day stands. */

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { openGuestAuth } from '@/lib/guest-bridge';
import { lensCall } from '@/lib/lens-kit/api';
import { MissingLeagues, UpdatedAt } from '../shared/BoardFrame';
import { useFollows } from '../shared/follows';
import { gameHref, Logo, personHref, teamHref } from '../shared/game-parts';
import { viewerZone } from '../shared/time';
import { useLiveBoard } from '../shared/useLiveBoard';
import { SPORT_INFO } from '../sports/leagues';
import { hasFollowed } from '../sports/useSportBoard';
import type { Follow, TodayResult } from '../types';
import { eventName, sideLine } from './front';
import { FollowPicker, MatchOldFollow } from './FollowPicker';

const sportOf = (f: Follow) => f.sport || SPORT_INFO.find((s) => s.leagues.some((l) => l.id === f.league))?.id || '';

function Mine({ follow, day, asked }: { follow: Follow; day: TodayResult | null; asked: boolean }) {
  const id = follow.teamId!, sport = sportOf(follow);
  const event = day?.events.find((e) => hasFollowed(e, (l, t) => l === follow.league && t === id));
  const next = day?.next.find((n) => n.teamId === id && n.league === follow.league)?.event;
  const game = event || next, player = SPORT_INFO.find((s) => s.id === sport)?.follows === 'player';
  const side = game?.kind === 'match' ? (game.home.id === id ? game.home : game.away) : null;
  const out = day?.failed.some((f) => f.league === follow.league);
  const line = event ? (event.kind === 'match' ? sideLine(event, id) : `Playing in ${eventName(event)}`) : next ? sideLine(next, id) : out ? 'ESPN didn’t answer' : asked ? '' : 'Nothing scheduled soon';
  return (
    <li data-sport={sport} data-live={event?.state === 'live' || undefined}>
      <Link href={player ? personHref(sport, follow.league, id) : teamHref(sport, follow.league, id)} className="hm-crest" aria-label={follow.name}><Logo side={{ logo: follow.logo ?? side?.logo ?? null, abbrev: follow.abbrev ?? side?.abbrev, color: side?.color }} size={44} /></Link>
      <span className="min-w-0">
        <strong>{side?.short || follow.name}</strong>
        {game ? <Link href={gameHref(game)}>{event?.state === 'live' && <i className="sb-lamp" aria-hidden />}{line}</Link> : <span className="sb-muted">{line}</span>}
      </span>
    </li>
  );
}

function Following() {
  const { follows } = useFollows();
  const [picking, setPicking] = useState(false);
  const ids = useMemo(() => follows.map((f) => `${f.league}/${f.teamId || f.name}`).sort().join(), [follows]);
  const board = useLiveBoard<TodayResult>(`today:${ids}`, () => lensCall<TodayResult>('sports', 'today', { tz: viewerZone() }), (d) => d.events.some((e) => e.state === 'live'));
  return (
    <section className="hm-band hm-mine" aria-labelledby="hm-mine">
      <header className="hm-head">
        <h2 id="hm-mine">Your teams</h2>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="sb-button" aria-expanded={picking} onClick={() => setPicking((v) => !v)}>{picking ? 'Done' : 'Who you follow'}</button>
          {board.data && board.error && <UpdatedAt at={board.data.fetchedAt} error={board.error} onRefresh={board.refresh} />}
        </div>
      </header>
      {picking && <FollowPicker />}
      {board.error && !board.data && <p role="alert" className="sb-warn">Your teams’ games didn’t load. <button type="button" className="sb-open" onClick={board.refresh}>Try again</button></p>}
      {board.data && <MissingLeagues failed={board.data.failed} />}
      <ul className="hm-follows" aria-busy={board.loading}>{follows.filter((f) => f.teamId).map((f) => <Mine key={f.id} follow={f} day={board.data} asked={!board.data} />)}</ul>
      {board.data?.unmatched.map((f) => <MatchOldFollow key={f.id} follow={f} />)}
    </section>
  );
}

export function YourTeams() {
  const { follows, ready, signedIn, error } = useFollows();
  if (!ready) return <section className="hm-band hm-mine" aria-busy="true"><span className="sr-only">Loading who you follow</span></section>;
  if (!signedIn) {
    return (
      <section className="hm-band hm-invite">
        <p><strong>Make it yours.</strong> Sign in to follow teams and players, and their games come first.</p>
        <button type="button" className="sb-button" onClick={() => openGuestAuth()}>Sign in</button>
      </section>
    );
  }
  if (error && !follows.length) return <section className="hm-band hm-mine"><p role="alert" className="sb-warn">{error}</p></section>;
  if (follows.length) return <Following />;
  return (
    <section className="hm-band hm-mine" aria-labelledby="hm-mine">
      <header className="hm-head"><div><h2 id="hm-mine">Who do you follow?</h2><p className="sb-muted">Pick your teams and players, and their games come first every day.</p></div></header>
      <FollowPicker />
    </section>
  );
}
