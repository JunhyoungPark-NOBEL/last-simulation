import { GRADE_RANK } from './types';
import type { Content, Grade, Verdict, World } from './types';
import { T } from './tuning';
import { alive, clamp, ix } from './util';

/**
 * 결과 판정. 멸종은 이분법이 아니다.
 *  D 억제 / C 대재앙(사망 10% 이상) / B 문명 붕괴(권역 75% 이상 붕괴)
 *  A 회복 불능 붕괴(생존 1% 미만 + 회복 가능성 낮음) / S 멸종(존속 가능한 집단 없음)
 *  S′(영구 종속)는 인공지능 계열 전용이며 2단계에서 추가한다.
 */
export function judge(w: World, c: Content): Verdict {
  const x = ix(c);
  const origin = x.origin.get(w.cfg.originId);
  const prep = c.preps[w.cfg.prep];

  let aliveRegions = 0;
  let dead = 0;
  let collapsed = 0;
  let bestCiv = 0;
  let viableRegion = false;
  for (const r of w.regions) {
    const a = alive(r);
    aliveRegions += a;
    dead += r.deadDisease + r.deadCollapse;
    if (r.collapsed) collapsed++;
    if (a >= T.mvp) {
      viableRegion = true;
      if (r.civ > bestCiv) bestCiv = r.civ;
    }
  }

  let aliveRefuges = 0;
  let viableRefuges = 0;
  let knowledge = 0;
  for (let i = 0; i < w.refuges.length; i++) {
    const f = w.refuges[i];
    const d = c.refuges[i];
    aliveRefuges += f.pop;
    if (f.pop >= T.mvp) viableRefuges++;
    if (d.knowledge && f.pop >= d.pop * 0.5) knowledge++;
  }

  const pop0 = w.stats.pop0 + w.stats.refugePop0;
  const aliveFrac = (aliveRegions + aliveRefuges) / pop0;
  const deadFrac = dead / w.stats.pop0;
  const collapsedFrac = collapsed / w.regions.length;
  const recoverability = clamp((bestCiv / 100) * 1.2 + Math.min(0.45, knowledge * 0.15), 0, 1);

  let grade: Grade = 'D';
  if (!viableRegion && viableRefuges === 0) grade = 'S';
  else if (aliveFrac < 0.01 && recoverability < 0.5) grade = 'A';
  else if (collapsedFrac >= 0.75) grade = 'B';
  else if (deadFrac >= 0.1) grade = 'C';

  const goal: Grade = origin ? origin.goal : 'C';
  const cap: Grade = origin ? origin.cap : 'S';
  const overCap = GRADE_RANK[grade] > GRADE_RANK[cap];

  let base = T.score[grade];
  if (grade === 'D' && deadFrac >= 0.01) base = 20;
  // 계열의 현실 상한을 넘긴 결과는 '공상'으로 본다
  const plausibility = (clamp(w.plausibility, 0, 100) / 100) * (overCap ? 0.5 : 1);
  const hidden = w.alertAt[2] >= 0 ? w.alertAt[2] : w.tick;
  const stealth = 0.5 * clamp(hidden / 365, 0, 1);
  const score = Math.round(base * plausibility * (1 + stealth) * prep.rewardMult);

  return {
    grade,
    goal,
    cap,
    achieved: GRADE_RANK[grade] >= GRADE_RANK[goal],
    overCap,
    score,
    parts: { base, plausibility, stealth, prep: prep.rewardMult },
    deadFrac,
    aliveFrac,
    collapsedFrac,
    recoverability,
    viableRefuges,
    reason: w.ended ? w.ended.reason : 'running',
    tick: w.tick,
  };
}
