import { content } from '@lr/content';
import { BT, CARDS, RESEARCH, ST, botCampaign, botFight, createCrisis, createEarth, risk } from '@lr/survival';
import type { ClassId, Knowledge } from '@lr/survival';

/**
 * 살아남기 모드의 밸런스 표. 봇이 여러 시드로 끝까지 가 본다.
 *   npx tsx packages/balance/src/survival.ts --seeds 30
 */
const arg = (name: string, d: number): number => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : d;
};
const seeds = arg('seeds', 30);

const discs = [...new Set(RESEARCH.map((r) => r.need.disc).filter((x): x is string => !!x))];
const nodes = [...new Set([...CARDS.map((k) => k.node), ...RESEARCH.map((r) => r.need.node).filter((x): x is string => !!x)])];

const KNOW: Record<string, Knowledge> = {
  '리허설 없음': { found: [], nodes: [], runs: 0 },
  '리허설 조금': { found: discs.filter((_, i) => i % 3 === 0), nodes: ['O1', 'S1', 'C1', 'S3'], runs: 3 },
  '리허설 절반': { found: discs.filter((_, i) => i % 2 === 0), nodes: nodes.filter((_, i) => i % 2 === 0), runs: 8 },
  '리허설 전부': { found: discs, nodes, runs: 20 },
};

const frac = (x: number): string => (x <= 0 ? '0' : `1/${Math.round(1 / x).toLocaleString('en-US')}`);

console.log(`시작 세기 멸망 확률: ${frac(createEarth(content, 1, KNOW['리허설 없음']).risk0)}  (목표 1/6 안팎)`);
console.log(`목표: ${ST.endYear}년까지 살아남고 ${frac(ST.goal.safe)} 미만\n`);
console.log('지식'.padEnd(10), '안전', '위태', '버팀', '멸망', ' 최종 위험(중앙)', ' 위기', '완벽/억제/피해/참사', ' 시설', '연구', '최고Lv');

for (const [name, k] of Object.entries(KNOW)) {
  const ends: Record<string, number> = { safe: 0, fragile: 0, survived: 0, extinct: 0 };
  const finals: number[] = [];
  let crises = 0;
  const out = [0, 0, 0, 0];
  let fac = 0;
  let res = 0;
  let lvl = 0;
  for (let s = 1; s <= seeds; s++) {
    const e = botCampaign(createEarth(content, s, k), content);
    ends[e.ending ?? 'survived']++;
    if (e.ending !== 'extinct') finals.push(risk(e, content).century);
    crises += e.stats.crises;
    out[0] += e.stats.perfect;
    out[1] += e.stats.held;
    out[2] += e.stats.hurt;
    out[3] += e.stats.disaster;
    fac += e.regions.reduce((n, r) => n + r.fac.length, 0);
    res += e.research.length;
    lvl += Math.max(...e.guardians.map((g) => g.level));
  }
  finals.sort((a, b) => a - b);
  const med = finals.length ? finals[Math.floor(finals.length / 2)] : 1;
  const pc = (n: number): string => `${Math.round((n / seeds) * 100)}%`.padStart(4);
  console.log(
    name.padEnd(10),
    pc(ends.safe),
    pc(ends.fragile),
    pc(ends.survived),
    pc(ends.extinct),
    frac(med).padStart(14),
    (crises / seeds).toFixed(1).padStart(6),
    out.map((n) => (n / seeds).toFixed(1)).join('/').padStart(18),
    (fac / seeds).toFixed(0).padStart(5),
    (res / seeds).toFixed(0).padStart(4),
    (lvl / seeds).toFixed(1).padStart(6),
  );
}

// 조우만 따로: 처음 세 사람(레벨 1, 시설 없음)이 단계별 위기를 얼마나 막는가
console.log('\n조우 (처음 세 사람, 대비 없음) — 단계별 결과');
for (const tier of [1, 2, 3] as const) {
  for (const [name, k] of [
    ['카드 가려짐', KNOW['리허설 없음']],
    ['카드 보임', KNOW['리허설 전부']],
  ] as const) {
    const tally: Record<string, number> = { perfect: 0, held: 0, hurt: 0, disaster: 0 };
    let rounds = 0;
    for (let s = 1; s <= seeds; s++) {
      const e = createEarth(content, s, k);
      e.stats.crises = 1;
      e.year = tier === 1 ? 2034 : tier === 2 ? 2042 : 2055;
      let cr = createCrisis(e, content);
      for (let guard = 0; guard < 50 && cr.tier !== tier; guard++) cr = createCrisis(e, content);
      const team: ClassId[] = ['epi', 'comm', 'rescue'];
      cr.team = team;
      cr.stage = 'fight';
      botFight(e, content);
      tally[cr.outcome ?? 'disaster']++;
      rounds += cr.round;
    }
    console.log(
      `  ${tier}단계 · ${name}`.padEnd(18),
      Object.entries(tally)
        .map(([o, n]) => `${o} ${Math.round((n / seeds) * 100)}%`)
        .join('  '),
      ` 평균 ${(rounds / seeds).toFixed(1)}라운드 (최대 ${BT.rounds})`,
    );
  }
}
