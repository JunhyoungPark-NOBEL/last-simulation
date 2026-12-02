import { useState } from 'react';
import type { HistoryPoint } from '@lr/sim-core';
import { CAT_NAME, END_REASON, GRADE_DESC, GRADE_NAME, content, discoveryView } from '@lr/content';
import { dateOf, pct, pctFine, people } from '../fmt';
import { Icon } from '../components/Icons';
import { S, again, toSetup } from '../session';

const GRADES = ['D', 'C', 'B', 'A', 'S'] as const;

/** 경과 그래프: 감염 중(붉은 면), 생존 인구(실선), 문명 지수(점선) */
function Timeline({ history, pop0 }: { history: HistoryPoint[]; pop0: number }) {
  const W = 640;
  const H = 140;
  if (history.length < 2) return null;
  const tMax = history[history.length - 1].t || 1;
  const aMax = Math.max(1, ...history.map((h) => h.active));
  const x = (t: number): number => (t / tMax) * W;
  const line = (f: (h: HistoryPoint) => number): string =>
    history.map((h, i) => `${i === 0 ? 'M' : 'L'}${x(h.t).toFixed(1)},${(H - f(h) * (H - 8) - 4).toFixed(1)}`).join(' ');
  const area = `${line((h) => h.active / aMax)} L${W},${H} L0,${H} Z`;
  return (
    <svg className="timeline" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="경과 그래프">
      <path d={area} className="tl-active" />
      <path d={line((h) => h.alive / pop0)} className="tl-alive" />
      <path d={line((h) => h.civ / 100)} className="tl-civ" />
    </svg>
  );
}

/** 결과 화면: 등급, 핵심 숫자 셋, 경과, 이번 판에 찾은 취약점 */
export function Result() {
  const w = S.world;
  const v = S.verdict;
  const [open, setOpen] = useState<string | null>(null);
  if (!w || !v) return null;
  const origin = content.bio.origins.find((o) => o.id === w.cfg.originId);
  const prep = content.preps[w.cfg.prep];
  const fresh = new Set(S.fresh);
  const found = Object.keys(w.found)
    .map((id) => discoveryView(content, id))
    .sort((a, b) => Number(fresh.has(b.id)) - Number(fresh.has(a.id)) || b.reward - a.reward);
  const owned = w.owned.map((id) => content.bio.nodes.find((n) => n.id === id)?.name ?? id);
  const freshCount = found.filter((d) => fresh.has(d.id)).length;

  return (
    <div className="result">
      <header className="verdict">
        <div className={`grade g-${v.grade}`}>{v.grade}</div>
        <div className="verdict-text">
          <span className="eyebrow">
            {origin ? origin.scenario : ''} · {prep.name}
          </span>
          <h1>{GRADE_NAME[v.grade]}</h1>
          <p>{GRADE_DESC[v.grade]}</p>
          <span className={`stamp${v.achieved ? ' ok' : ''}`}>
            {v.achieved && <Icon name="check" size={14} />}
            목표 {v.goal} {v.achieved ? '달성' : '미달'}
          </span>
          {v.overCap && <span className="stamp warn">현실 상한 초과 · 공상 감점</span>}
        </div>
        <div className="ladder" aria-label="결과 등급 사다리">
          {GRADES.map((g) => (
            <span key={g} className={`rung${g === v.grade ? ' on' : ''}${g === v.goal ? ' goal' : ''}`} title={GRADE_NAME[g]}>
              {g}
            </span>
          ))}
        </div>
      </header>

      <div className="result-cols">
        <section className="result-main">
          <div className="tiles">
            <div className="tile">
              <small>평가</small>
              <b>{v.score}</b>
            </div>
            <div className="tile">
              <small>사망</small>
              <b>{pctFine(v.deadFrac)}</b>
            </div>
            <div className="tile">
              <small>붕괴 권역</small>
              <b>
                {w.stats.collapsedRegions}
                <span>/{w.regions.length}</span>
              </b>
            </div>
          </div>
          <p
            className="score-line"
            title={`등급 점수 ${v.parts.base} × 개연성 ${v.parts.plausibility.toFixed(2)} × 은밀 ${(1 + v.parts.stealth).toFixed(2)} × 준비도 ${v.parts.prep.toFixed(1)}`}
          >
            {v.parts.base} <i>등급</i> × {v.parts.plausibility.toFixed(2)} <i>개연성</i> × {(1 + v.parts.stealth).toFixed(2)} <i>은밀</i> × {v.parts.prep.toFixed(1)}{' '}
            <i>준비도</i>
          </p>

          <Timeline history={w.history} pop0={w.stats.pop0} />
          <div className="tl-key">
            <span className="k-active">감염 중</span>
            <span className="k-alive">생존 인구</span>
            <span className="k-civ">문명 지수</span>
            <span className="tl-end">
              {dateOf(v.tick)} · {END_REASON[v.reason === 'running' ? 'called' : v.reason]}
            </span>
          </div>

          <dl className="facts">
            <dt>사망자</dt>
            <dd>{people(w.stats.dead)}</dd>
            <dt>존속 피난처</dt>
            <dd>{v.viableRefuges}곳</dd>
            <dt>회복 가능성</dt>
            <dd>{pct(v.recoverability)}</dd>
          </dl>

          <h2>설계한 경로</h2>
          <div className="path">
            {owned.map((name, i) => (
              <span key={`${name}-${i}`}>{name}</span>
            ))}
          </div>
        </section>

        <section className="result-side">
          <h2>
            취약점 {found.length}건{freshCount > 0 && <span className="new-count">신규 {freshCount}</span>}
          </h2>
          <div className="vulns">
            {found.map((d) => (
              <button key={d.id} className={`vuln${fresh.has(d.id) ? ' fresh' : ''}${open === d.id ? ' open' : ''}`} onClick={() => setOpen(open === d.id ? null : d.id)}>
                <span className="vuln-head">
                  <span className="vuln-cat">{CAT_NAME[d.cat]}</span>
                  <b>{d.title}</b>
                  {fresh.has(d.id) && <span className="new">신규</span>}
                  <span className="vuln-reward" title="이 취약점을 처음 찾았을 때 받는 통찰">
                    <i className="gem" />
                    {d.reward}
                    <small>통찰</small>
                  </span>
                </span>
                {open === d.id && (
                  <span className="vuln-body">
                    {d.text}
                    <span className="vuln-def">여는 방어 연구 · {d.defense}</span>
                  </span>
                )}
              </button>
            ))}
            {found.length === 0 && <p className="dim">이번 판에서는 새로 드러난 것이 없습니다.</p>}
          </div>
        </section>
      </div>

      <footer className="result-foot">
        <button className="btn" onClick={toSetup}>
          <Icon name="home" size={16} /> 처음으로
        </button>
        <button className="btn primary big" onClick={again} autoFocus>
          <Icon name="play" size={18} /> 한 판 더
        </button>
      </footer>
    </div>
  );
}
