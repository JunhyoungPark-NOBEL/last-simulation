import { useSyncExternalStore } from 'react';
import { callVerdict, cloneWorld, createWorld, judge, purchase, step } from '@lr/sim-core';
import type { PrepId, RunConfig, Verdict, World } from '@lr/sim-core';
import { ALERT_NAME, content, PHASE_NAME } from '@lr/content';
import { recordRun } from './codex';

/**
 * 시뮬레이션 세션. 시뮬레이션 상태(World)는 코어가 제자리에서 바꾸므로,
 * 화면은 version 숫자를 구독해 다시 그린다.
 */
export type Screen = 'setup' | 'play' | 'result' | 'earth';
/** 시작 화면에서 고르는 모드: 멸망 설계(리허설) · 살아남기(진짜 지구) */
export type Mode = 'destroy' | 'survive';

export interface Checkpoint {
  tick: number;
  label: string;
  world: World;
}

export interface Session {
  screen: Screen;
  mode: Mode;
  cfg: RunConfig;
  world: World | null;
  verdict: Verdict | null;
  speed: 1 | 2 | 3;
  paused: boolean;
  autoPause: boolean;
  /** 자동 정지의 이유 (화면 상단에 한 줄로 보인다) */
  pauseNote: string;
  checkpoints: Checkpoint[];
  tokens: number;
  selected: string | null;
  view: 'globe' | 'system';
  graphOpen: boolean;
  focusNode: string | null;
  /** 이번 판에서 도감에 처음 오른 취약점 */
  fresh: string[];
  error: string;
}

/**
 * 배속별 초당 틱 수 (1틱 = 하루).
 * 1배속은 하루에 1초 — 지구를 보며 다음 수를 궁리할 시간이 있어야 한다.
 * 기다리는 구간은 2·3배속으로 넘긴다. (시뮬레이션 날짜 기준의 밸런스와는 무관하다)
 */
const RATES = [0, 1, 3, 10];
const MAX_CHECKPOINTS = 10;

export const S: Session = {
  screen: 'setup',
  mode: 'destroy',
  cfg: { seed: 2031, prep: 'complacent', originId: 'O1', startRegion: 'af_e' },
  world: null,
  verdict: null,
  speed: 1,
  paused: true,
  autoPause: true,
  pauseNote: '',
  checkpoints: [],
  tokens: 0,
  selected: null,
  view: 'globe',
  graphOpen: false,
  focusNode: null,
  fresh: [],
  error: '',
};

let version = 0;
const listeners = new Set<() => void>();
/** 화면이 다시 그려지기 전에 먼저 불리는 감시자 (튜토리얼이 단계 조건을 확인한다) */
const watchers = new Set<() => void>();

function emit(): void {
  for (const w of watchers) w();
  version++;
  for (const l of listeners) l();
}

export function watch(fn: () => void): void {
  watchers.add(fn);
}

/** 세션 밖의 상태(튜토리얼 단계 등)가 바뀌었을 때 화면을 다시 그리게 한다. */
export function touch(): void {
  emit();
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** 세션을 구독한다. 돌려주는 숫자는 바뀔 때마다 오르는 판 번호다. */
export function useSession(): number {
  return useSyncExternalStore(subscribe, () => version);
}

function checkpoint(label: string): void {
  if (!S.world) return;
  const last = S.checkpoints[S.checkpoints.length - 1];
  // 며칠 사이에 겹친 사건은 한 체크포인트로 묶는다 (시간 막대에서 서로 가리지 않게)
  if (last && last.tick > 0 && S.world.tick - last.tick < 20) {
    last.label = `${last.label} · ${label}`;
    return;
  }
  S.checkpoints.push({ tick: S.world.tick, label, world: cloneWorld(S.world) });
  // 시작 시점은 남기고, 가장 오래된 것부터 버린다
  if (S.checkpoints.length > MAX_CHECKPOINTS) S.checkpoints.splice(1, 1);
}

export function setMode(mode: Mode): void {
  S.mode = mode;
  emit();
}

export function setScreen(screen: Screen): void {
  S.screen = screen;
  emit();
}

export function setConfig(patch: Partial<RunConfig>): void {
  S.cfg = { ...S.cfg, ...patch };
  const origin = content.bio.origins.find((o) => o.id === S.cfg.originId);
  const region = content.regions.find((r) => r.id === S.cfg.startRegion);
  if (origin && region && region.science < origin.minScience) {
    const ok = content.regions.find((r) => r.science >= origin.minScience);
    if (ok) S.cfg.startRegion = ok.id;
  }
  emit();
}

export function startRun(): void {
  try {
    S.world = createWorld(content, S.cfg);
  } catch (e) {
    S.error = e instanceof Error ? e.message : String(e);
    emit();
    return;
  }
  S.error = '';
  S.verdict = null;
  S.checkpoints = [];
  checkpoint('시작');
  S.tokens = content.preps[S.cfg.prep].tokens;
  S.paused = true;
  S.pauseNote = '';
  S.selected = null;
  S.view = 'globe';
  S.graphOpen = false;
  S.focusNode = null;
  S.fresh = [];
  S.screen = 'play';
  emit();
}

function finish(): void {
  if (!S.world) return;
  S.verdict = judge(S.world, content);
  S.fresh = recordRun(S.world, S.verdict);
  S.paused = true;
  S.graphOpen = false;
  S.screen = 'result';
}

/** n 틱 진행. 경보 격상·국면 전환 때 체크포인트를 남기고, 설정에 따라 멈춘다. */
export function advance(n: number): void {
  const w = S.world;
  if (!w) return;
  for (let i = 0; i < n; i++) {
    if (w.ended) break;
    const alert = w.alert;
    const phase = w.phase;
    step(w, content);
    let stop = '';
    if (w.alert > alert) {
      checkpoint(`경보 ${ALERT_NAME[w.alert]}`);
      stop = `경보 격상 — ${ALERT_NAME[w.alert]}. 인류의 대응이 바뀝니다.`;
    }
    if (w.phase !== phase) {
      checkpoint(PHASE_NAME[w.phase]);
      stop = `국면 전환 — ${PHASE_NAME[w.phase]}.`;
    }
    if (w.tick % 180 === 0) checkpoint('정기 기록');
    if (w.ended) {
      finish();
      break;
    }
    if (stop && S.autoPause) {
      S.paused = true;
      S.pauseNote = stop;
      break;
    }
  }
  emit();
}

export function togglePause(): void {
  if (!S.world || S.world.ended) return;
  S.paused = !S.paused;
  if (!S.paused) S.pauseNote = '';
  emit();
}

export function setSpeed(v: 1 | 2 | 3): void {
  S.speed = v;
  if (S.world && !S.world.ended) {
    S.paused = false;
    S.pauseNote = '';
  }
  emit();
}

export function setAutoPause(on: boolean): void {
  S.autoPause = on;
  emit();
}

export function buy(id: string): boolean {
  if (!S.world) return false;
  const ok = purchase(S.world, content, id);
  emit();
  return ok;
}

export function requestVerdict(): void {
  if (!S.world || S.world.ended) return;
  callVerdict(S.world);
  finish();
  emit();
}

/** 분기 토큰을 써서 체크포인트로 되감는다. 그 뒤의 체크포인트는 사라진다. */
export function rewind(index: number): void {
  const cp = S.checkpoints[index];
  if (!cp || S.tokens <= 0 || !S.world) return;
  if (cp.tick >= S.world.tick) return;
  S.tokens--;
  S.world = cloneWorld(cp.world);
  S.world.log.push({ t: S.world.tick, kind: 'info', code: 'rewind', args: { tick: cp.tick } });
  S.checkpoints = S.checkpoints.slice(0, index + 1);
  S.paused = true;
  S.pauseNote = `D+${cp.tick} 시점으로 되감았습니다.`;
  emit();
}

export function selectRegion(id: string | null): void {
  S.selected = id;
  emit();
}

export function setView(v: 'globe' | 'system'): void {
  S.view = v;
  emit();
}

export function openGraph(nodeId?: string): void {
  S.graphOpen = true;
  if (nodeId) S.focusNode = nodeId;
  emit();
}

export function closeGraph(): void {
  S.graphOpen = false;
  emit();
}

export function focusNode(id: string | null): void {
  S.focusNode = id;
  emit();
}

export function toSetup(): void {
  S.screen = 'setup';
  S.world = null;
  S.verdict = null;
  S.paused = true;
  emit();
}

/** 한 판 더: 같은 설정, 다음 시드 */
export function again(): void {
  S.cfg = { ...S.cfg, seed: S.cfg.seed + 1 };
  startRun();
}

export function setPrep(prep: PrepId): void {
  setConfig({ prep });
}

// ───────── 게임 루프 ─────────

let last = 0;
let acc = 0;

function frame(ts: number): void {
  const w = S.world;
  if (S.screen === 'play' && w && !S.paused && !w.ended && !S.graphOpen) {
    const dt = Math.min(0.1, (ts - last) / 1000);
    acc += dt * RATES[S.speed];
    const n = Math.min(Math.floor(acc), 6);
    if (n > 0) {
      acc -= Math.floor(acc);
      advance(n);
    }
  } else {
    acc = 0;
  }
  last = ts;
  requestAnimationFrame(frame);
}

if (typeof requestAnimationFrame === 'function') requestAnimationFrame(frame);

// 개발용 손잡이: 브라우저 콘솔에서 상태를 들여다보고 틱을 넘길 수 있다
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__lr = { S, advance, buy, startRun, setConfig, requestVerdict, rewind };
}
