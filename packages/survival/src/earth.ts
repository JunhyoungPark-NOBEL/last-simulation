import { nextFloat, seedState } from '@lr/sim-core';
import type { Content, RegionDef } from '@lr/sim-core';
import { CLASS, FACILITIES, LAYERS, RESEARCH, STARTERS } from './data';
import type {
  ClassId,
  Earth,
  Ending,
  FacilityDef,
  Grade,
  Guardian,
  Knowledge,
  Layer,
  Outcome,
  Perk,
  ResearchDef,
  Stat,
  Trait,
  TrustLine,
} from './types';

/**
 * 진짜 지구를 가꾸는 규칙. 1턴 = 1년.
 * 화면과 분리된 순수 함수들이고, 난수는 Earth.rng 하나만 쓴다 (같은 시드 + 같은 조작 = 같은 결과).
 */

/** 조정 가능한 수치 */
export const ST = {
  startYear: 2031,
  endYear: 2060,
  actions: 3,
  start: { budget: 14, science: 4, trust: 50 },
  /** 층 수준 = 1 − exp(−점수 / layerScale). 쌓을수록 덜 오른다 → 고르게 쌓는 편이 강하다 */
  layerScale: 44,
  basePts: 2,
  /** 한 권역에 같은 시설을 거듭 지을 때의 효과 */
  dup: [1, 0.6, 0.4, 0.3, 0.25],
  scarLoss: 0.25,
  risk: {
    /** 해마다 징후가 생길 확률 (예방이 낮춘다) */
    outbreak: 0.55,
    /** 징후가 위기로 번질 확률 (탐지가 낮춘다) */
    spread: 0.75,
    /** 위기 대응에 실패할 확률의 추정 (대응이 낮춘다) */
    fail: 0.155,
    /** 참사가 멸종급으로 커질 확률 (회복력이 낮춘다) */
    ext: 0.04,
    /** 기술이 퍼질수록 문턱이 낮아진다: 해마다 위협이 이만큼 는다 */
    threatPerYear: 0.035,
    cut: 0.85,
    cutExt: 0.9,
    /** 참사가 문명 붕괴(B)로 커질 확률 */
    collapse: 0.3,
  },
  income: { base: 9, perTrust: 0.1, growthEvery: 5, upkeep: 0.3 },
  scienceBase: 3,
  recruitCost: 8,
  maxLevel: 30,
  xp: { perfect: 60, held: 45, hurt: 30, disaster: 20, train: 30, run: 12, runCap: 5 },
  trust: { perfect: 14, held: 8, hurt: -6, disaster: -22, told: 2, quietCap: 5 },
  stress: { recover: 25, rest: 60, train: 8 },
  /** 첫 위기는 이 해에 반드시 온다 (조우를 일찍 한 번 겪게 한다) */
  firstCrisis: 2033,
  goal: { safe: 0.001, fragile: 0.01 },
} as const;

const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

export const FACILITY: Record<string, FacilityDef> = Object.fromEntries(FACILITIES.map((f) => [f.id, f]));
export const RESEARCH_BY_ID: Record<string, ResearchDef> = Object.fromEntries(RESEARCH.map((r) => [r.id, r]));

// ───────── 권역 ─────────

/** 권역의 시설 자리 수 (3~5) */
export function slots(r: RegionDef): number {
  if (r.pop < 5e6) return 2;
  return 3 + (r.pop >= 3e8 ? 1 : 0) + (r.hub >= 0.8 ? 1 : 0);
}

export function isRemote(r: RegionDef): boolean {
  return r.hub <= 0.35;
}

export function trait(r: RegionDef, t: Trait): number {
  switch (t) {
    case 'hub':
      return r.hub;
    case 'science':
      return r.science;
    case 'pop':
      return Math.min(1, Math.sqrt(r.pop / 1.5e9));
    case 'cold':
      return r.climate === 'cold' ? 1 : 0;
    case 'tropical':
      return r.climate === 'tropical' ? 1 : 0;
  }
}

/** 이 권역에 처음 지었을 때의 층 점수 */
export function facilityPts(def: FacilityDef, r: RegionDef): number {
  if (!def.layer) return 0;
  return (def.base ?? 0) + (def.by ? (def.k ?? 0) * trait(r, def.by) : 0);
}

export function facilityScience(def: FacilityDef, r: RegionDef): number {
  if (!def.science) return 0;
  return def.science + (def.id === 'campus' && r.science >= 0.6 ? 1 : 0);
}

const scarFactor = (scar: number): number => Math.max(0, 1 - ST.scarLoss * scar);

/** 한 권역의 시설이 내는 층 점수 (거듭 지은 시설과 흉터를 반영) */
export function regionPts(e: Earth, c: Content, i: number): Record<Layer, number> {
  const out: Record<Layer, number> = { prevent: 0, detect: 0, respond: 0, resil: 0 };
  const seen: Record<string, number> = {};
  const r = c.regions[i];
  const k = scarFactor(e.regions[i].scar);
  for (const id of e.regions[i].fac) {
    const def = FACILITY[id];
    if (!def || !def.layer) continue;
    const n = seen[id] ?? 0;
    seen[id] = n + 1;
    out[def.layer] += facilityPts(def, r) * (ST.dup[n] ?? 0.25) * k;
  }
  return out;
}

/** 여기에 지으면 층 점수가 얼마나 오르는가 */
export function buildGain(e: Earth, c: Content, i: number, id: string): number {
  const def = FACILITY[id];
  if (!def || !def.layer) return 0;
  const n = e.regions[i].fac.filter((f) => f === id).length;
  return facilityPts(def, c.regions[i]) * (ST.dup[n] ?? 0.25) * scarFactor(e.regions[i].scar);
}

export function facilityCount(e: Earth, id?: string): number {
  let n = 0;
  for (const r of e.regions) n += id ? r.fac.filter((f) => f === id).length : r.fac.length;
  return n;
}

// ───────── 수호자 ─────────

export function statOf(g: Guardian, s: Stat): number {
  const def = CLASS[g.cls];
  return def.base[s] + def.growth[s] * (g.level - 1);
}

export function xpNeed(level: number): number {
  return 40 + 15 * level;
}

/** 경험치를 준다. 레벨이 올랐으면 true */
export function gainXp(g: Guardian, xp: number): boolean {
  let up = false;
  g.xp += xp;
  while (g.level < ST.maxLevel && g.xp >= xpNeed(g.level)) {
    g.xp -= xpNeed(g.level);
    g.level++;
    up = true;
  }
  if (g.level >= ST.maxLevel) g.xp = 0;
  return up;
}

export function guardian(e: Earth, cls: ClassId): Guardian | undefined {
  return e.guardians.find((g) => g.cls === cls);
}

/** 평소에 수호자가 주는 효과의 크기 */
export function passiveValue(g: Guardian): number {
  const p = CLASS[g.cls].passive;
  return p.kind === 'layer' ? 4 + 0.3 * (g.level - 1) : 1 + Math.floor(g.level / 8);
}

// ───────── 방어의 층과 위험 ─────────

export interface LayerInfo {
  pts: number;
  /** 0..1 */
  level: number;
  fac: number;
  research: number;
  guardians: number;
}

export function layers(e: Earth, c: Content): Record<Layer, LayerInfo> {
  const mk = (): LayerInfo => ({ pts: ST.basePts, level: 0, fac: 0, research: 0, guardians: 0 });
  const out: Record<Layer, LayerInfo> = { prevent: mk(), detect: mk(), respond: mk(), resil: mk() };
  for (let i = 0; i < e.regions.length; i++) {
    const p = regionPts(e, c, i);
    for (const l of LAYERS) out[l].fac += p[l];
  }
  for (const id of e.research) {
    const def = RESEARCH_BY_ID[id];
    if (def) out[def.layer].research += def.pts;
  }
  for (const g of e.guardians) {
    const p = CLASS[g.cls].passive;
    if (p.kind === 'layer') out[p.layer].guardians += passiveValue(g);
  }
  for (const l of LAYERS) {
    const x = out[l];
    x.pts += x.fac + x.research + x.guardians;
    x.level = 1 - Math.exp(-x.pts / ST.layerScale);
  }
  return out;
}

export interface Perks {
  push: number;
  contain: number;
  coop: number;
  calmStart: number;
  calm: number;
  antiDrift: boolean;
}

/** 시설·연구·수호자가 주는 덤을 모두 더한다 */
export function perks(e: Earth): Perks {
  const out: Perks = { push: 0, contain: 0, coop: 0, calmStart: 0, calm: 0, antiDrift: false };
  const add = (p: Perk | undefined, times: number): void => {
    if (!p || times <= 0) return;
    out.push += (p.push ?? 0) * times;
    out.contain += (p.contain ?? 0) * times;
    out.coop += (p.coop ?? 0) * times;
    out.calmStart += (p.calmStart ?? 0) * times;
    out.calm += (p.calm ?? 0) * times;
    if (p.antiDrift) out.antiDrift = true;
  };
  for (const def of FACILITIES) {
    if (def.perk) add(def.perk, Math.min(def.perkCap ?? 99, facilityCount(e, def.id)));
  }
  for (const id of e.research) add(RESEARCH_BY_ID[id]?.perk, 1);
  for (const g of e.guardians) if (CLASS[g.cls].passive.kind === 'calm') out.calm += passiveValue(g);
  return out;
}

export interface Risk {
  threat: number;
  pOutbreak: number;
  pSpread: number;
  pFail: number;
  pExt: number;
  annual: number;
  /** 이 상태가 백 년 이어질 때의 멸망 확률 */
  century: number;
  layers: Record<Layer, LayerInfo>;
}

export function risk(e: Earth, c: Content): Risk {
  const L = layers(e, c);
  const R = ST.risk;
  const threat = 1 + R.threatPerYear * (e.year - ST.startYear);
  const pOutbreak = Math.min(0.95, R.outbreak * threat * (1 - R.cut * L.prevent.level));
  const pSpread = R.spread * (1 - R.cut * L.detect.level);
  const pFail = R.fail * (1 - R.cut * L.respond.level);
  const pExt = R.ext * (1 - R.cutExt * L.resil.level);
  const annual = pOutbreak * pSpread * pFail * pExt;
  return { threat, pOutbreak, pSpread, pFail, pExt, annual, century: 1 - Math.pow(1 - annual, 100), layers: L };
}

// ───────── 수입 ─────────

export interface Income {
  base: number;
  trust: number;
  growth: number;
  upkeep: number;
  guardians: number;
  total: number;
}

export function income(e: Earth): Income {
  const I = ST.income;
  let guardians = 0;
  for (const g of e.guardians) if (CLASS[g.cls].passive.kind === 'budget') guardians += passiveValue(g);
  const trust = Math.round(e.trust * I.perTrust);
  const growth = Math.floor((e.year - ST.startYear) / I.growthEvery);
  const upkeep = Math.floor(facilityCount(e) * I.upkeep);
  return { base: I.base, trust, growth, upkeep, guardians, total: Math.max(2, I.base + trust + growth + guardians - upkeep) };
}

export function scienceGain(e: Earth, c: Content): number {
  let s = ST.scienceBase;
  for (let i = 0; i < e.regions.length; i++) {
    for (const id of e.regions[i].fac) s += facilityScience(FACILITY[id], c.regions[i]) * (e.regions[i].scar >= 3 ? 0 : 1);
  }
  for (const g of e.guardians) if (CLASS[g.cls].passive.kind === 'science') s += passiveValue(g);
  return s;
}

// ───────── 시작 ─────────

const newGuardian = (cls: ClassId): Guardian => ({ cls, level: 1, xp: 0, stress: 0, battles: 0 });

export function createEarth(c: Content, seed: number, known: Knowledge): Earth {
  const e: Earth = {
    v: 1,
    seed,
    rng: seedState(seed ^ 0x5eed),
    year: ST.startYear,
    phase: 'plan',
    actions: ST.actions,
    budget: ST.start.budget,
    science: ST.start.science,
    trust: ST.start.trust,
    regions: c.regions.map(() => ({ fac: [], scar: 0 })),
    research: [],
    guardians: STARTERS.map(newGuardian),
    known: { found: [...known.found], nodes: [...known.nodes], runs: known.runs },
    quiet: 0,
    crisis: null,
    report: null,
    ending: null,
    risk0: 0,
    riskMark: 0,
    stats: { crises: 0, perfect: 0, held: 0, hurt: 0, disaster: 0, blocked: 0, built: 0, lost: 0 },
    history: [],
  };
  e.risk0 = risk(e, c).century;
  e.riskMark = e.risk0;
  e.history.push({ year: e.year, risk: e.risk0 });
  return e;
}

// ───────── 행동 ─────────

export type Block = 'phase' | 'actions' | 'budget' | 'science' | 'full' | 'remote' | 'locked' | 'done' | 'have' | 'none' | 'trust';

const canAct = (e: Earth): Block | null => (e.phase !== 'plan' ? 'phase' : e.actions <= 0 ? 'actions' : null);

export function canBuild(e: Earth, c: Content, i: number, id: string): Block | null {
  const def = FACILITY[id];
  const r = c.regions[i];
  if (!def || !r) return 'none';
  const a = canAct(e);
  if (a) return a;
  if (e.regions[i].fac.length >= slots(r)) return 'full';
  if (def.remoteOnly && !isRemote(r)) return 'remote';
  if (e.budget < def.cost) return 'budget';
  return null;
}

export function build(e: Earth, c: Content, i: number, id: string): boolean {
  if (canBuild(e, c, i, id)) return false;
  e.budget -= FACILITY[id].cost;
  e.actions--;
  e.regions[i].fac.push(id);
  e.stats.built++;
  return true;
}

/** 시설을 헌다. 자리를 비울 뿐 돌려받는 것은 없다 (행동은 들지 않는다) */
export function demolish(e: Earth, i: number, slot: number): boolean {
  if (e.phase !== 'plan') return false;
  const fac = e.regions[i]?.fac;
  if (!fac || slot < 0 || slot >= fac.length) return false;
  fac.splice(slot, 1);
  return true;
}

export function needMet(known: Knowledge, def: ResearchDef): boolean {
  if (def.need.disc) return known.found.includes(def.need.disc);
  if (def.need.node) return known.nodes.includes(def.need.node);
  return true;
}

export function canResearch(e: Earth, id: string): Block | null {
  const def = RESEARCH_BY_ID[id];
  if (!def) return 'none';
  if (e.research.includes(id)) return 'done';
  if (!needMet(e.known, def)) return 'locked';
  const a = canAct(e);
  if (a) return a;
  if (e.science < def.cost) return 'science';
  if (def.trust && e.trust < def.trust) return 'trust';
  return null;
}

export function doResearch(e: Earth, id: string): boolean {
  if (canResearch(e, id)) return false;
  const def = RESEARCH_BY_ID[id];
  e.science -= def.cost;
  if (def.trust) e.trust = clamp(e.trust - def.trust, 0, 100);
  e.actions--;
  e.research.push(id);
  return true;
}

/** 지금 바로 연구할 수 있는 것의 수 (자원은 따지지 않는다) */
export function openResearch(e: Earth): number {
  return RESEARCH.filter((r) => !e.research.includes(r.id) && needMet(e.known, r)).length;
}

export function canRecruit(e: Earth, cls: ClassId): Block | null {
  if (!CLASS[cls]) return 'none';
  if (guardian(e, cls)) return 'have';
  const a = canAct(e);
  if (a) return a;
  if (e.budget < ST.recruitCost) return 'budget';
  return null;
}

export function recruit(e: Earth, cls: ClassId): boolean {
  if (canRecruit(e, cls)) return false;
  e.budget -= ST.recruitCost;
  e.actions--;
  e.guardians.push(newGuardian(cls));
  return true;
}

export function train(e: Earth, cls: ClassId): boolean {
  const g = guardian(e, cls);
  if (!g || canAct(e) || g.level >= ST.maxLevel) return false;
  e.actions--;
  gainXp(g, ST.xp.train);
  g.stress = clamp(g.stress + ST.stress.train, 0, 100);
  return true;
}

export function rest(e: Earth, cls: ClassId): boolean {
  const g = guardian(e, cls);
  if (!g || canAct(e) || g.stress <= 0) return false;
  e.actions--;
  g.stress = clamp(g.stress - ST.stress.rest, 0, 100);
  return true;
}

// ───────── 리허설에서 건너오는 지식 ─────────

export interface SyncResult {
  /** 새로 열린 방어 연구 수 */
  unlocked: number;
  /** 수호자 한 사람이 받은 경험치 */
  xp: number;
  levelUps: ClassId[];
}

/** 멸망 설계의 기록을 받아 온다. 새 취약점은 연구를 열고, 새 리허설은 수호자를 키운다. */
export function syncKnowledge(e: Earth, k: Knowledge): SyncResult {
  const before = RESEARCH.filter((r) => needMet(e.known, r)).length;
  const runs = Math.max(0, k.runs - e.known.runs);
  e.known = { found: [...k.found], nodes: [...k.nodes], runs: Math.max(k.runs, e.known.runs) };
  const unlocked = RESEARCH.filter((r) => needMet(e.known, r)).length - before;
  const xp = Math.min(ST.xp.runCap, runs) * ST.xp.run;
  const levelUps: ClassId[] = [];
  if (xp > 0 && e.phase !== 'ended') {
    for (const g of e.guardians) if (gainXp(g, xp)) levelUps.push(g.cls);
  }
  return { unlocked: Math.max(0, unlocked), xp, levelUps };
}

// ───────── 한 해 ─────────

/** 한 해를 마무리한다: 신뢰·수입·과학·회복·흉터, 그리고 보고서. */
export function closeYear(
  e: Earth,
  c: Content,
  event: 'quiet' | 'blocked' | 'crisis',
  detail: { region?: string; outcome?: Outcome | null; grade?: Grade | null; levelUps?: ClassId[]; scarred?: string[]; lost?: number } = {},
): void {
  const P = perks(e);
  const trust: TrustLine[] = [];
  const told = event === 'blocked' && facilityCount(e, 'comms') > 0;
  if (event === 'crisis' && detail.outcome) {
    e.quiet = 0;
    trust.push({ code: detail.outcome, v: ST.trust[detail.outcome] });
  } else if (told) {
    e.quiet = 0;
    trust.push({ code: 'blocked', v: ST.trust.told });
  } else {
    e.quiet++;
    const loss = Math.min(ST.trust.quietCap, 1 + e.quiet);
    const saved = Math.min(loss, Math.floor(P.calm));
    trust.push({ code: 'quiet', v: -loss });
    if (saved > 0) trust.push({ code: 'calm', v: saved });
  }
  for (const t of trust) e.trust = clamp(e.trust + t.v, 0, 100);

  const inc = income(e);
  const sci = scienceGain(e, c);
  e.budget += inc.total;
  e.science += sci;
  for (const g of e.guardians) g.stress = clamp(g.stress - ST.stress.recover, 0, 100);

  // 흉터는 시간이 지우고, 복원지가 있으면 더 빨리 지운다
  let healed = 0;
  for (let i = 0; i < e.regions.length; i++) {
    const r = e.regions[i];
    if (r.scar <= 0) continue;
    if (detail.scarred && detail.scarred.includes(c.regions[i].id)) continue;
    if (r.fac.includes('wild') || (e.year - ST.startYear) % 3 === 2) {
      r.scar--;
      healed++;
    }
  }

  const after = risk(e, c).century;
  e.history.push({ year: e.year + 1, risk: after });
  e.report = {
    year: e.year,
    event,
    region: detail.region ?? '',
    outcome: detail.outcome ?? null,
    grade: detail.grade ?? null,
    income: inc,
    science: sci,
    trust,
    riskBefore: e.riskMark,
    riskAfter: after,
    levelUps: detail.levelUps ?? [],
    scarred: detail.scarred ?? [],
    lost: detail.lost ?? 0,
    healed,
  };
  e.phase = 'report';
}

/** 징후가 생길 권역을 고른다 (가중 추첨) */
export function pickRegion(e: Earth, c: Content, weight: (r: RegionDef) => number): number {
  let total = 0;
  const ws = c.regions.map((r) => {
    const w = Math.max(0, weight(r));
    total += w;
    return w;
  });
  let x = nextFloat(e) * total;
  for (let i = 0; i < ws.length; i++) {
    x -= ws[i];
    if (x <= 0) return i;
  }
  return ws.length - 1;
}

export type YearEvent = 'quiet' | 'blocked' | 'crisis';

/**
 * 한 해를 보낸다. 징후가 생기는지, 일찍 잡히는지, 위기로 번지는지를 굴린다.
 * 위기로 번지면 'crisis' 를 돌려주고, 부른 쪽이 조우를 연다 (battle.ts 의 createCrisis).
 */
export function rollYear(e: Earth, c: Content): YearEvent {
  const r = risk(e, c);
  e.riskMark = r.century;
  const forced = e.year === ST.firstCrisis && e.stats.crises === 0;
  const outbreak = nextFloat(e) < r.pOutbreak;
  const spreads = nextFloat(e) < r.pSpread;
  if (forced) return 'crisis';
  if (!outbreak) return 'quiet';
  // 첫 위기 전에는 조우를 열지 않는다 (준비할 시간을 준다)
  if (spreads && e.year > ST.firstCrisis) return 'crisis';
  return 'blocked';
}

export function endingFor(century: number): Ending {
  return century < ST.goal.safe ? 'safe' : century < ST.goal.fragile ? 'fragile' : 'survived';
}

/** 보고서를 닫고 다음 해로 넘어간다. 마지막 해였으면 엔딩. */
export function nextYear(e: Earth, c: Content): void {
  if (e.phase !== 'report') return;
  e.report = null;
  e.crisis = null;
  if (e.year >= ST.endYear) {
    e.ending = endingFor(risk(e, c).century);
    e.phase = 'ended';
    return;
  }
  e.year++;
  e.actions = ST.actions;
  e.phase = 'plan';
}
