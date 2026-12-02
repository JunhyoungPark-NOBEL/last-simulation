import type { Content } from '@lr/sim-core';
import { createCrisis } from './battle';
import { closeYear, pickRegion, rollYear } from './earth';
import type { YearEvent } from './earth';
import type { Earth } from './types';

/**
 * 한 해를 보낸다.
 * 조용했거나 일찍 막았으면 바로 보고서로 가고, 위기로 번졌으면 조우가 열린다 (phase = 'crisis').
 */
export function passYear(e: Earth, c: Content): YearEvent {
  if (e.phase !== 'plan') return 'quiet';
  const ev = rollYear(e, c);
  if (ev === 'crisis') {
    createCrisis(e, c);
    return ev;
  }
  let region = '';
  if (ev === 'blocked') {
    e.stats.blocked++;
    region = c.regions[pickRegion(e, c, (r) => 0.2 + r.hub)].id;
  }
  closeYear(e, c, ev, { region });
  return ev;
}
