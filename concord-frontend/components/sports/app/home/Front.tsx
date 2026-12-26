'use client';

/* eslint-disable @next/next/no-img-element */

/** The rest of the front page: stories, teams on a run, the week ahead, Pick'em, and every sport to finish. */

import { useState, type CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowUpRight } from 'lucide-react';
import { gameHref, Logo, matchName, sidesOf, teamHref } from '../shared/game-parts';
import { boardDay, clockTime, dayName, shiftDay, todayLocal } from '../shared/time';
import { SportIcon } from '../shell/SportIcon';
import { leagueLabel, SPORT_INFO } from '../sports/leagues';
import type { SportEvent } from '../types';
import { useFront, type FrontPageResult, type Run, type Story } from './front';

const leagueOf = (sport: string, name: string) => { const s = SPORT_INFO.find((x) => x.id === sport); return s ? leagueLabel(s, { name }) : name; };
/** ESPN's resizer, so a small picture isn't a big download. */
const photoAt = (url: string, w: number, h: number) => url.replace(/^https:\/\/a\.espncdn\.com(\/photo\/.+)$/, `https://a.espncdn.com/combiner/i?img=$1&w=${w}&h=${h}&scale=crop`);
function ago(iso: string): string {
  const m = Math.floor((Date.now() - Date.parse(iso)) / 60_000), h = Math.floor(m / 60);
  return m < 2 ? 'Just now' : h < 1 ? `${m} minutes ago` : h < 24 ? `${h} ${h === 1 ? 'hour' : 'hours'} ago` : dayName(iso);
}

function StoryLink({ story, size }: { story: Story; size?: 'lead' | 'pair' }) {
  const [broken, setBroken] = useState(false);
  const [w, h] = size === 'lead' ? [Math.min(1296, story.photo.width), Math.round(Math.min(1296, story.photo.width) * 0.5625)] : [608, 342];
  return (
    <article className={`hm-story${size ? ` hm-${size}` : ''}`} data-sport={story.sport}>
      {size && !broken && <figure><img src={photoAt(story.photo.url, w, h)} alt={story.photo.alt || ''} width={w} height={h} loading="lazy" onError={() => setBroken(true)} />{story.photo.credit && <figcaption>{story.photo.credit}</figcaption>}</figure>}
      <div>
        <h3><a href={story.url} target="_blank" rel="noopener noreferrer">{story.headline}<span className="sr-only"> (opens ESPN)</span></a></h3>
        {size === 'lead' && story.about && <p>{story.about}</p>}
        <p className="hm-from"><SportIcon sport={story.sport} size={16} />{leagueOf(story.sport, story.leagueName)}<span className="sb-muted">{ago(story.at)}</span></p>
      </div>
    </article>
  );
}

function Stories({ stories }: { stories: Story[] }) {
  const [lead, ...rest] = stories;
  return (
    <section className="hm-band" aria-labelledby="hm-stories">
      <header className="hm-head"><h2 id="hm-stories">Stories</h2><p className="sb-muted inline-flex items-center gap-1 text-sm">Read them on ESPN<ArrowUpRight size={15} aria-hidden /></p></header>
      <div className="hm-stories">
        <StoryLink story={lead} size="lead" />
        <div className="hm-pairs">{rest.slice(0, 2).map((s) => <StoryLink key={s.url} story={s} size="pair" />)}</div>
        {rest.length > 2 && <div className="hm-briefs">{rest.slice(2).map((s) => <StoryLink key={s.url} story={s} />)}</div>}
      </div>
    </section>
  );
}

/** A running track from above: a lane each, and a stride for every win in a row. */
function Runs({ runs, failed }: { runs: Run[]; failed: string[] }) {
  const longest = Math.max(...runs.map((r) => r.wins));
  return (
    <section className="hm-track" aria-labelledby="hm-runs">
      <div className="hm-band">
        <header className="hm-head"><div><h2 id="hm-runs">On a run</h2><p>Games won in a row, one stride each.{failed.length ? ` Missing ${failed.join(', ')}, which ESPN didn’t answer for.` : ''}</p></div></header>
        <ol className="hm-lanes">
          {runs.map((r) => (
            <li key={`${r.league}-${r.team.id}`} style={{ '--wins': r.wins, '--longest': longest } as CSSProperties}>
              <Link href={teamHref(r.sport, r.league, r.team.id)} aria-label={`${[r.team.name, leagueOf(r.sport, r.leagueName), r.record].filter(Boolean).join(', ')}: ${r.wins} wins in a row`}>
                <span className="hm-runner"><strong>{r.team.name}</strong><span>{[leagueOf(r.sport, r.leagueName), r.record].filter(Boolean).join(', ')}</span></span>
                <span className="hm-lane"><span className="hm-strides" aria-hidden /><span className="hm-crest" aria-hidden><Logo side={{ logo: r.team.logo, abbrev: r.team.abbrev }} size={34} /></span><b>{r.wins}</b></span>
              </Link>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Fixture({ event }: { event: SportEvent }) {
  return (
    <li data-sport={event.sport}>
      <Link href={gameHref(event)} aria-label={`${matchName(event)}, ${leagueOf(event.sport, event.leagueName)}`}>
        <span className="hm-fix-when"><SportIcon sport={event.sport} size={16} />{event.timeTbd ? 'Time to be set' : clockTime(event.start)}</span>
        {sidesOf(event).map((k) => <span key={k} className="hm-fix-side"><Logo side={event[k]} size={26} /><span>{event[k].short}</span></span>)}
        <span className="sb-muted text-sm">{[leagueOf(event.sport, event.leagueName), event.broadcast].filter(Boolean).join(', ')}</span>
      </Link>
    </li>
  );
}

function Week({ week, failed }: { week: NonNullable<FrontPageResult['week']>; failed: string[] }) {
  const tomorrow = shiftDay(todayLocal(), 1);
  return (
    <section className="hm-band" aria-labelledby="hm-week">
      <header className="hm-head"><div><h2 id="hm-week">The week ahead</h2><p className="sb-muted">The best-matched game in each league, going by both teams’ records.{failed.length ? ` Missing ${failed.join(', ')}, which ESPN didn’t fully answer for.` : ''}</p></div></header>
      <ol className="hm-week">
        {week.days.map((d) => {
          const [weekday, rest] = boardDay(d.date).split(/,\s*(.+)/);
          return (
            <li key={d.date} data-empty={!d.events.length || undefined}>
              <h3>{d.date === tomorrow ? 'Tomorrow' : weekday}<span>{rest}</span></h3>
              {d.events.length ? <ul>{d.events.map((e) => <Fixture key={`${e.league}-${e.id}`} event={e} />)}</ul> : <p className="sb-muted">No games</p>}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function PickemSlip() {
  return (
    <section className="hm-slip" aria-labelledby="hm-picks">
      <div className="hm-band">
        <h2 id="hm-picks">Call it before it starts</h2>
        <p>Pick winners of real games, keep one record across every sport, and play in a group with friends. It’s free, and nothing is ever staked.</p>
        <Link href="/lenses/sports?view=picks" className="hm-slip-go">Make your picks</Link>
      </div>
    </section>
  );
}

/** The page ends on the whole of the lens: every sport and every league, one press away. */
function Index() {
  return (
    <nav aria-label="Every sport and league" className="hm-band hm-index">
      {SPORT_INFO.map((s) => (
        <div key={s.id} data-sport={s.id}>
          <Link href={`/lenses/sports/${s.id}`} className="hm-index-sport">{s.name}</Link>
          <ul>{s.leagues.map((l) => <li key={l.id}><Link href={`/lenses/sports/${s.id}?league=${l.id}`}>{leagueLabel(s, l)}</Link></li>)}</ul>
        </div>
      ))}
    </nav>
  );
}

export function Front() {
  const board = useFront();
  const d = board.data;
  const missing = d ? [!d.stories && 'stories', !d.runs && 'winning streaks', !d.week && 'the week ahead'].filter(Boolean) : [];
  const failed = (part: string) => d?.failed.filter((f) => f.part === part).map((f) => leagueOf(f.sport || '', f.name)) || [];
  return (
    <>
      {board.loading && <div className="hm-band hm-wait" role="status"><span className="sr-only">Loading stories</span><i /><i /><i /></div>}
      {(board.error && !d || missing.length > 0) && (
        <p role="status" className="hm-band sb-warn">{d ? `ESPN didn’t answer for ${missing.join(' or ')}.` : 'Stories and the week ahead didn’t load.'} <button type="button" className="sb-open" onClick={board.refresh}>Try again</button></p>
      )}
      {!!d?.stories?.length && <Stories stories={d.stories} />}
      {!!d?.runs?.length && <Runs runs={d.runs} failed={failed('runs')} />}
      {d?.week && <Week week={d.week} failed={failed('week')} />}
      <PickemSlip />
      <Index />
    </>
  );
}
