import type { Verdict, World } from '@lr/sim-core';

/**
 * 도감(취약점 기록). 브라우저 로컬 저장소에 남는다.
 * 살아남기 모드에서는 이 기록이 방어 연구의 열쇠가 되고, 써 본 특성은 위기의 전개를 미리 보게 한다.
 */
const KEY = 'lr.codex.v1';

export interface Codex {
  v: 1;
  runs: number;
  /** 취약점 id → 발견한 판 수 */
  found: Record<string, number>;
  /** 발원|준비도 → 최고 기록 */
  best: Record<string, { grade: string; score: number }>;
  /** 특성 id → 써 본 판 수 (발원 포함) */
  nodes: Record<string, number>;
}

const empty = (): Codex => ({ v: 1, runs: 0, found: {}, best: {}, nodes: {} });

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
  for (const id of w.owned) codex.nodes[id] = (codex.nodes[id] ?? 0) + 1;
  codex.runs++;
  const key = `${w.cfg.originId}|${w.cfg.prep}`;
  const prev = codex.best[key];
  if (!prev || v.score > prev.score) codex.best[key] = { grade: v.grade, score: v.score };
  save(codex);
  return fresh;
}

/** 살아남기 모드로 건너가는 지식: 찾은 취약점(기본 id), 써 본 특성, 리허설 횟수 */
export function knowledge(): { found: string[]; nodes: string[]; runs: number } {
  const codex = loadCodex();
  const found = [...new Set(Object.keys(codex.found).map((id) => id.split(':')[0]))];
  const nodes = new Set(Object.keys(codex.nodes));
  // 예전 기록에는 써 본 특성이 없다. 해 본 시나리오(발원)만큼은 최고 기록에서 되살린다
  for (const key of Object.keys(codex.best)) nodes.add(key.split('|')[0]);
  return { found, nodes: [...nodes], runs: codex.runs };
}
