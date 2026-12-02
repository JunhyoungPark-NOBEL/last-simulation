/**
 * 살아남기 모드(진짜 지구)의 자료형.
 * 상태(Earth)는 전부 JSON 으로 저장할 수 있고, 정의(시설·연구·직군·전개 카드)는 data.ts 에 따로 둔다.
 */

/** 방어의 네 층. 층마다 위험 계기판의 한 칸을 낮춘다. */
export type Layer = 'prevent' | 'detect' | 'respond' | 'resil';
/** 위기 조우의 기술 계통 */
export type Family = 'detect' | 'contain' | 'relieve' | 'persuade' | 'push';
export type Stat = 'expertise' | 'field' | 'persuasion' | 'composure';
export type ClassId = 'epi' | 'neg' | 'earth' | 'orbit' | 'align' | 'comm' | 'sys' | 'rescue';
/** 시설 효과가 따라가는 권역의 특성 */
export type Trait = 'hub' | 'science' | 'pop' | 'cold' | 'tropical';
export type FacilityCat = Layer | 'science' | 'memorial';

/** 위기 조우에 얹히는 덤. 시설과 연구가 준다. */
export interface Perk {
  /** 돌파 효과 배수에 더한다 (0.1 = +10%) */
  push?: number;
  /** 봉쇄 효과 배수에 더한다 */
  contain?: number;
  /** 협조의 시작값에 더한다 */
  coop?: number;
  /** 기세의 시작값에서 뺀다 */
  calmStart?: number;
  /** 조용한 해에 신뢰가 깎이는 것을 줄인다 */
  calm?: number;
  /** 「잦은 변이」처럼 해결을 되돌리는 전개의 효과를 절반으로 */
  antiDrift?: boolean;
}

export interface FacilityDef {
  id: string;
  name: string;
  cat: FacilityCat;
  cost: number;
  /** 층 점수 = base + k × 권역 특성 */
  layer?: Layer;
  base?: number;
  by?: Trait;
  k?: number;
  /** 해마다 얻는 과학 */
  science?: number;
  /** 외딴 권역에만 지을 수 있다 */
  remoteOnly?: boolean;
  /** 흉터를 지운다 */
  heals?: boolean;
  /** 한 채마다 주는 덤과, 그 덤이 쌓이는 최대 채 수 */
  perk?: Perk;
  perkCap?: number;
  desc: string;
}

/** 방어 연구를 여는 열쇠: 멸망 설계에서 찾은 취약점, 또는 써 본 특성 */
export interface Need {
  disc?: string;
  node?: string;
}

export interface ResearchDef {
  id: string;
  name: string;
  layer: Layer;
  pts: number;
  /** 과학 비용 */
  cost: number;
  /** 불편한 조치일수록 신뢰가 든다 */
  trust?: number;
  need: Need;
  perk?: Perk;
  desc: string;
}

export interface SkillDef {
  id: string;
  name: string;
  family: Family;
  ap: 1 | 2;
  stat: Stat;
  power: number;
  /** 탐지: 밝히는 장 수 (기본 1) */
  reveal?: number;
  /** 덤으로 피해를 덜어 낸다 */
  heal?: number;
  /** 쓰면 협조가 깎인다 */
  coopCost?: number;
  /** 가려진 전개라도 협조를 깎는 효과를 막는다 */
  shield?: boolean;
  text: string;
}

export type Passive =
  | { kind: 'layer'; layer: Layer }
  | { kind: 'science' }
  | { kind: 'budget' }
  | { kind: 'calm' };

export interface ClassDef {
  id: ClassId;
  name: string;
  /** 수호자의 이름 (직군마다 한 명) */
  person: string;
  field: string;
  base: Record<Stat, number>;
  growth: Record<Stat, number>;
  passive: Passive;
  passiveText: string;
  skills: SkillDef[];
}

export type Special =
  | { kind: 'fog' }
  | { kind: 'jam' }
  | { kind: 'pierce' }
  | { kind: 'surge'; v: number }
  | { kind: 'coop'; v: number }
  | { kind: 'damage'; v: number; coop?: number }
  | { kind: 'project'; v: number }
  | { kind: 'tire' };

/** 전개 카드. 멸망 설계의 특성 하나가 그대로 위기의 수로 나온다. */
export interface CardDef {
  /** 생물 특성 id (이름은 그 특성의 이름을 쓴다) */
  node: string;
  phase: 1 | 2 | 3;
  push: number;
  special?: Special;
  /** 이 계통의 기술을 쓰면 특수 효과를 막는다 (카드가 보일 때만) */
  counter?: Family;
  /** 특수 효과 한 줄 */
  text: string;
  /** 이 시나리오에서만 나온다 */
  only?: ScenarioId;
}

export type ScenarioId = 'natural' | 'leak' | 'engineered';

// ───────── 상태 ─────────

/** 멸망 설계(리허설)에서 건너오는 지식 */
export interface Knowledge {
  /** 찾은 취약점의 기본 id */
  found: string[];
  /** 써 본 특성 id (발원 포함) */
  nodes: string[];
  runs: number;
}

export interface Guardian {
  cls: ClassId;
  level: number;
  xp: number;
  /** 0..100. 100 이면 소진 */
  stress: number;
  battles: number;
}

export interface EarthRegion {
  /** 지은 시설 id (슬롯 순서) */
  fac: string[];
  /** 흉터 0..3. 하나마다 그 권역 시설의 효과가 25% 준다 */
  scar: number;
}

export interface BattleCard {
  node: string;
  /** 리허설에서 써 본 특성이면 처음부터 보인다 */
  open: boolean;
}

export type Outcome = 'perfect' | 'held' | 'hurt' | 'disaster';
export type Grade = 'C' | 'B' | 'A' | 'S';

export interface BattleLine {
  round: number;
  code: string;
  args: Record<string, string | number>;
}

export interface Crisis {
  scenario: ScenarioId;
  tier: 1 | 2 | 3;
  /** 발원 권역과 영향권 */
  regions: string[];
  stage: 'team' | 'fight' | 'done';
  team: ClassId[];
  round: number;
  maxRounds: number;
  /** 기세 0..100. 100 이면 참사 */
  momentum: number;
  /** 피해 0..100 */
  damage: number;
  /** 협조 0..100. 봉쇄의 효과를 좌우한다 */
  coop: number;
  /** 해결 프로젝트 진척 */
  project: number;
  goal: number;
  deck: BattleCard[];
  ap: number;
  /** 이번 라운드에 쌓은 차단 */
  block: number;
  /** 이번 라운드 전개의 기세를 깎은 양 */
  weaken: number;
  /** 이번 라운드에 이미 쓴 기술 (`직군:기술`). 같은 기술은 한 라운드에 한 번만 쓴다 */
  used: string[];
  /** 이번 라운드에 쓴 기술 계통 */
  families: Family[];
  /** 가려진 전개라도 협조 깎임을 막는다 */
  shield: boolean;
  /** 다음 전개에 얹히는 기세 */
  surge: number;
  /** 다음 라운드의 행동력 감소 */
  tired: number;
  /** 시설·연구가 준 덤 (조우를 시작할 때 굳힌다) */
  bonus: { push: number; contain: number; antiDrift: boolean };
  log: BattleLine[];
  outcome: Outcome | null;
  grade: Grade | null;
}

export interface TrustLine {
  code: string;
  v: number;
}

export interface Report {
  year: number;
  event: 'quiet' | 'blocked' | 'crisis';
  /** 징후가 있었던 권역 */
  region: string;
  outcome: Outcome | null;
  grade: Grade | null;
  income: { base: number; trust: number; growth: number; upkeep: number; guardians: number; total: number };
  science: number;
  trust: TrustLine[];
  /** 한 해 전과 지금의 세기 멸망 확률 */
  riskBefore: number;
  riskAfter: number;
  levelUps: ClassId[];
  /** 흉터가 생긴 권역 */
  scarred: string[];
  /** 잃은 시설 수 */
  lost: number;
  healed: number;
}

export type Ending = 'safe' | 'fragile' | 'survived' | 'extinct';

export interface Earth {
  v: 1;
  seed: number;
  /** 시드 난수의 상태 (저장과 함께 이어진다) */
  rng: number;
  year: number;
  phase: 'plan' | 'crisis' | 'report' | 'ended';
  actions: number;
  budget: number;
  science: number;
  /** 0..100 */
  trust: number;
  regions: EarthRegion[];
  research: string[];
  guardians: Guardian[];
  known: Knowledge;
  /** 아무 일도 없던 해가 이어진 햇수 (예방의 역설) */
  quiet: number;
  crisis: Crisis | null;
  report: Report | null;
  ending: Ending | null;
  /** 시작할 때의 세기 멸망 확률 */
  risk0: number;
  /** 위기가 닥치기 직전의 세기 멸망 확률 (보고서에 쓴다) */
  riskMark: number;
  stats: {
    crises: number;
    perfect: number;
    held: number;
    hurt: number;
    disaster: number;
    blocked: number;
    built: number;
    lost: number;
  };
  /** 해마다의 세기 멸망 확률 (그래프용) */
  history: Array<{ year: number; risk: number }>;
}
