import type { Verdict, World } from '@lr/sim-core';

/**
 * 도감(취약점 기록). 브라우저 로컬 저장소에 남는다.
 * 살아남기 모드(3단계)에서는 이 기록이 방어 연구의 열쇠가 된다.
 */
const KEY = 'lr.codex.v1';

export interface Codex {
  v: 1;
  runs: number;
  /** 취약점 id → 발견한 판 수 */
  found: Record<string, number>;
  /** 발원|준비도 → 최고 기록 */
  best: Record<string, { grade: string; score: number }>;
}

const empty = (): Codex => ({ v: 1, runs: 0, found: {}, best: {} });

export function loadCodex(): Codex {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return empty();
    const data = JSON.parse(raw) as Codex;
    if (!data || data.v !== 1 || typeof data.found !== 'object') return empty();
    return { ...empty(), ...data };
  } catch {
    return empty();
  }
}

function save(c: Codex): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    // 저장소를 쓸 수 없으면 이번 판의 기록만 화면에 보여 준다
  }
}

/** 한 판의 결과를 도감에 더하고, 이번에 처음 찾은 취약점 id 를 돌려준다. */
export function recordRun(w: World, v: Verdict): string[] {
  const codex = loadCodex();
  const fresh: string[] = [];
  for (const id of Object.keys(w.found)) {
    if (!codex.found[id]) fresh.push(id);
    codex.found[id] = (codex.found[id] ?? 0) + 1;
  }
  codex.runs++;
  const key = `${w.cfg.originId}|${w.cfg.prep}`;
  const prev = codex.best[key];
  if (!prev || v.score > prev.score) codex.best[key] = { grade: v.grade, score: v.score };
  save(codex);
  return fresh;
}
