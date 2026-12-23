'use client';

import { useSearchParams } from 'next/navigation';
import { SectionBar } from '../shell/SportBar';
import { PicksHome } from '../picks/PicksHome';
import { AllScoresView } from './AllScoresView';
import { Front } from './Front';
import { MoreView } from './MoreView';
import { Display } from './Display';
import { WhatsOn } from './WhatsOn';
import { YourTeams } from './YourTeams';
import './home.css';

const TABS = [
  { id: 'today', label: 'Today', href: '/lenses/sports' },
  { id: 'scores', label: 'All scores', href: '/lenses/sports?view=scores' },
  { id: 'picks', label: 'Pick’em', href: '/lenses/sports?view=picks' },
  { id: 'more', label: 'More', href: '/lenses/sports?view=more' },
];

export function SportsHome() {
  const view = useSearchParams()?.get('view');
  const active = TABS.find((t) => t.id === view)?.id || 'today';
  const tabs = TABS.map((t) => ({ ...t, on: t.id === active }));
  if (active === 'today') return <div className="hm"><Display tabs={tabs} /><YourTeams /><WhatsOn /><Front /></div>;
  return (
    <div>
      <SectionBar label="Sports home" items={tabs} />
      {active === 'scores' && <AllScoresView />}
      {active === 'picks' && <PicksHome />}
      {active === 'more' && <MoreView />}
    </div>
  );
}
