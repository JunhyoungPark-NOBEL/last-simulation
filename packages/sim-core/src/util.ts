import type {
  Content,
  DiscoveryDef,
  LogKind,
  NodeDef,
  OriginDef,
  PillarId,
  Pillars,
  ProjectDef,
  RegionState,
  World,
} from './types';
import { T } from './tuning';

export const clamp = (x: number, lo: number, hi: number): number => (x < lo ? lo : x > hi ? hi : x);

/** 권역의 생존 인구 */
export function alive(r: RegionState): number {
  return r.S + r.E + r.I + r.L + r.R + r.V;
}

/** 기둥 결손: 기준선 아래로 내려간 정도 0..1 */
export function deficit(v: number): number {
  const from = T.pillar.deficitFrom;
  return v >= from ? 0 : (from - v) / from;
}

export function mkPillars(v: number): Pillars {
  return { food: v, energy: v, health: v, gov: v, info: v, logi: v, eco: v };
}

const CIV_WEIGHT: Record<PillarId, number> = {
  food: 0.2,
  energy: 0.18,
  health: 0.14,
  gov: 0.18,
  info: 0.1,
  logi: 0.2,
  eco: 0,
};

/** 문명 지수: 사람이 떠받치는 여섯 기둥의 가중 평균 */
export function civIndex(p: Pillars): number {
  return (
    p.food * CIV_WEIGHT.food +
    p.energy * CIV_WEIGHT.energy +
    p.health * CIV_WEIGHT.health +
    p.gov * CIV_WEIGHT.gov +
    p.info * CIV_WEIGHT.info +
    p.logi * CIV_WEIGHT.logi
  );
}

export function pushLog(w: World, kind: LogKind, code: string, args: Record<string, string | number> = {}): void {
  w.log.push({ t: w.tick, kind, code, args });
  if (w.log.length > 400) w.log.splice(0, 100);
}

export interface Ix {
  region: Map<string, number>;
  refuge: Map<string, number>;
  node: Map<string, NodeDef>;
  origin: Map<string, OriginDef>;
  project: Map<string, ProjectDef>;
  discovery: Map<string, DiscoveryDef>;
}

const cache = new WeakMap<Content, Ix>();

/** 콘텐츠 색인 (콘텐츠 객체마다 한 번만 만든다) */
export function ix(c: Content): Ix {
  let x = cache.get(c);
  if (!x) {
    x = {
      region: new Map(c.regions.map((r, i) => [r.id, i])),
      refuge: new Map(c.refuges.map((r, i) => [r.id, i])),
      node: new Map(c.bio.nodes.map((n) => [n.id, n])),
      origin: new Map(c.bio.origins.map((o) => [o.id, o])),
      project: new Map(c.bio.projects.map((p) => [p.id, p])),
      discovery: new Map(c.discoveries.map((d) => [d.id, d])),
    };
    cache.set(c, x);
  }
  return x;
}

export function cloneWorld(w: World): World {
  return typeof structuredClone === 'function' ? structuredClone(w) : (JSON.parse(JSON.stringify(w)) as World);
}
