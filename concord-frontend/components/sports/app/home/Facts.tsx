'use client';

/** Under the picture: what you'd ask about this game, which is a different question in every sport. */

import type { ReactNode } from 'react';
import { sidesOf, type SideKey } from '../shared/game-parts';
import { Bases, Pitchers } from '../sports/baseball/BaseballRow';
import type { BaseballEvent } from '../sports/baseball/types';
import type { BasketballEvent } from '../sports/basketball/types';
import { Field } from '../sports/football/Field';
import type { FootballEvent } from '../sports/football/types';
import type { GolfEvent } from '../sports/golf/types';
import type { HockeyEvent } from '../sports/hockey/types';
import { byScorer } from '../sports/soccer/SoccerRow';
import { Card } from '../sports/soccer/marks';
import type { SoccerEvent } from '../sports/soccer/types';
import { MatchCard } from '../sports/tennis/Match';
import type { TennisEvent } from '../sports/tennis/types';
import type { SportEvent } from '../types';
import { featured } from './Gear';

const begun = (e: SportEvent) => e.state === 'live' || e.state === 'final';

/** The score by period. The totals are already in big figures above it. */
function ByPeriod({ event, what, periods, away, home, now, more }: { event: SportEvent; what: string; periods: string[]; away: (number | null)[]; home: (number | null)[]; now?: number | null; more?: { name: string; short: string; away: number | null; home: number | null }[] }) {
  const rows = { away, home };
  return (
    <div className="sb-scroll">
      <table className="hm-periods sb-num">
        <caption className="sr-only">{what}</caption>
        <thead><tr><td />{periods.map((p, i) => <th key={p} scope="col" data-now={now === i + 1 || undefined}>{p}</th>)}{more?.map((m) => <th key={m.name} scope="col"><abbr title={m.name}>{m.short}</abbr></th>)}</tr></thead>
        <tbody>{(['away', 'home'] as const).map((k) => <tr key={k}><th scope="row">{event[k].abbrev || event[k].short}</th>{periods.map((p, i) => <td key={p} data-now={now === i + 1 || undefined}>{rows[k][i] ?? ''}</td>)}{more?.map((m) => <td key={m.name}>{m[k]}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

const Lines = ({ children }: { children: ReactNode }) => <p className="hm-lines">{children}</p>;

function Basketball({ event: e }: { event: BasketballEvent }) {
  return begun(e) && e.detail?.periods.length ? <ByPeriod event={e} what="Points by period" {...e.detail} /> : null;
}

const KIND = { passing: 'Passing', rushing: 'Rushing', receiving: 'Receiving' } as const;
function Football({ event: e }: { event: FootballEvent }) {
  const d = e.detail;
  // Each side's best player is named above already.
  const named = [e.away.star?.name, e.home.star?.name];
  // While the field is showing, it says more than another leader would.
  const rest = d?.situation ? [] : (['passing', 'rushing', 'receiving'] as const).flatMap((k) => d?.leaders.find((l) => l.kind === k) || []).filter((l) => !named.includes(l.name));
  return (
    <>
      {begun(e) && d?.periods.length ? <ByPeriod event={e} what="Points by quarter" {...d} /> : null}
      <Field event={e} />
      {rest.length > 0 && <Lines>{rest.map((l) => <span key={l.kind}><b>{KIND[l.kind]}{begun(e) ? '' : ' this season'}</b> {l.name}{l.side && ` (${e[l.side].abbrev})`} {l.line}</span>)}</Lines>}
    </>
  );
}

function Baseball({ event: e }: { event: BaseballEvent }) {
  const d = e.detail;
  return (
    <>
      {begun(e) && d && <ByPeriod event={e} what="Runs by inning, then hits and errors" periods={Array.from({ length: d.innings }, (_, i) => String(i + 1))} away={d.away.innings} home={d.home.innings} now={e.state === 'live' ? d.inning : null} more={[{ name: 'Hits', short: 'H', away: d.away.hits, home: d.home.hits }, { name: 'Errors', short: 'E', away: d.away.errors, home: d.home.errors }]} />}
      {d?.situation && <Bases s={d.situation} />}
      <Lines><Pitchers event={e} /></Lines>
    </>
  );
}

const ROLE = { expected: 'Expected in goal', confirmed: 'In goal', won: 'In goal, won', lost: 'In goal, lost' } as const;
function Hockey({ event: e }: { event: HockeyEvent }) {
  const { shots, goalies, periods } = e.detail || {};
  const all = shots ? shots.away + shots.home : 0;
  return (
    <>
      {begun(e) && periods?.length ? <ByPeriod event={e} what="Goals by period" {...e.detail!} /> : null}
      {shots && all > 0 && (
        <div className="hm-shots">
          <p><span className="sb-num">{shots.away}</span><b>Shots</b><span className="sb-num">{shots.home}</span></p>
          <div aria-hidden><i style={{ flexGrow: shots.away }} /><i style={{ flexGrow: shots.home }} /></div>
        </div>
      )}
      {(goalies?.away || goalies?.home) && <div className="hm-both">{(['away', 'home'] as const).map((k) => { const g = goalies[k]; return <p key={k}>{g && <><b>{g.name}</b><span className="sb-muted">{ROLE[g.role]}{g.line && `, ${g.line}`}</span></>}</p>; })}</div>}
    </>
  );
}

function Soccer({ event: e }: { event: SoccerEvent }) {
  const d = e.detail;
  if (!d?.goals.length && !d?.reds.length && !d?.shootout) return null;
  const side = (k: SideKey) => (
    <ul key={k}>
      {byScorer(d.goals.filter((g) => g.side === k)).map((g) => <li key={g.name}><b>{g.name}</b> <span className="sb-muted">{g.times}</span></li>)}
      {d.reds.filter((r) => r.side === k && r.name).map((r) => <li key={`red-${r.name}`}><Card kind="red" /> {r.name} <span className="sb-muted">{r.minute}</span></li>)}
      {d.shootout && <li className="sb-muted">{d.shootout[k]} in the shootout</li>}
    </ul>
  );
  return <div className="hm-both">{sidesOf(e).map(side)}</div>;
}

function Tennis({ event: e }: { event: TennisEvent }) {
  const m = featured(e.detail.matches);
  if (!m) return null;
  return <><MatchCard match={m} sport={e.sport} league={e.league} showRound />{e.detail.matches.length > 1 && <p className="sb-muted text-sm">One of {e.detail.matches.length} matches that day</p>}</>;
}

function Golf({ event: e }: { event: GolfEvent }) {
  const d = e.detail, c = d.courses[0], lead = d.players[0];
  const facts = [
    e.state === 'live' && d.round ? ['Round', `${d.round} of ${d.rounds}`] : null, lead?.thru && e.state === 'live' ? ['Leader has played', `${lead.thru} holes`] : null,
    c ? ['Course', [c.name !== e.venue && c.name, c.par && `Par ${c.par}`, c.yards && `${new Intl.NumberFormat('en-US').format(c.yards)} yards`].filter(Boolean).join(', ')] : null,
    d.purse ? ['Purse', d.purse] : null, d.defending ? ['Defending champion', d.defending] : null,
  ].filter((x): x is [string, string] => !!x);
  return facts.length ? <dl className="hm-facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl> : null;
}

const FACTS: Record<string, (p: { event: never }) => ReactNode> = { basketball: Basketball, football: Football, baseball: Baseball, hockey: Hockey, soccer: Soccer, tennis: Tennis, golf: Golf };
export function Facts({ event }: { event: SportEvent }) {
  const Sport = FACTS[event.sport] as ((p: { event: SportEvent }) => ReactNode) | undefined;
  return Sport ? <Sport event={event} /> : null;
}
