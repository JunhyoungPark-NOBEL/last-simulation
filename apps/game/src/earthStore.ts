import { content } from '@lr/content';
import {
  build,
  concludeCrisis,
  createEarth,
  demolish,
  doResearch,
  endRound,
  nextYear,
  passYear,
  recruit,
  rest,
  setTeam,
  syncKnowledge,
  train,
  useSkill,
} from '@lr/survival';
import type { ClassId, Earth, SyncResult } from '@lr/survival';
import { knowledge } from './codex';
import { S, touch } from './session';

/**
 * 살아남기 모드의 세션. 진짜 지구는 하나뿐이고(되감기 없음), 바뀔 때마다 기기에 저장한다.
 * 규칙은 전부 @lr/survival 에 있고, 여기서는 부르고 저장하고 화면을 다시 그리게 할 뿐이다.
 */
const KEY = 'lr.earth.v1';
const INTRO = 'lr.earth.intro';

export interface EarthSession {
  earth: Earth | null;
  /** 고른 권역의 번호 */
  sel: number | null;
  /** 리허설에서 건너온 것 (들어올 때 한 번 알린다) */
  sync: SyncResult | null;
  intro: boolean;
}

export const ES: EarthSession = { earth: null, sel: null, sync: null, intro: false };

function read(): Earth | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const e = JSON.parse(raw) as Earth;
    if (!e || e.v !== 1 || !Array.isArray(e.regions) || e.regions.length !== content.regions.length) return null;
    return e;
  } catch {
    return null;
  }
}

function save(): void {
  try {
    if (ES.earth) localStorage.setItem(KEY, JSON.stringify(ES.earth));
  } catch {
    // 저장소를 쓸 수 없으면 이번에 켜 둔 동안만 이어진다
  }
}

function commit(): void {
  save();
  touch();
}

/** 저장된 지구가 있는가 (시작 화면의 '이어 하기') */
export function peekEarth(): Earth | null {
  return ES.earth ?? read();
}

function enter(e: Earth): void {
  ES.earth = e;
  ES.sel = null;
  const r = syncKnowledge(e, knowledge());
  ES.sync = r.unlocked > 0 || r.xp > 0 ? r : null;
  S.screen = 'earth';
  commit();
}

export function openEarth(): void {
  const e = ES.earth ?? read();
  if (e) enter(e);
  else newEarth();
}

export function newEarth(): void {
  // 시드는 새 지구를 만들 때 한 번만 정한다 (그 뒤로는 같은 조작이 같은 결과를 낸다)
  const seed = Math.floor(Date.now() % 2147483647);
  let seen = false;
  try {
    seen = localStorage.getItem(INTRO) === '1';
  } catch {
    seen = false;
  }
  ES.intro = !seen;
  enter(createEarth(content, seed, knowledge()));
}

export function closeIntro(): void {
  ES.intro = false;
  try {
    localStorage.setItem(INTRO, '1');
  } catch {
    // 다음에 한 번 더 보일 뿐이다
  }
  touch();
}

export function showIntro(): void {
  ES.intro = true;
  touch();
}

export function dismissSync(): void {
  ES.sync = null;
  touch();
}

export function leaveEarth(mode: 'destroy' | 'survive' = 'survive'): void {
  save();
  S.mode = mode;
  S.screen = 'setup';
  touch();
}

export function selectEarthRegion(i: number | null): void {
  ES.sel = i;
  touch();
}

const E = (): Earth | null => ES.earth;

export function doBuild(i: number, id: string): boolean {
  const e = E();
  const ok = !!e && build(e, content, i, id);
  commit();
  return ok;
}

export function doDemolish(i: number, slot: number): void {
  const e = E();
  if (e) demolish(e, i, slot);
  commit();
}

export function research(id: string): boolean {
  const e = E();
  const ok = !!e && doResearch(e, id);
  commit();
  return ok;
}

export function hire(cls: ClassId): void {
  const e = E();
  if (e) recruit(e, cls);
  commit();
}

export function trainGuardian(cls: ClassId): void {
  const e = E();
  if (e) train(e, cls);
  commit();
}

export function restGuardian(cls: ClassId): void {
  const e = E();
  if (e) rest(e, cls);
  commit();
}

export function passTheYear(): void {
  const e = E();
  if (!e) return;
  ES.sel = null;
  passYear(e, content);
  commit();
}

export function closeReport(): void {
  const e = E();
  if (e) nextYear(e, content);
  commit();
}

export function startFight(team: ClassId[]): void {
  const e = E();
  if (e) setTeam(e, team);
  commit();
}

export function skill(cls: ClassId, id: string): boolean {
  const e = E();
  const ok = !!e && useSkill(e, cls, id);
  commit();
  return ok;
}

export function finishRound(): void {
  const e = E();
  if (e) endRound(e);
  commit();
}

export function finishCrisis(): void {
  const e = E();
  if (e) concludeCrisis(e, content);
  commit();
}

// 개발용 손잡이
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__earth = { ES, passTheYear, closeReport, finishRound, finishCrisis, skill, startFight };
}
