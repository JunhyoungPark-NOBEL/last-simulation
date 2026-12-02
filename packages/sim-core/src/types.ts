/**
 * 《라스트시뮬레이션》 시뮬레이션 코어 — 공용 타입.
 *
 * 규칙: World(실행 상태)는 전부 JSON 으로 직렬화할 수 있어야 한다.
 *       Content(정적 데이터)는 상태에 넣지 않고 매 호출에 인자로 넘긴다.
 */

// ───────── 세계 모델 ─────────

export const PILLAR_IDS = ['food', 'energy', 'health', 'gov', 'info', 'logi', 'eco'] as const;
/** 일곱 기둥: 식량·에너지·보건·통치·정보·물류·생태 */
export type PillarId = (typeof PILLAR_IDS)[number];
export type Pillars = Record<PillarId, number>;

export type Income = 'high' | 'mid' | 'low';
export type Climate = 'cold' | 'temperate' | 'arid' | 'tropical';
export type LinkKind = 'land' | 'sea' | 'air';

export interface RegionDef {
  id: string;
  name: string;
  lat: number;
  lon: number;
  /** 인구 (명) */
  pop: number;
  income: Income;
  climate: Climate;
  /** 도시화율 0..1 */
  urban: number;
  /** 이동·교역 허브 지수 0..1 */
  hub: number;
  /** 과학 역량 0..1 */
  science: number;
  /** 식량 수입 의존도 0..1 */
  importDep: number;
  hemisphere: 'N' | 'S';
}

export interface LinkDef {
  a: string;
  b: string;
  kind: LinkKind;
  /** 연결 강도 0..1 */
  w: number;
}

export interface RefugeDef {
  id: string;
  name: string;
  lat: number;
  lon: number;
  pop: number;
  /** 격리 수준 1(느슨) ~ 4(거의 닿지 않음) */
  isolation: 1 | 2 | 3 | 4;
  /** 자급률 0..1 */
  selfSufficiency: number;
  /** 가장 가까운 권역 (유입·보급의 출처) */
  near: string;
  /** near 권역의 보급에 의존하는가 */
  supplied: boolean;
  /** 문명 재건에 필요한 지식·설비를 지녔는가 */
  knowledge: boolean;
  note: string;
}

// ───────── 난이도: 세계 준비도 ─────────

export type PrepId = 'complacent' | 'current' | 'awakened' | 'fortress';

export interface PrepDef {
  id: PrepId;
  name: string;
  blurb: string;
  /** 예방층: 감시·조기 탐지 역량 (소득별) */
  prevent: Record<Income, number>;
  /** 대응층: 개입이 실제로 줄일 수 있는 전파의 상한 (소득별) */
  respond: Record<Income, number>;
  /** 회복력층: 기둥 연쇄 완충과 복구 속도 (소득별) */
  resilience: Record<Income, number>;
  detection: number;
  coordination: number;
  projectSpeed: number;
  /** 분기 토큰 수 */
  tokens: number;
  rewardMult: number;
  /** 취약점 하나가 주는 통찰의 배율. 단단한 세계일수록 뚫린 자리 하나가 더 많은 것을 알려 준다. (기본 1) */
  insightMult?: number;
}

// ───────── 생물 계열 ─────────

export interface BioTraits {
  /** 하루 전파율 */
  beta: number;
  /** 기본 치명률 (감염자 중 사망 비율) */
  ifr: number;
  ifrMult: number;
  latentDays: number;
  infectiousDays: number;
  /** 무증상 비율 */
  asym: number;
  /** 긴 잠복기로 가려지는 비율 */
  incubHide: number;
  /** 거리두기를 무력화하는 정도 */
  aerosol: number;
  envPersist: number;
  coldAdapt: number;
  tropicAdapt: number;
  drift: number;
  /** 하루 면역 소실률 */
  waning: number;
  delayed: number;
  /** 회복자 중 만성 후유 비율 */
  chronic: number;
  healthLoad: number;
  hcwAttrition: number;
  /** 식량 기둥 직접 타격 */
  crop: number;
  /** 피난처 도달 수준 (격리 수준 이하까지 닿는다) */
  reach: number;
  mimic: number;
  diagEvasion: number;
  fatigueBoost: number;
  misinfo: number;
  govCascade: number;
  supplyCascade: number;
  /** 이후 노드 비용 배율 */
  costMult: number;
  reservoir: number;
}

export type TraitKey = keyof BioTraits;

export type Branch = 'origin' | 'spread' | 'terminal' | 'conceal' | 'cascade';
export type Tier = 1 | 2 | 3 | 4;
export type Grade = 'D' | 'C' | 'B' | 'A' | 'S';
export const GRADE_RANK: Record<Grade, number> = { D: 0, C: 1, B: 2, A: 3, S: 4 };

export interface NodeEffect {
  trait: TraitKey;
  op: 'add' | 'mul' | 'set';
  value: number;
}

export interface NodeDef {
  id: string;
  /** 기획서 표기 (예: B-S1) */
  code: string;
  name: string;
  branch: Branch;
  tier: Tier;
  cost: number;
  /** 발원 노드(시작 선택)인가 — 구매 불가 */
  isOrigin?: boolean;
  requires?: string[];
  requiresAny?: string[];
  excludes?: string[];
  /** 지정된 발원에서만 열린다 */
  origins?: string[];
  effects: NodeEffect[];
  /** 획득 즉시 오르는 노출 */
  exposure?: number;
  /** 획득 시 깎이는 개연성 */
  plausibility?: number;
  /** 획득 즉시 한 번 실행되는 사건 */
  trigger?: 'multiSeed';
  /** 인과 문장 (간선 설명) */
  causal: string;
  desc: string;
  /** 인류 쪽의 맞대응 — 현실에서 진행 중인 대비 */
  counter: string;
  /** 인과 그래프 격자 좌표 [열, 행] */
  pos: [number, number];
}

export interface OriginDef {
  /** 대응하는 발원 노드 id 와 같다 */
  id: string;
  name: string;
  scenario: string;
  desc: string;
  traits: Partial<BioTraits>;
  /** 시작 감염자 수 */
  seed: number;
  /** 시작 개연성 */
  plausBase: number;
  /** 이 시나리오의 목표 등급 */
  goal: Grade;
  /** 계열별 현실 상한 — 이 등급을 넘기면 '공상'으로 감점 */
  cap: Grade;
  /** 발원 권역에 필요한 최소 과학 역량 */
  minScience: number;
}

export type DefenseLayer = 'prevent' | 'respond' | 'resilience';

export interface ProjectDef {
  id: string;
  name: string;
  layer: DefenseLayer;
  work: number;
  minAlert: AlertLevel;
  requires?: string[];
  desc: string;
}

export interface DiscoveryDef {
  /** 기본 id. 실제 발견 id 는 `id` 또는 `id:인자` */
  id: string;
  title: string;
  text: string;
  reward: number;
  cat: 'spread' | 'detect' | 'cascade' | 'response' | 'refuge' | 'toll';
  /** 살아남기 모드에서 이 취약점이 여는 방어 연구 (예고) */
  defense: string;
}

export interface Content {
  regions: RegionDef[];
  links: LinkDef[];
  refuges: RefugeDef[];
  preps: Record<PrepId, PrepDef>;
  bio: {
    origins: OriginDef[];
    nodes: NodeDef[];
    projects: ProjectDef[];
  };
  discoveries: DiscoveryDef[];
}

// ───────── 실행 상태 ─────────

export type AlertLevel = 0 | 1 | 2 | 3 | 4;
export type Phase = 1 | 2 | 3 | 4;

export interface RunConfig {
  seed: number;
  prep: PrepId;
  originId: string;
  startRegion: string;
  /** 관측 기간 (틱 = 일). 생략하면 기본값 */
  horizon?: number;
}

export interface RegionState {
  id: string;
  pop0: number;
  /** 감수성 / 잠복 / 감염 / 말기 / 회복 / 접종 */
  S: number;
  E: number;
  I: number;
  L: number;
  R: number;
  V: number;
  /** 만성 후유 인원 (회복자의 부분집합) */
  C: number;
  deadDisease: number;
  deadCollapse: number;
  cumInf: number;
  /** 첫 유입 틱 (-1 = 아직) */
  seededAt: number;
  /** 오늘의 병사 / 붕괴사 */
  dToday: number;
  cToday: number;
  pillars: Pillars;
  base: Pillars;
  stress: Pillars;
  /** 기둥별 경고 수준 0 정상 / 1 위태 / 2 붕괴 */
  warn: Pillars;
  civ: number;
  collapsed: boolean;
  fatigue: number;
  compliance: number;
  distancing: number;
  /** 실제 전파 억제율 */
  mitigation: number;
  border: number;
  /** 드러난 감염자 수 */
  visI: number;
  hcwBurn: number;
  overload: number;
  /** 숙주 소진 계수 (1 = 영향 없음) */
  exhaust: number;
  peakI: number;
  wave: number;
  wavePeak: number;
}

export interface RefugeState {
  id: string;
  pop: number;
  infected: boolean;
  infectedAt: number;
  cut: boolean;
}

export type ProjectStatus = 'hidden' | 'locked' | 'active' | 'done' | 'blocked';

export interface ProjectState {
  id: string;
  progress: number;
  /** 완료에 필요한 작업량 (노드 효과로 늘어날 수 있다) */
  need: number;
  status: ProjectStatus;
  startedAt: number;
  doneAt: number;
  /** 직전 틱의 진척 속도 */
  rate: number;
}

export interface HumanityState {
  identified: boolean;
  diagnostics: boolean;
  therapy: boolean;
  vaccine: boolean;
  vaccineEff: number;
  supplyPlan: boolean;
  refugeSealed: boolean;
  eradication: boolean;
  driftCount: number;
  variantPending: boolean;
}

export type LogKind = 'info' | 'alert' | 'discovery' | 'project' | 'pillar' | 'node' | 'refuge' | 'end';

export interface LogEntry {
  t: number;
  kind: LogKind;
  code: string;
  args: Record<string, string | number>;
}

export interface HistoryPoint {
  t: number;
  active: number;
  cum: number;
  dead: number;
  alive: number;
  civ: number;
  exposure: number;
}

export type EndReason = 'horizon' | 'extinct' | 'burnout' | 'called';

export interface WorldStats {
  pop0: number;
  refugePop0: number;
  alive: number;
  dead: number;
  cumInf: number;
  active: number;
  visCases: number;
  /** 최근 드러난 사망 (감쇠 누적) */
  visDeaths: number;
  deathsToday: number;
  tradeHealth: number;
  civ: number;
  collapsedRegions: number;
  seededRegions: number;
  exhaustion: number;
  science: number;
  refugeAlive: number;
}

export interface World {
  v: 1;
  cfg: RunConfig & { horizon: number };
  tick: number;
  /** 시드 난수 상태 */
  rng: number;
  insight: number;
  insightEarned: number;
  /** 배율 때문에 생긴 통찰의 소수 부분 (다음 발견으로 넘긴다) */
  insightCarry: number;
  insightSpent: number;
  exposure: number;
  alert: AlertLevel;
  /** 각 경보 단계에 처음 도달한 틱 (-1 = 아직) */
  alertAt: number[];
  plausibility: number;
  t4Count: number;
  phase: Phase;
  owned: string[];
  traits: BioTraits;
  regions: RegionState[];
  refuges: RefugeState[];
  projects: ProjectState[];
  hum: HumanityState;
  /** 발견한 취약점: id → 발견 틱 */
  found: Record<string, number>;
  log: LogEntry[];
  history: HistoryPoint[];
  stats: WorldStats;
  /** 감염 없는 날이 이어진 일수 */
  quiet: number;
  ended: null | { reason: EndReason; tick: number };
}

// ───────── 판정 ─────────

export interface Verdict {
  grade: Grade;
  goal: Grade;
  cap: Grade;
  achieved: boolean;
  overCap: boolean;
  score: number;
  parts: {
    base: number;
    plausibility: number;
    stealth: number;
    prep: number;
  };
  deadFrac: number;
  aliveFrac: number;
  collapsedFrac: number;
  recoverability: number;
  viableRefuges: number;
  reason: EndReason | 'running';
  tick: number;
}
