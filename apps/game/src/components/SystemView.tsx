import { DEPS, PILLAR_IDS, T, alive, deficit } from '@lr/sim-core';
import type { Content, PillarId, Pillars, World } from '@lr/sim-core';
import { PILLAR_NAME } from '@lr/content';

interface Props {
  world: World;
  content: Content;
  selected: string | null;
  onSelect: (id: string | null) => void;
}

const POS: Record<PillarId, [number, number]> = {
  info: [200, 70],
  gov: [420, 70],
  energy: [90, 215],
  logi: [310, 215],
  food: [530, 215],
  health: [200, 360],
  eco: [420, 360],
};

const R = 38;

function statusOf(v: number): string {
  if (v < T.pillar.collapse) return '붕괴';
  if (v < T.pillar.warn) return '위태';
  if (v < T.pillar.deficitFrom) return '결손';
  return '';
}

/**
 * 시스템 보기: 일곱 기둥의 의존망.
 * 화살표는 "기대는 방향"의 반대, 곧 결손이 번지는 방향이다.
 * 기준선(T.pillar.deficitFrom) 아래로 내려간 기둥에서 나가는 간선이 주황으로 켜진다.
 */
export function SystemView({ world, content, selected, onSelect }: Props) {
  const si = selected ? content.regions.findIndex((d) => d.id === selected) : -1;
  let values: Pillars;
  let stress: Pillars | null = null;
  let title: string;
  if (si >= 0) {
    values = world.regions[si].pillars;
    stress = world.regions[si].stress;
    title = content.regions[si].name;
  } else {
    const sum: Pillars = { food: 0, energy: 0, health: 0, gov: 0, info: 0, logi: 0, eco: 0 };
    let wsum = 0;
    world.regions.forEach((r) => {
      wsum += r.pop0;
      for (const p of PILLAR_IDS) sum[p] += r.pillars[p] * r.pop0;
    });
    for (const p of PILLAR_IDS) sum[p] /= wsum;
    values = sum;
    title = '세계 평균';
  }

  const edges: Array<{ from: PillarId; to: PillarId; w: number; def: number }> = [];
  for (const to of PILLAR_IDS) {
    for (const from of PILLAR_IDS) {
      const w = DEPS[to][from];
      if (w) edges.push({ from, to, w, def: deficit(values[from]) });
    }
  }

  return (
    <div className="system">
      <div className="system-graph">
        <div className="system-title">
          <b>{title}</b>
          <span className="dim small">일곱 기둥</span>
          {si >= 0 && (
            <button className="link-btn" onClick={() => onSelect(null)}>
              세계 평균
            </button>
          )}
        </div>
        <svg viewBox="0 0 620 430" role="img" aria-label="일곱 기둥의 의존망">
          <defs>
            <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" style={{ fill: 'var(--ink-50)' }} />
            </marker>
            <marker id="arr-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M0,0 L10,5 L0,10 z" style={{ fill: 'var(--sig)' }} />
            </marker>
          </defs>
          {edges.map((e) => {
            const [x1, y1] = POS[e.from];
            const [x2, y2] = POS[e.to];
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.hypot(dx, dy);
            const ux = dx / len;
            const uy = dy / len;
            // 양방향 간선이 겹치지 않도록 살짝 비껴 긋는다
            const ox = -uy * 6;
            const oy = ux * 6;
            const hot = e.def > 0.02;
            return (
              <line
                key={`${e.from}-${e.to}`}
                x1={x1 + ux * (R + 4) + ox}
                y1={y1 + uy * (R + 4) + oy}
                x2={x2 - ux * (R + 10) + ox}
                y2={y2 - uy * (R + 10) + oy}
                className={hot ? 'edge hot' : 'edge'}
                strokeWidth={1 + e.w * 5}
                strokeOpacity={hot ? 0.35 + 0.65 * e.def : 0.3}
                markerEnd={hot ? 'url(#arr-hot)' : 'url(#arr)'}
              />
            );
          })}
          {PILLAR_IDS.map((p) => {
            const [x, y] = POS[p];
            const v = values[p];
            const frac = Math.max(0, Math.min(1, v / 100));
            const circ = 2 * Math.PI * R;
            const st = statusOf(v);
            const level = v < T.pillar.collapse ? ' hot' : v < T.pillar.warn ? ' warn' : v < T.pillar.deficitFrom ? ' low' : '';
            return (
              <g key={p} className={`pillar${level}`}>
                <circle cx={x} cy={y} r={R} className="pillar-bg" />
                <circle
                  cx={x}
                  cy={y}
                  r={R}
                  className="pillar-arc"
                  strokeDasharray={`${circ * frac} ${circ}`}
                  transform={`rotate(-90 ${x} ${y})`}
                />
                <text x={x} y={y - 6} className="pillar-name">
                  {PILLAR_NAME[p]}
                </text>
                <text x={x} y={y + 13} className="pillar-val">
                  {v.toFixed(0)}
                </text>
                {st && (
                  <text x={x} y={y + R + 16} className="pillar-status">
                    {st}
                  </text>
                )}
                {stress && stress[p] > 0.02 && (
                  <text x={x} y={y - R - 8} className="pillar-stress">
                    부담 −{Math.round(stress[p] * 100)}%
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        <div className="system-note">
          화살표는 결손이 번지는 방향. 굵을수록 강하게 기댑니다.
        </div>
      </div>

      <div className="heat">
        <div className="heat-head">
          <span className="heat-name">권역</span>
          {PILLAR_IDS.map((p) => (
            <span key={p} className="heat-cell">
              {PILLAR_NAME[p].slice(0, 2)}
            </span>
          ))}
          <span className="heat-cell wide">생존</span>
        </div>
        <div className="heat-body">
          {content.regions.map((d, i) => {
            const r = world.regions[i];
            return (
              <button key={d.id} className={`heat-row${selected === d.id ? ' on' : ''}${r.collapsed ? ' down' : ''}`} onClick={() => onSelect(d.id)}>
                <span className="heat-name">
                  {r.collapsed ? '✕ ' : ''}
                  {d.name}
                </span>
                {PILLAR_IDS.map((p) => {
                  const v = r.pillars[p];
                  const cls = v < T.pillar.collapse ? 'c2' : v < T.pillar.warn ? 'c1' : v < T.pillar.deficitFrom ? 'c0' : '';
                  return (
                    <span key={p} className={`heat-cell ${cls}`}>
                      {v.toFixed(0)}
                    </span>
                  );
                })}
                <span className="heat-cell wide">{Math.round((alive(r) / r.pop0) * 100)}%</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
