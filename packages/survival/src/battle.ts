import { nextFloat } from '@lr/sim-core';
import type { Content } from '@lr/sim-core';
import { CARD, CARDS, CLASS } from './data';
import { ST, closeYear, gainXp, guardian, perks, pickRegion, risk, statOf } from './earth';
import type { BattleCard, CardDef, ClassId, Crisis, Earth, Family, Grade, Guardian, Outcome, ScenarioId, SkillDef } from './types';

/**
 * 위기 조우 (턴제).
 * 대응팀 셋이 라운드마다 행동력 4를 나눠 기술을 쓰고, 위기는 라운드마다 전개 카드 한 장을 낸다.
 * 한 사람이 여러 번 움직여도 되지만 같은 기술은 한 라운드에 한 번뿐이고, 쓸수록 그 사람이 지친다.
 * 전개 카드는 멸망 설계의 특성 그 자체다 — 리허설에서 써 본 특성은 처음부터 보이고, 아니면 가려져 있다.
 */

export const BT = {
  ap: 4,
  team: 3,
  rounds: 10,
  /** 국면별 전개 장 수 (발원·확대·경주) */
  phases: [3, 4, 3],
  goal: [100, 125, 150],
  pushMult: [1.45, 1.85, 2.3],
  damageMult: [1, 1.1, 1.2],
  /** 가려진 전개는 기세가 더 오른다 */
  hidden: 1.25,
  momentum0: 30,
  /** 라운드가 끝날 때 기세의 이만큼이 피해로 쌓인다 */
  bleed: 0.11,
  perfect: 15,
  held: 40,
} as const;

const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

function shuffle<T>(e: Earth, xs: T[]): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(nextFloat(e) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function pickScenario(e: Earth, first: boolean): ScenarioId {
  if (first) return 'natural';
  const eng = 0.1 + 0.02 * (e.year - ST.startYear);
  const x = nextFloat(e) * (0.55 + 0.25 + eng);
  return x < 0.55 ? 'natural' : x < 0.8 ? 'leak' : 'engineered';
}

function pickTier(e: Earth, first: boolean): 1 | 2 | 3 {
  const x = nextFloat(e);
  if (first || e.year < 2038) return 1;
  if (e.year < 2048) return x < 0.3 ? 1 : 2;
  return x < 0.35 ? 2 : 3;
}

/** 위기를 만든다. 대응팀을 고르는 단계에서 멈춘다. */
export function createCrisis(e: Earth, c: Content): Crisis {
  const first = e.stats.crises === 0;
  const scenario = pickScenario(e, first);
  const tier = pickTier(e, first);
  const origin = pickRegion(e, c, (r) =>
    scenario === 'natural'
      ? (r.climate === 'tropical' ? 2 : 1) * (r.income === 'low' ? 2 : r.income === 'mid' ? 1.3 : 1)
      : scenario === 'leak'
        ? r.science * r.science + 0.05
        : r.hub + 0.1,
  );
  const oid = c.regions[origin].id;
  const near = c.links
    .filter((l) => l.a === oid || l.b === oid)
    .sort((a, b) => b.w - a.w)
    .map((l) => (l.a === oid ? l.b : l.a));
  const regions = [oid, ...near.filter((id, i) => near.indexOf(id) === i).slice(0, 2)];

  const deck: BattleCard[] = [];
  for (let ph = 1; ph <= 3; ph++) {
    const pool = shuffle(
      e,
      CARDS.filter((k) => k.phase === ph && (!k.only || k.only === scenario)),
    );
    for (const k of pool.slice(0, BT.phases[ph - 1])) deck.push({ node: k.node, open: e.known.nodes.includes(k.node) });
  }

  const P = perks(e);
  const L = risk(e, c).layers;
  const cr: Crisis = {
    scenario,
    tier,
    regions,
    stage: 'team',
    team: [],
    round: 1,
    maxRounds: BT.rounds,
    momentum: Math.max(8, BT.momentum0 - P.calmStart - 10 * L.detect.level),
    damage: 0,
    coop: clamp(25 + e.trust * 0.45 + P.coop, 10, 95),
    project: 0,
    goal: BT.goal[tier - 1],
    deck,
    ap: BT.ap,
    block: 0,
    weaken: 0,
    used: [],
    families: [],
    shield: false,
    surge: 0,
    tired: 0,
    bonus: { push: P.push, contain: P.contain, antiDrift: P.antiDrift },
    log: [],
    outcome: null,
    grade: null,
  };
  e.crisis = cr;
  e.phase = 'crisis';
  return cr;
}

/** 지금 조우에 나설 수 있는 수호자 (소진되지 않은 사람) */
export function eligible(e: Earth): ClassId[] {
  const ok = e.guardians.filter((g) => g.stress < 100).map((g) => g.cls);
  if (ok.length > 0) return ok;
  // 모두 소진됐어도 누군가는 나서야 한다
  for (const g of e.guardians) g.stress = 90;
  return e.guardians.map((g) => g.cls);
}

/** 권하는 대응팀: 돌파를 가진 사람을 꼭 넣고, 나머지는 덜 지친 순서로 */
export function suggestTeam(e: Earth): ClassId[] {
  const pool = eligible(e)
    .map((cls) => guardian(e, cls)!)
    .sort((a, b) => a.stress - b.stress || b.level - a.level);
  const pusher = pool.find((g) => CLASS[g.cls].skills.some((s) => s.family === 'push'));
  const team: ClassId[] = pusher ? [pusher.cls] : [];
  for (const g of pool) {
    if (team.length >= BT.team) break;
    if (!team.includes(g.cls)) team.push(g.cls);
  }
  return team;
}

export function setTeam(e: Earth, team: ClassId[]): boolean {
  const cr = e.crisis;
  if (!cr || cr.stage !== 'team') return false;
  const ok = eligible(e);
  const picked = team.filter((cls, i) => ok.includes(cls) && team.indexOf(cls) === i).slice(0, BT.team);
  if (picked.length === 0) return false;
  cr.team = picked;
  cr.stage = 'fight';
  for (const cls of picked) guardian(e, cls)!.battles++;
  return true;
}

export const cardAt = (cr: Crisis, round: number): BattleCard | undefined => cr.deck[round - 1];
export const cardDef = (k: BattleCard): CardDef => CARD[k.node];

/** 지금 국면 (1 발원 · 2 확대 · 3 경주) */
export function phaseOf(cr: Crisis): 1 | 2 | 3 {
  const k = cardAt(cr, cr.round);
  return k ? cardDef(k).phase : 3;
}

export function skillOf(cls: ClassId, id: string): SkillDef | undefined {
  return CLASS[cls].skills.find((s) => s.id === id);
}

/** 기술의 기본 크기 (능력치 반영) */
function magnitude(e: Earth, cls: ClassId, s: SkillDef): number {
  const g = guardian(e, cls);
  return g ? s.power * (0.6 + 0.07 * statOf(g, s.stat)) : 0;
}

/** 지금 쓰면 얼마나 듣는가 (화면의 미리 보기와 실제 효과가 같은 식을 쓴다) */
export function skillValue(e: Earth, cls: ClassId, s: SkillDef): number {
  const cr = e.crisis;
  const v = magnitude(e, cls, s);
  if (!cr) return v;
  if (s.family === 'contain') return v * (0.5 + cr.coop / 100) * (1 + cr.bonus.contain);
  if (s.family === 'push') return v * (1 + cr.bonus.push);
  return v;
}

/** 행동력 1을 쓸 때마다 쌓이는 스트레스. 침착할수록 덜 지친다 */
export function stressPerAp(g: Guardian): number {
  return Math.max(2, 4.5 - 0.25 * statOf(g, 'composure'));
}

export type SkillBlock = 'stage' | 'used' | 'ap' | 'burnout' | 'jam' | 'none';

export function canUse(e: Earth, cls: ClassId, id: string): SkillBlock | null {
  const cr = e.crisis;
  const s = skillOf(cls, id);
  const g = guardian(e, cls);
  if (!cr || !s || !g || !cr.team.includes(cls)) return 'none';
  if (cr.stage !== 'fight') return 'stage';
  if (g.stress >= 100) return 'burnout';
  if (cr.used.includes(`${cls}:${id}`)) return 'used';
  if (cr.ap < s.ap) return 'ap';
  const k = cardAt(cr, cr.round);
  // 보이는 「검사에 안 잡힘」 앞에서는 탐지를 아예 고를 수 없다 (가려져 있으면 써 보고서야 안다)
  if (s.family === 'detect' && k && k.open && cardDef(k).special?.kind === 'jam') return 'jam';
  return null;
}

const line = (cr: Crisis, code: string, args: Record<string, string | number> = {}): void => {
  cr.log.push({ round: cr.round, code, args });
};

function win(e: Earth, cr: Crisis): void {
  cr.outcome = cr.damage < BT.perfect ? 'perfect' : cr.damage < BT.held ? 'held' : 'hurt';
  cr.stage = 'done';
  line(cr, 'win', { outcome: cr.outcome });
}

export function useSkill(e: Earth, cls: ClassId, id: string): boolean {
  if (canUse(e, cls, id)) return false;
  const cr = e.crisis!;
  const s = skillOf(cls, id)!;
  const g = guardian(e, cls)!;
  const k = cardAt(cr, cr.round);
  const v = skillValue(e, cls, s);
  cr.ap -= s.ap;
  cr.used.push(`${cls}:${id}`);
  g.stress = clamp(g.stress + stressPerAp(g) * s.ap, 0, 100);

  if (s.family === 'detect') {
    const jam = k ? cardDef(k).special?.kind === 'jam' : false;
    if (jam && k) {
      // 가려져 있던 「검사에 안 잡힘」: 행동력만 쓰고, 무엇이었는지는 알게 된다
      k.open = true;
      line(cr, 'jammed', { who: cls, skill: s.id, node: k.node });
    } else {
      for (let i = 0; i < (s.reveal ?? 1); i++) {
        const t = cardAt(cr, cr.round + i);
        if (t) t.open = true;
      }
      cr.weaken += v;
      cr.families.push('detect');
      line(cr, 'detect', { who: cls, skill: s.id, v });
    }
  } else if (s.family === 'contain') {
    cr.block += v;
    cr.families.push('contain');
    line(cr, 'contain', { who: cls, skill: s.id, v });
  } else if (s.family === 'relieve') {
    cr.damage = Math.max(0, cr.damage - v);
    cr.families.push('relieve');
    line(cr, 'relieve', { who: cls, skill: s.id, v });
  } else if (s.family === 'persuade') {
    cr.coop = clamp(cr.coop + v, 0, 100);
    if (s.shield) cr.shield = true;
    cr.families.push('persuade');
    line(cr, 'persuade', { who: cls, skill: s.id, v });
  } else {
    cr.project += v;
    if (s.heal) cr.damage = Math.max(0, cr.damage - s.heal);
    if (s.coopCost) cr.coop = clamp(cr.coop - s.coopCost, 0, 100);
    cr.families.push('push');
    line(cr, 'push', { who: cls, skill: s.id, v });
    if (cr.project >= cr.goal) win(e, cr);
  }
  return true;
}

/** 이번 전개의 특수 효과를 막았는가 (카드가 보이고, 맞는 계통의 기술을 썼을 때) */
export function countered(cr: Crisis): boolean {
  const k = cardAt(cr, cr.round);
  if (!k || !k.open) return false;
  const def = cardDef(k);
  return !!def.counter && cr.families.includes(def.counter);
}

/** 이번 라운드가 끝나면 기세가 얼마나 오르는가 (보이는 카드일 때만 화면에 쓴다) */
export function incoming(cr: Crisis): { push: number; block: number; gain: number } {
  const k = cardAt(cr, cr.round);
  if (!k) return { push: 0, block: 0, gain: 0 };
  const def = cardDef(k);
  const raw = def.push * BT.pushMult[cr.tier - 1] * (k.open ? 1 : BT.hidden) + cr.surge;
  const push = Math.max(0, raw - cr.weaken);
  const pierce = def.special?.kind === 'pierce' && !countered(cr);
  const block = cr.block * (pierce ? 0.5 : 1);
  return { push, block, gain: Math.max(0, push - block) };
}

/** 라운드를 끝낸다: 전개 카드가 풀리고, 기세와 피해가 쌓인다. */
export function endRound(e: Earth): void {
  const cr = e.crisis;
  if (!cr || cr.stage !== 'fight') return;
  const k = cardAt(cr, cr.round);
  if (k) {
    const def = cardDef(k);
    const stopped = countered(cr);
    const { push, block, gain } = incoming(cr);
    const wasOpen = k.open;
    cr.surge = 0;
    cr.momentum = clamp(cr.momentum + gain, 0, 100);
    k.open = true;
    line(cr, 'card', { node: k.node, push, block, gain, hidden: wasOpen ? 0 : 1 });
    const sp = def.special;
    if (sp && stopped) {
      line(cr, 'countered', { node: k.node });
    } else if (sp) {
      const mult = BT.pushMult[cr.tier - 1];
      if (sp.kind === 'fog') {
        const next = cardAt(cr, cr.round + 1);
        if (next) next.open = false;
        line(cr, 'fog', {});
      } else if (sp.kind === 'surge') {
        cr.surge = sp.v * mult;
        line(cr, 'surge', { v: cr.surge });
      } else if (sp.kind === 'coop') {
        if (cr.shield) line(cr, 'shielded', {});
        else {
          cr.coop = clamp(cr.coop - sp.v, 0, 100);
          line(cr, 'coop', { v: sp.v });
        }
      } else if (sp.kind === 'damage') {
        const v = sp.v * BT.damageMult[cr.tier - 1];
        cr.damage = clamp(cr.damage + v, 0, 100);
        if (sp.coop && !cr.shield) cr.coop = clamp(cr.coop - sp.coop, 0, 100);
        line(cr, 'damage', { v });
      } else if (sp.kind === 'project') {
        const v = sp.v * (cr.bonus.antiDrift ? 0.5 : 1);
        cr.project = Math.max(0, cr.project - v);
        line(cr, 'setback', { v });
      } else if (sp.kind === 'tire') {
        cr.tired = 1;
        line(cr, 'tire', {});
      }
    }
  }
  cr.damage = clamp(cr.damage + cr.momentum * BT.bleed * BT.damageMult[cr.tier - 1], 0, 100);

  if (cr.momentum >= 100) {
    cr.outcome = 'disaster';
    cr.stage = 'done';
    line(cr, 'lose', {});
    return;
  }
  if (cr.round >= cr.maxRounds) {
    // 끝내 해결하지 못하고 길어졌다
    cr.outcome = 'hurt';
    cr.stage = 'done';
    line(cr, 'drawn', {});
    return;
  }
  cr.round++;
  cr.ap = Math.max(1, BT.ap - cr.tired);
  cr.tired = 0;
  cr.block = 0;
  cr.weaken = 0;
  cr.used = [];
  cr.families = [];
  cr.shield = false;
}

function destroy(e: Earth, i: number, n: number): number {
  let lost = 0;
  for (let k = 0; k < n; k++) {
    const fac = e.regions[i].fac;
    if (fac.length === 0) break;
    fac.splice(Math.floor(nextFloat(e) * fac.length), 1);
    lost++;
  }
  return lost;
}

/** 참사의 등급을 굴린다. 회복력이 멸종급으로 커질 확률을 낮춘다. */
function rollGrade(e: Earth, c: Content, cr: Crisis): Grade {
  const r = risk(e, c);
  const tierMult = [0.6, 1, 1.6][cr.tier - 1];
  const pA = Math.min(0.5, r.pExt * tierMult);
  const pB = ST.risk.collapse * (1 - 0.7 * r.layers.resil.level);
  const x = nextFloat(e);
  if (x < pA * 0.4) return 'S';
  if (x < pA) return 'A';
  if (x < pA + pB) return 'B';
  return 'C';
}

/** 조우의 결과를 진짜 지구에 반영하고 한 해를 닫는다. */
export function concludeCrisis(e: Earth, c: Content): void {
  const cr = e.crisis;
  if (!cr || cr.stage !== 'done' || !cr.outcome || e.phase !== 'crisis') return;
  const outcome: Outcome = cr.outcome;
  e.stats.crises++;
  e.stats[outcome]++;

  const levelUps: ClassId[] = [];
  for (const cls of cr.team) {
    const g = guardian(e, cls);
    if (g && gainXp(g, ST.xp[outcome])) levelUps.push(cls);
  }

  const idx = (id: string): number => c.regions.findIndex((r) => r.id === id);
  const scarred: string[] = [];
  let lost = 0;
  const scar = (i: number, n: number): void => {
    if (i < 0) return;
    e.regions[i].scar = Math.min(3, e.regions[i].scar + n);
    if (!scarred.includes(c.regions[i].id)) scarred.push(c.regions[i].id);
  };

  let grade: Grade | null = null;
  if (outcome === 'hurt') {
    scar(idx(cr.regions[0]), 1);
  } else if (outcome === 'disaster') {
    grade = rollGrade(e, c, cr);
    cr.grade = grade;
    if (grade === 'C') {
      for (const id of cr.regions) {
        scar(idx(id), 2);
        lost += destroy(e, idx(id), 1);
      }
    } else if (grade === 'B') {
      for (let i = 0; i < e.regions.length; i++) {
        const hit = cr.regions.includes(c.regions[i].id) || nextFloat(e) < 0.35;
        if (!hit) continue;
        scar(i, 2);
        lost += destroy(e, i, Math.ceil(e.regions[i].fac.length / 2));
      }
    }
    e.stats.lost += lost;
  }

  if (grade === 'A' || grade === 'S') {
    e.ending = 'extinct';
    e.phase = 'ended';
    e.history.push({ year: e.year + 1, risk: 1 });
    return;
  }
  closeYear(e, c, 'crisis', { region: cr.regions[0], outcome, grade, levelUps, scarred, lost });
}

/** 계통별로, 이 팀이 이번 라운드에 아직 쓸 수 있는 기술 */
export function usable(e: Earth, family: Family): Array<{ cls: ClassId; skill: SkillDef }> {
  const cr = e.crisis;
  if (!cr) return [];
  const out: Array<{ cls: ClassId; skill: SkillDef }> = [];
  for (const cls of cr.team) {
    for (const s of CLASS[cls].skills) if (s.family === family && !canUse(e, cls, s.id)) out.push({ cls, skill: s });
  }
  return out;
}
