/**
 * 압축 밸런스 표: 조정 반복용. 발원 × 준비도 한 줄에 봇 셋의 결과를 나란히 찍는다.
 *
 *   npm run balance:quick                시드 4개
 *   npm run balance:quick -- --seeds 8
 *
 * 칸 읽는 법:  등급분포  사망%/붕괴권역%  ◆통찰  종료일
 */
import { GRADE_RANK } from '@lr/sim-core';
import type { Grade, PrepId } from '@lr/sim-core';
import { content, PREP_ORDER } from '@lr/content';
import { BOTS, runBot } from './bots';

const TARGET: Record<PrepId, number> = { complacent: 0.8, current: 0.55, awakened: 0.3, fortress: 0.1 };

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : fallback;
}

const seeds = Number(arg('seeds', '4'));
const onlyOrigin = arg('origin', '');
const mean = (xs: number[]): number => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);
const t0 = Date.now();

const byPrep: Record<string, { ok: number; n: number; best: number; cells: number }> = {};
console.log(`시드 ${seeds}개/칸 — 봇: ${BOTS.map((b) => b.name).join(' | ')}`);
for (const origin of content.bio.origins) {
  if (onlyOrigin && origin.id !== onlyOrigin) continue;
  for (const prep of PREP_ORDER) {
    const parts: string[] = [];
    let bestRate = 0;
    for (const bot of BOTS) {
      const hist: Record<Grade, number> = { D: 0, C: 0, B: 0, A: 0, S: 0 };
      const dead: number[] = [];
      const coll: number[] = [];
      const ins: number[] = [];
      const ticks: number[] = [];
      let ok = 0;
      for (let s = 0; s < seeds; s++) {
        const r = runBot(content, bot, { seed: 1000 + s * 7919, prep, originId: origin.id });
        hist[r.verdict.grade]++;
        if (GRADE_RANK[r.verdict.grade] >= GRADE_RANK[origin.goal]) ok++;
        dead.push(r.verdict.deadFrac);
        coll.push(r.verdict.collapsedFrac);
        ins.push(r.world.insightEarned);
        ticks.push(r.verdict.tick);
      }
      const h = (Object.keys(hist) as Grade[]).filter((g) => hist[g] > 0).map((g) => `${g}${hist[g]}`).join('');
      parts.push(
        `${h.padEnd(8)} ${String(Math.round(mean(dead) * 100)).padStart(2)}/${String(Math.round(mean(coll) * 100)).padStart(3)} ◆${String(Math.round(mean(ins))).padStart(3)} ${String(Math.round(mean(ticks))).padStart(4)}`,
      );
      const agg = (byPrep[prep] ??= { ok: 0, n: 0, best: 0, cells: 0 });
      agg.ok += ok;
      agg.n += seeds;
      bestRate = Math.max(bestRate, ok / seeds);
    }
    byPrep[prep].best += bestRate;
    byPrep[prep].cells++;
    console.log(`${origin.id}(${origin.goal}) ${prep.padEnd(10)} | ${parts.join(' | ')}`);
  }
}
console.log('\n준비도별 목표 달성률 — 전체 봇 평균 / 가장 잘한 봇 기준 / 목표');
for (const prep of PREP_ORDER) {
  const a = byPrep[prep];
  if (!a) continue;
  console.log(
    `  ${content.preps[prep].name.padEnd(8)} ${String(Math.round((a.ok / a.n) * 100)).padStart(3)}% / ${String(Math.round((a.best / a.cells) * 100)).padStart(3)}% / ${Math.round(TARGET[prep] * 100)}%`,
  );
}
console.log(`소요 ${((Date.now() - t0) / 1000).toFixed(1)}초`);
