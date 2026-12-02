import type { Content } from '@lr/sim-core';
import { cardAt, cardDef, concludeCrisis, countered, endRound, incoming, setTeam, suggestTeam, usable, useSkill } from './battle';
import { CLASSES, FACILITIES, LAYERS, RESEARCH } from './data';
import { ST, build, buildGain, canBuild, canRecruit, canResearch, doResearch, facilityCount, layers, nextYear, recruit, slots, train } from './earth';
import type { Earth, Family, Layer } from './types';
import { passYear } from './year';

/**
 * 헤드리스 봇. 밸런스 확인과 테스트에 쓴다 (화면은 쓰지 않는다).
 * 사람보다 서툴지만 규칙은 지킨다: 층을 고르게 쌓고, 위기에서는 막을 것을 막고 남는 힘으로 해결을 민다.
 */

/** 층 점수가 g 만큼 오를 때 그 층이 맡은 확률이 얼마나 줄어드는가 (로그 비) */
function worth(e: Earth, c: Content, layer: Layer, g: number): number {
  const L = layers(e, c)[layer];
  const cut = layer === 'resil' ? ST.risk.cutExt : ST.risk.cut;
  const f = (pts: number): number => 1 - cut * (1 - Math.exp(-pts / ST.layerScale));
  return Math.log(f(L.pts) / f(L.pts + g));
}

export function botPlan(e: Earth, c: Content): void {
  for (let guard = 0; guard < 12 && e.phase === 'plan' && e.actions > 0; guard++) {
    // 과학 수입을 먼저 마련한다
    if (facilityCount(e, 'campus') < 3 && e.year < 2040) {
      const spot = c.regions
        .map((r, i) => ({ i, s: r.science }))
        .filter((x) => !canBuild(e, c, x.i, 'campus'))
        .sort((a, b) => b.s - a.s)[0];
      if (spot && build(e, c, spot.i, 'campus')) continue;
    }
    // 신뢰가 흔들리면 기념비와 소통 센터
    if (e.trust < 45) {
      const id = facilityCount(e, 'memorial') < 3 ? 'memorial' : facilityCount(e, 'comms') < 4 ? 'comms' : '';
      const spot = id ? c.regions.findIndex((_, i) => !canBuild(e, c, i, id)) : -1;
      if (id && spot >= 0 && build(e, c, spot, id)) continue;
    }

    let best: { score: number; run: () => boolean } | null = null;
    const offer = (score: number, run: () => boolean): void => {
      if (!best || score > best.score) best = { score, run };
    };
    for (const r of RESEARCH) {
      if (canResearch(e, r.id)) continue;
      offer(worth(e, c, r.layer, r.pts) * 1.1, () => doResearch(e, r.id));
    }
    for (const f of FACILITIES) {
      if (!f.layer) continue;
      for (let i = 0; i < c.regions.length; i++) {
        if (canBuild(e, c, i, f.id)) continue;
        if (e.regions[i].fac.length >= slots(c.regions[i])) continue;
        const g = buildGain(e, c, i, f.id);
        offer(worth(e, c, f.layer, g), () => build(e, c, i, f.id));
      }
    }
    if (best) {
      if ((best as { run: () => boolean }).run()) continue;
    }
    // 더 살 것이 없으면 사람을 키운다
    const hire = CLASSES.find((k) => !canRecruit(e, k.id));
    if (hire && e.guardians.length < 5 && e.budget >= ST.recruitCost + 6 && recruit(e, hire.id)) continue;
    const low = [...e.guardians].sort((a, b) => a.level - b.level)[0];
    if (low && train(e, low.cls)) continue;
    break;
  }
}

function tryFamily(e: Earth, family: Family, maxAp = 2): boolean {
  const opts = usable(e, family)
    .filter((o) => o.skill.ap <= maxAp)
    .sort((a, b) => b.skill.power / b.skill.ap - a.skill.power / a.skill.ap);
  return opts.length > 0 && useSkill(e, opts[0].cls, opts[0].skill.id);
}

export function botFight(e: Earth, c: Content): void {
  const cr = e.crisis;
  if (!cr) return;
  if (cr.stage === 'team') setTeam(e, suggestTeam(e));
  for (let guard = 0; guard < 40 && cr.stage === 'fight'; guard++) {
    for (let step = 0; step < 6 && cr.stage === 'fight' && cr.ap > 0; step++) {
      const k = cardAt(cr, cr.round);
      const def = k ? cardDef(k) : null;
      const danger = cr.momentum + incoming(cr).gain >= 88;
      if (danger && tryFamily(e, 'contain')) continue;
      // 가려진 전개는 먼저 밝힌다
      if (k && !k.open && cr.ap >= 3 && def?.special && tryFamily(e, 'detect', 1)) continue;
      // 보이는 전개의 특수 효과는 맞는 계통으로 막는다
      if (k && k.open && def && def.counter && def.special && !countered(cr) && tryFamily(e, def.counter)) continue;
      if (!danger && tryFamily(e, 'push')) continue;
      if (incoming(cr).gain > 0 && tryFamily(e, 'contain')) continue;
      if (cr.damage > 6 && tryFamily(e, 'relieve')) continue;
      if (cr.coop < 80 && tryFamily(e, 'persuade')) continue;
      if (tryFamily(e, 'contain') || tryFamily(e, 'relieve') || tryFamily(e, 'persuade')) continue;
      break;
    }
    if (cr.stage === 'fight') endRound(e);
  }
  concludeCrisis(e, c);
}

/** 봇이 한 해를 통째로 보낸다. */
export function botYear(e: Earth, c: Content): void {
  if (e.phase === 'plan') {
    botPlan(e, c);
    passYear(e, c);
  }
  if (e.phase === 'crisis') botFight(e, c);
  if (e.phase === 'report') nextYear(e, c);
}

/** 봇이 끝까지 간다. */
export function botCampaign(e: Earth, c: Content): Earth {
  for (let guard = 0; guard < 200 && e.phase !== 'ended'; guard++) botYear(e, c);
  return e;
}

export { LAYERS };
