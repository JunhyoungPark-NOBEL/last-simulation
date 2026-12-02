import type { Content, EndReason, NodeDef, Phase, Pillars, RegionState, RunConfig, World } from './types';
import { T } from './tuning';
import { alive, civIndex, ix, mkPillars, pushLog } from './util';
import { seedState } from './rng';
import { bioStress, bioTick, computeTraits, multiSeed, refugeTick } from './bio';
import { humanityTick, workNeeded } from './humanity';
import { collapseMortality, pillarTick, tradeHealth } from './pillars';
import { discoveryTick } from './discovery';

function basePillars(income: 'high' | 'mid' | 'low', importDep: number): Pillars {
  const b = T.pillar.base[income];
  return { food: b - 8 * importDep, energy: b, health: b, gov: b, info: b, logi: b, eco: T.pillar.eco };
}

/** 세계 지표를 다시 집계한다. */
export function refreshStats(w: World, c: Content): void {
  const s = w.stats;
  let aliveSum = 0;
  let dead = 0;
  let cum = 0;
  let active = 0;
  let civ = 0;
  let collapsed = 0;
  let seeded = 0;
  let deathsToday = 0;
  let sw = 0;
  let ss = 0;
  for (let i = 0; i < w.regions.length; i++) {
    const r = w.regions[i];
    const d = c.regions[i];
    const a = alive(r);
    aliveSum += a;
    dead += r.deadDisease + r.deadCollapse;
    cum += r.cumInf;
    active += r.E + r.I;
    civ += r.civ * r.pop0;
    if (r.collapsed) collapsed++;
    if (r.seededAt >= 0) seeded++;
    deathsToday += r.dToday + r.cToday;
    const wgt = d.science * d.pop;
    sw += wgt;
    ss += wgt * ((r.pillars.info + r.pillars.health + r.pillars.gov) / 300) * (a / r.pop0);
  }
  let refugeAlive = 0;
  for (const f of w.refuges) refugeAlive += f.pop;
  s.alive = aliveSum;
  s.dead = dead;
  s.cumInf = cum;
  s.active = active;
  s.civ = s.pop0 > 0 ? civ / s.pop0 : 0;
  s.collapsedRegions = collapsed;
  s.seededRegions = seeded;
  s.deathsToday = deathsToday;
  s.science = sw > 0 ? ss / sw : 0;
  s.refugeAlive = refugeAlive;
}

/** 새 판을 만든다. */
export function createWorld(c: Content, cfg: RunConfig): World {
  const x = ix(c);
  const origin = x.origin.get(cfg.originId);
  if (!origin) throw new Error(`unknown origin: ${cfg.originId}`);
  const si = x.region.get(cfg.startRegion);
  if (si === undefined) throw new Error(`unknown region: ${cfg.startRegion}`);
  if (c.regions[si].science < origin.minScience) {
    throw new Error(`region ${cfg.startRegion} cannot host origin ${cfg.originId}`);
  }
  if (!c.preps[cfg.prep]) throw new Error(`unknown preparedness: ${cfg.prep}`);

  const regions: RegionState[] = c.regions.map((d) => {
    const base = basePillars(d.income, d.importDep);
    return {
      id: d.id,
      pop0: d.pop,
      S: d.pop,
      E: 0,
      I: 0,
      L: 0,
      R: 0,
      V: 0,
      C: 0,
      deadDisease: 0,
      deadCollapse: 0,
      cumInf: 0,
      seededAt: -1,
      dToday: 0,
      cToday: 0,
      pillars: { ...base },
      base,
      stress: mkPillars(0),
      warn: mkPillars(0),
      civ: civIndex(base),
      collapsed: false,
      fatigue: 0,
      compliance: 1,
      distancing: 0,
      mitigation: 0,
      border: 0,
      visI: 0,
      hcwBurn: 0,
      overload: 0,
      exhaust: 1,
      peakI: 0,
      wave: 0,
      wavePeak: 0,
    };
  });

  const start = regions[si];
  start.S -= origin.seed;
  start.E += origin.seed;
  start.cumInf = origin.seed;
  start.seededAt = 0;

  const owned = [origin.id];
  const pop0 = c.regions.reduce((a, d) => a + d.pop, 0);
  const refugePop0 = c.refuges.reduce((a, d) => a + d.pop, 0);

  const w: World = {
    v: 1,
    cfg: { ...cfg, horizon: cfg.horizon ?? T.horizon },
    tick: 0,
    rng: seedState(cfg.seed),
    insight: T.insight.start,
    insightEarned: T.insight.start,
    insightCarry: 0,
    insightSpent: 0,
    exposure: 0,
    alert: 0,
    alertAt: [0, -1, -1, -1, -1],
    plausibility: origin.plausBase,
    t4Count: 0,
    phase: 1,
    owned,
    traits: computeTraits(c, origin.id, owned),
    regions,
    refuges: c.refuges.map((d) => ({ id: d.id, pop: d.pop, infected: false, infectedAt: -1, cut: false })),
    projects: c.bio.projects.map((p) => ({
      id: p.id,
      progress: 0,
      need: p.work,
      status: p.id === 'variant' ? 'hidden' : 'locked',
      startedAt: -1,
      doneAt: -1,
      rate: 0,
    })),
    hum: {
      identified: false,
      diagnostics: false,
      therapy: false,
      vaccine: false,
      vaccineEff: 0,
      supplyPlan: false,
      refugeSealed: false,
      eradication: false,
      driftCount: 0,
      variantPending: false,
    },
    found: {},
    log: [],
    history: [],
    stats: {
      pop0,
      refugePop0,
      alive: pop0,
      dead: 0,
      cumInf: origin.seed,
      active: origin.seed,
      visCases: 0,
      visDeaths: 0,
      deathsToday: 0,
      tradeHealth: 0,
      civ: 0,
      collapsedRegions: 0,
      seededRegions: 1,
      exhaustion: 1,
      science: 0,
      refugeAlive: refugePop0,
    },
    quiet: 0,
    ended: null,
  };
  for (const ps of w.projects) {
    const def = x.project.get(ps.id);
    if (def) ps.need = workNeeded(w, def);
  }
  w.stats.tradeHealth = tradeHealth(w, c);
  refreshStats(w, c);
  pushLog(w, 'info', 'start', { origin: origin.id, region: cfg.startRegion });
  pushHistory(w);
  return w;
}

function pushHistory(w: World): void {
  const s = w.stats;
  w.history.push({
    t: w.tick,
    active: s.active,
    cum: s.cumInf,
    dead: s.dead,
    alive: s.alive,
    civ: s.civ,
    exposure: w.exposure,
  });
}

function end(w: World, reason: EndReason): void {
  if (w.ended) return;
  w.ended = { reason, tick: w.tick };
  pushLog(w, 'end', 'end', { reason });
  pushHistory(w);
}

/** 플레이어가 판정을 요청해 판을 끝낸다. */
export function callVerdict(w: World): void {
  end(w, 'called');
}

function phaseTick(w: World): void {
  let phase: Phase = w.phase;
  if (phase < 2 && w.alert >= 1) phase = 2;
  if (phase < 3) {
    let strained = 0;
    for (const r of w.regions) {
      const p = r.warn;
      if (p.food + p.energy + p.health + p.gov + p.info + p.logi > 0) strained++;
    }
    if (strained >= 3) phase = 3;
  }
  if (phase < 4) {
    const aliveFrac = w.stats.alive / w.stats.pop0;
    if (aliveFrac < 0.15 || w.stats.collapsedRegions >= w.regions.length * 0.6) phase = 4;
  }
  if (phase !== w.phase) {
    w.phase = phase;
    pushLog(w, 'alert', 'phase', { phase });
  }
}

/** 한 틱(= 하루) 진행. World 를 제자리에서 바꾼다. */
export function step(w: World, c: Content): void {
  if (w.ended) return;
  w.tick++;

  bioTick(w, c);
  humanityTick(w, c);
  bioStress(w, c);
  pillarTick(w, c);
  collapseMortality(w, c);
  refugeTick(w, c);
  refreshStats(w, c);
  discoveryTick(w, c);

  if (w.tick % T.insight.trickleEvery === 0) {
    w.insight++;
    w.insightEarned++;
  }

  phaseTick(w);
  if (w.tick % 10 === 0) pushHistory(w);

  // 종료 조건
  const s = w.stats;
  if (s.alive + s.refugeAlive < 1) return end(w, 'extinct');
  if (w.tick >= w.cfg.horizon) return end(w, 'horizon');
  if (s.active < 1 && w.traits.reservoir === 0) {
    w.quiet++;
    let collapseDeaths = 0;
    for (const r of w.regions) collapseDeaths += r.cToday;
    if ((w.quiet >= 45 && collapseDeaths < 1) || w.quiet >= 365) return end(w, 'burnout');
  } else {
    w.quiet = 0;
  }
}

// ───────── 인과 그래프: 노드 획득 ─────────

export type PurchaseBlock = 'ended' | 'owned' | 'origin' | 'originLocked' | 'excluded' | 'requires' | 'insight';

export interface PurchaseCheck {
  ok: boolean;
  cost: number;
  reason?: PurchaseBlock;
}

export function nodeCost(w: World, node: NodeDef): number {
  return Math.max(1, Math.round(node.cost * w.traits.costMult));
}

/** 개연성 비용. 연접 규칙: 사변(T4) 노드를 겹칠수록 가정이 곱해져 더 많이 깎인다. */
export function plausibilityCost(w: World, node: NodeDef): number {
  const base = node.plausibility ?? 0;
  if (base <= 0) return 0;
  return node.tier === 4 ? Math.round(base * (1 + 0.5 * w.t4Count)) : base;
}

export function canPurchase(w: World, c: Content, id: string): PurchaseCheck {
  const node = ix(c).node.get(id);
  if (!node) return { ok: false, cost: 0, reason: 'requires' };
  const cost = nodeCost(w, node);
  if (w.ended) return { ok: false, cost, reason: 'ended' };
  if (w.owned.includes(id)) return { ok: false, cost, reason: 'owned' };
  if (node.isOrigin) return { ok: false, cost, reason: 'origin' };
  if (node.origins && !node.origins.includes(w.cfg.originId)) return { ok: false, cost, reason: 'originLocked' };
  if (node.excludes && node.excludes.some((e) => w.owned.includes(e))) return { ok: false, cost, reason: 'excluded' };
  if (node.requires && !node.requires.every((r) => w.owned.includes(r))) return { ok: false, cost, reason: 'requires' };
  if (node.requiresAny && node.requiresAny.length > 0 && !node.requiresAny.some((r) => w.owned.includes(r))) {
    return { ok: false, cost, reason: 'requires' };
  }
  if (w.insight < cost) return { ok: false, cost, reason: 'insight' };
  return { ok: true, cost };
}

export function purchase(w: World, c: Content, id: string): boolean {
  const chk = canPurchase(w, c, id);
  if (!chk.ok) return false;
  const node = ix(c).node.get(id);
  if (!node) return false;
  w.insight -= chk.cost;
  w.insightSpent += chk.cost;
  w.plausibility = Math.max(0, w.plausibility - plausibilityCost(w, node));
  if (node.tier === 4) w.t4Count++;
  w.owned.push(id);
  w.traits = computeTraits(c, w.cfg.originId, w.owned);
  if (node.exposure) w.exposure = Math.min(100, w.exposure + node.exposure);
  pushLog(w, 'node', 'node', { node: id, cost: chk.cost });
  if (node.trigger === 'multiSeed') multiSeed(w, c);
  refreshStats(w, c);
  return true;
}
