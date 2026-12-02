import { useEffect, useState } from 'react';
import { content } from '@lr/content';
import {
  CAT_NAME,
  CLASS,
  CLASSES,
  ENDING,
  FACILITIES,
  FACILITY,
  FAMILY_NAME,
  GRADE_TEXT,
  LAYERS,
  LAYER_NAME,
  LAYER_ROLE,
  OUTCOME_NAME,
  OUTCOME_TEXT,
  RESEARCH,
  SCENARIOS,
  ST,
  STAT_NAME,
  TRUST_TEXT,
  buildGain,
  canBuild,
  canRecruit,
  canResearch,
  facilityCount,
  facilityScience,
  income,
  isRemote,
  needMet,
  needText,
  openResearch,
  regionPts,
  risk,
  scienceGain,
  slots,
  statOf,
  xpNeed,
} from '@lr/survival';
import type { Block, Earth, FacilityDef, Layer, Report, ResearchDef, Risk, Stat } from '@lr/survival';
import { Globe } from '../components/Globe';
import type { RegionMark } from '../components/Globe';
import { Sheet, ThemeRow } from '../components/Hud';
import { Icon } from '../components/Icons';
import {
  ES,
  closeIntro,
  closeReport,
  dismissSync,
  doBuild,
  doDemolish,
  hire,
  leaveEarth,
  newEarth,
  passTheYear,
  research,
  restGuardian,
  selectEarthRegion,
  showIntro,
  trainGuardian,
} from '../earthStore';
import { Battle } from './Battle';

/*
 * 살아남기 모드의 홈: 내 지구.
 * 지구가 화면 전체를 쓰고, 해마다 행동 세 번으로 시설을 짓고 방어를 연구하고 수호자를 키운다.
 */

/** 확률을 "몇에 하나"로 적는다 */
export function oneIn(x: number): string {
  if (!(x > 0)) return '0';
  if (x >= 0.5) return `${Math.round(x * 100)}%`;
  return `1/${Math.round(1 / x).toLocaleString('ko-KR')}`;
}

const pct = (x: number): string => {
  const v = x * 100;
  return v >= 10 ? `${Math.round(v)}%` : v >= 1 ? `${v.toFixed(1)}%` : `${v.toFixed(2)}%`;
};

const WHY: Record<Block, string> = {
  phase: '',
  actions: '올해의 행동을 다 썼습니다',
  budget: '예산이 모자랍니다',
  science: '과학이 모자랍니다',
  trust: '신뢰가 모자랍니다',
  full: '자리가 없습니다',
  remote: '외딴 권역에만 지을 수 있습니다',
  locked: '',
  done: '',
  have: '',
  none: '',
};

function earthMarks(e: Earth, hot: string[]): RegionMark[] {
  return content.regions.map((d, i) => {
    const r = e.regions[i];
    const p = regionPts(e, content, i);
    const total = p.prevent + p.detect + p.respond + p.resil;
    const n = r.fac.length;
    const cap = slots(d);
    const isHot = hot.includes(d.id);
    return {
      fill: 1,
      tone: n > 0 ? 'hum' : 'ink',
      inten: n > 0 ? Math.min(0.95, 0.32 + total / 24) : 0.16,
      glow: isHot ? 0.85 : r.scar > 0 ? 0.2 * r.scar : 0,
      arc: n / cap,
      arcTone: 'hum',
      bold: n > 0,
      dashed: r.scar > 0,
      cross: false,
      hot: isHot,
      open: 1,
      tip: `${d.name}\n시설 ${n}/${cap}${r.scar > 0 ? `\n흉터 ${r.scar}` : ''}`,
    };
  });
}

function facilityEffect(e: Earth, i: number, def: FacilityDef, built: boolean): string {
  const d = content.regions[i];
  if (def.layer) {
    const g = built ? null : buildGain(e, content, i, def.id);
    return g === null ? LAYER_NAME[def.layer] : `${LAYER_NAME[def.layer]} +${g.toFixed(1)}`;
  }
  if (def.science) return `과학 +${facilityScience(def, d)}/년`;
  return '신뢰 지킴';
}

type Panel = 'research' | 'guardians' | 'risk' | 'menu' | 'build' | null;

export function EarthScreen({ version }: { version: number }) {
  const e = ES.earth;
  const [panel, setPanel] = useState<Panel>(null);
  const [confirmPass, setConfirmPass] = useState(false);

  useEffect(() => {
    const onKey = (ev: KeyboardEvent): void => {
      if (ev.key === 'Escape') {
        setPanel(null);
        selectEarthRegion(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!e) return null;
  if (e.phase === 'ended') return <EarthEnding e={e} />;

  const r = risk(e, content);
  const inc = income(e);
  const sci = scienceGain(e, content);
  const close = (): void => setPanel(null);
  const built = facilityCount(e);
  const ready = RESEARCH.filter((x) => !canResearch(e, x.id)).length;
  const open = openResearch(e);
  const hot = e.phase === 'crisis' && e.crisis ? e.crisis.regions : e.report && e.report.region ? [e.report.region] : [];
  const top = Math.max(...e.guardians.map((g) => g.level));

  const pass = (): void => {
    if (e.actions > 0 && !confirmPass) {
      setConfirmPass(true);
      return;
    }
    setConfirmPass(false);
    setPanel(null);
    passTheYear();
  };

  const hint =
    e.actions <= 0
      ? '올해의 행동을 다 썼습니다. 한 해를 보내세요.'
      : built === 0
        ? '권역을 눌러 첫 시설을 지어 보세요.'
        : confirmPass
          ? `행동이 ${e.actions}번 남았습니다. 그래도 넘기려면 한 번 더 누르세요.`
          : `올해의 행동이 ${e.actions}번 남았습니다.`;

  return (
    <div className="play earth">
      <div className="stage v-globe">
        <Globe
          marks={earthMarks(e, hot)}
          center="eu_w"
          content={content}
          version={version}
          selected={ES.sel === null ? null : content.regions[ES.sel].id}
          onSelect={(id) => {
            setConfirmPass(false);
            selectEarthRegion(id === null ? null : content.regions.findIndex((d) => d.id === id));
          }}
        />
      </div>

      <header className="hud-top e-top">
        <button className="icon-btn" onClick={() => setPanel('menu')} aria-label="메뉴">
          <Icon name="menu" />
        </button>
        <div className="hud-date" title={`${ST.endYear}년까지`}>
          <b>{e.year}년</b>
          <span>{ST.endYear - e.year}년 남음</span>
        </div>
        <span className="e-mode">진짜 지구</span>
        <button className={`e-risk${r.century < ST.goal.safe ? ' safe' : ''}`} onClick={() => setPanel('risk')} title="왜 이 값인지 보기">
          <small>세기 멸망 확률</small>
          <b>{oneIn(r.century)}</b>
          <Icon name="chevron" size={16} />
        </button>
      </header>

      <div className="hud-status e-status">
        <div className="chip-card" title="시설을 짓고 수호자를 영입하는 데 씁니다">
          <small>예산</small>
          <b>
            {e.budget} <span>+{inc.total}</span>
          </b>
        </div>
        <div className="chip-card" title="방어 연구에 씁니다">
          <small>과학</small>
          <b>
            {e.science} <span>+{sci}</span>
          </b>
        </div>
        <div className={`chip-card${e.trust < 30 ? ' warn' : ''}`} title="신뢰가 높을수록 예산이 늘고, 위기 때 협조가 높게 시작합니다">
          <small>신뢰</small>
          <b>{Math.round(e.trust)}</b>
        </div>
      </div>

      {ES.sync && (
        <div className="toast e-sync">
          <span>
            리허설에서 건너왔습니다 —{ES.sync.unlocked > 0 ? ` 방어 연구 ${ES.sync.unlocked}개가 열렸습니다.` : ''}
            {ES.sync.xp > 0 ? ` 수호자 경험치 +${ES.sync.xp}.` : ''}
          </span>
          <button className="btn small" onClick={dismissSync}>
            확인
          </button>
        </div>
      )}

      {ES.sel !== null && e.phase === 'plan' && (
        <RegionPanel e={e} i={ES.sel} onBuild={() => setPanel('build')} onClose={() => selectEarthRegion(null)} />
      )}

      <footer className="hud-bottom e-bottom">
        <div className="e-tools">
          <button className={`hud-main${ready > 0 && e.actions > 0 ? ' ready' : ''}`} onClick={() => setPanel('research')}>
            <span className="hud-main-icon e-ic-hum">
              <Icon name="flask" size={24} />
            </span>
            <span className="hud-main-text">
              <small>방어 연구</small>
              <b>{open > 0 ? `${open}개 열림` : '리허설 필요'}</b>
            </span>
            {ready > 0 && e.actions > 0 && <span className="pill">{ready}</span>}
          </button>
          <button className="hud-main" onClick={() => setPanel('guardians')}>
            <span className="hud-main-icon e-ic-hum">
              <Icon name="people" size={24} />
            </span>
            <span className="hud-main-text">
              <small>수호자</small>
              <b>
                {e.guardians.length}명 <em>최고 Lv {top}</em>
              </b>
            </span>
          </button>
        </div>
        <p className="e-hint">{hint}</p>
        <button className={`btn primary big e-pass${confirmPass ? ' ask' : ''}`} onClick={pass} disabled={e.phase !== 'plan'}>
          <span className="e-pips" aria-label={`남은 행동 ${e.actions}번`}>
            {Array.from({ length: ST.actions }, (_, k) => (
              <i key={k} className={k < e.actions ? 'on' : ''} />
            ))}
          </span>
          {confirmPass ? '그래도 넘기기' : `${e.year}년 보내기`}
          <Icon name="chevron" size={18} />
        </button>
      </footer>

      {panel === 'build' && ES.sel !== null && <BuildSheet e={e} i={ES.sel} onClose={close} />}
      {panel === 'research' && <ResearchSheet e={e} r={r} onClose={close} />}
      {panel === 'guardians' && <GuardianSheet e={e} onClose={close} />}
      {panel === 'risk' && <RiskSheet e={e} r={r} onClose={close} />}
      {panel === 'menu' && <EarthMenu onClose={close} />}

      {e.phase === 'report' && e.report && <ReportModal e={e} rep={e.report} />}
      {e.phase === 'crisis' && e.crisis && <Battle e={e} />}
      {ES.intro && <IntroModal />}
    </div>
  );
}

// ───────── 권역 ─────────

function traitsOf(i: number): string[] {
  const d = content.regions[i];
  const out: string[] = [];
  if (d.hub >= 0.7) out.push('이동 많음');
  if (d.science >= 0.7) out.push('과학 역량 높음');
  if (d.pop >= 3e8) out.push('인구 많음');
  if (d.climate === 'cold') out.push('추운 곳');
  if (d.climate === 'tropical') out.push('열대');
  if (isRemote(d)) out.push('외딴 곳');
  return out;
}

function RegionPanel({ e, i, onBuild, onClose }: { e: Earth; i: number; onBuild: () => void; onClose: () => void }) {
  const d = content.regions[i];
  const r = e.regions[i];
  const cap = slots(d);
  const [ask, setAsk] = useState<number | null>(null);
  const free = cap - r.fac.length;
  return (
    <aside className="region-card e-region">
      <header>
        <h3>{d.name}</h3>
        <button className="icon-btn small" onClick={onClose} aria-label="닫기">
          <Icon name="close" size={16} />
        </button>
      </header>
      <div className="tags">
        {traitsOf(i).map((t) => (
          <span key={t} className="chip">
            {t}
          </span>
        ))}
        {r.scar > 0 && <span className="chip e-warn">흉터 {r.scar} · 효과 −{r.scar * 25}%</span>}
      </div>
      <ul className="e-slots">
        {r.fac.map((id, k) => {
          const def = FACILITY[id];
          return (
            <li key={`${id}-${k}`}>
              <span className="e-slot-text">
                <b>{def.name}</b>
                <small>{facilityEffect(e, i, def, true)}</small>
              </span>
              {ask === k ? (
                <button
                  className="btn small e-danger"
                  onClick={() => {
                    doDemolish(i, k);
                    setAsk(null);
                  }}
                >
                  헐기
                </button>
              ) : (
                <button className="icon-btn small" onClick={() => setAsk(k)} aria-label={`${def.name} 헐기`} title="헐기 (돌려받는 것은 없습니다)">
                  <Icon name="minus" size={16} />
                </button>
              )}
            </li>
          );
        })}
        {free > 0 && (
          <li className="empty">
            <button className="btn e-add" onClick={onBuild} disabled={e.actions <= 0}>
              <Icon name="plus" size={16} /> 시설 짓기
              <small>빈자리 {free}</small>
            </button>
          </li>
        )}
      </ul>
      {e.actions <= 0 && free > 0 && <p className="e-note">올해의 행동을 다 썼습니다.</p>}
    </aside>
  );
}

function BuildSheet({ e, i, onClose }: { e: Earth; i: number; onClose: () => void }) {
  const d = content.regions[i];
  return (
    <Sheet title={`${d.name}에 짓기`} onClose={onClose}>
      <p className="sheet-lead">
        예산 <b>{e.budget}</b> · 남은 행동 <b>{e.actions}</b>
      </p>
      <div className="e-list">
        {FACILITIES.map((def) => {
          const why = canBuild(e, content, i, def.id);
          return (
            <button
              key={def.id}
              className="e-item"
              disabled={!!why}
              onClick={() => {
                if (doBuild(i, def.id)) onClose();
              }}
            >
              <span className="e-item-main">
                <span className="e-item-top">
                  <b>{def.name}</b>
                  <i className="e-tag">{CAT_NAME[def.cat]}</i>
                </span>
                <small>{why && WHY[why] ? WHY[why] : def.desc}</small>
              </span>
              <span className="e-item-side">
                <b className="e-gain">{facilityEffect(e, i, def, false)}</b>
                <small>예산 {def.cost}</small>
              </span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

// ───────── 방어 연구 ─────────

function LayerBar({ r, layer }: { r: Risk; layer: Layer }) {
  const L = r.layers[layer];
  return (
    <div className="e-layer">
      <div className="e-layer-head">
        <b>{LAYER_NAME[layer]}</b>
        <span>{LAYER_ROLE[layer]}을 낮춥니다</span>
        <em>{Math.round(L.level * 100)}%</em>
      </div>
      <div className="proj-bar">
        <span style={{ width: `${L.level * 100}%` }} />
      </div>
    </div>
  );
}

function ResearchRow({ e, def }: { e: Earth; def: ResearchDef }) {
  const why = canResearch(e, def.id);
  const done = why === 'done';
  const locked = why === 'locked';
  return (
    <button className={`e-item${done ? ' done' : ''}${locked ? ' locked' : ''}`} disabled={!!why} onClick={() => research(def.id)}>
      <span className="e-item-main">
        <span className="e-item-top">
          <b>{def.name}</b>
        </span>
        <small>{locked ? needText(content, def) : why && WHY[why] ? WHY[why] : def.desc}</small>
      </span>
      <span className="e-item-side">
        {done ? (
          <Icon name="check" size={18} />
        ) : locked ? (
          <Icon name="lock" size={18} />
        ) : (
          <>
            <b className="e-gain">
              {LAYER_NAME[def.layer]} +{def.pts}
            </b>
            <small>
              과학 {def.cost}
              {def.trust ? ` · 신뢰 ${def.trust}` : ''}
            </small>
          </>
        )}
      </span>
    </button>
  );
}

function ResearchSheet({ e, r, onClose }: { e: Earth; r: Risk; onClose: () => void }) {
  const lockedAll = RESEARCH.filter((x) => !needMet(e.known, x));
  return (
    <Sheet title="방어 연구" onClose={onClose}>
      <p className="sheet-lead">
        과학 <b>{e.science}</b> · 남은 행동 <b>{e.actions}</b>
      </p>
      {LAYERS.map((layer) => {
        const mine = RESEARCH.filter((x) => x.layer === layer && needMet(e.known, x));
        const todo = mine.filter((x) => !e.research.includes(x.id));
        const done = mine.filter((x) => e.research.includes(x.id));
        return (
          <section key={layer} className="e-group">
            <LayerBar r={r} layer={layer} />
            <div className="e-list">
              {todo.map((def) => (
                <ResearchRow key={def.id} e={e} def={def} />
              ))}
              {done.map((def) => (
                <ResearchRow key={def.id} e={e} def={def} />
              ))}
              {mine.length === 0 && <p className="e-note">이 층의 연구는 아직 열리지 않았습니다.</p>}
            </div>
          </section>
        );
      })}
      {lockedAll.length > 0 && (
        <details className="e-locked">
          <summary>
            <Icon name="lock" size={16} /> 잠긴 연구 {lockedAll.length}개 — 멸망 설계에서 취약점을 찾으면 열립니다
          </summary>
          <div className="e-list">
            {lockedAll.map((def) => (
              <ResearchRow key={def.id} e={e} def={def} />
            ))}
          </div>
        </details>
      )}
      <div className="sheet-foot">
        <button className="btn" onClick={() => leaveEarth('destroy')}>
          <Icon name="graph" size={16} /> 리허설하러 가기
        </button>
      </div>
    </Sheet>
  );
}

// ───────── 수호자 ─────────

const STATS: Stat[] = ['expertise', 'field', 'persuasion', 'composure'];

function GuardianSheet({ e, onClose }: { e: Earth; onClose: () => void }) {
  const rest = CLASSES.filter((k) => !e.guardians.some((g) => g.cls === k.id));
  const canAct = e.phase === 'plan' && e.actions > 0;
  return (
    <Sheet title="수호자" onClose={onClose}>
      <p className="sheet-lead">
        위기가 닥치면 셋을 골라 내보냅니다. 예산 <b>{e.budget}</b> · 남은 행동 <b>{e.actions}</b>
      </p>
      <div className="e-guardians">
        {e.guardians.map((g) => {
          const def = CLASS[g.cls];
          const need = xpNeed(g.level);
          return (
            <article key={g.cls} className={`e-guardian${g.stress >= 100 ? ' out' : ''}`}>
              <header>
                <b>{def.person}</b>
                <span>{def.name}</span>
                <em>Lv {g.level}</em>
              </header>
              <div className="e-meter" title="경험치">
                <small>경험치</small>
                <div className="proj-bar">
                  <span style={{ width: `${g.level >= ST.maxLevel ? 100 : (g.xp / need) * 100}%` }} />
                </div>
              </div>
              <div className={`e-meter stress${g.stress >= 70 ? ' high' : ''}`} title="100 이면 소진되어 나설 수 없습니다">
                <small>{g.stress >= 100 ? '소진' : '스트레스'}</small>
                <div className="proj-bar">
                  <span style={{ width: `${g.stress}%` }} />
                </div>
              </div>
              <p className="e-stats">
                {STATS.map((s) => (
                  <span key={s}>
                    {STAT_NAME[s]} <b>{Math.round(statOf(g, s))}</b>
                  </span>
                ))}
              </p>
              <div className="e-skill-chips">
                {def.skills.map((s) => (
                  <span key={s.id} className="chip" title={s.text}>
                    {s.name} <i>{FAMILY_NAME[s.family]}</i>
                  </span>
                ))}
              </div>
              <p className="e-note">{def.passiveText}</p>
              <div className="e-row">
                <button className="btn small" disabled={!canAct || g.level >= ST.maxLevel} onClick={() => trainGuardian(g.cls)}>
                  훈련 · 경험치 +{ST.xp.train}
                </button>
                <button className="btn small" disabled={!canAct || g.stress <= 0} onClick={() => restGuardian(g.cls)}>
                  휴식
                </button>
              </div>
            </article>
          );
        })}
      </div>
      {rest.length > 0 && (
        <>
          <h3 className="sheet-sub">영입할 수 있는 수호자</h3>
          <div className="e-list">
            {rest.map((def) => {
              const why = canRecruit(e, def.id);
              return (
                <button key={def.id} className="e-item" disabled={!!why} onClick={() => hire(def.id)}>
                  <span className="e-item-main">
                    <span className="e-item-top">
                      <b>
                        {def.person} · {def.name}
                      </b>
                    </span>
                    <small>{why && WHY[why] ? WHY[why] : def.passiveText}</small>
                    <small className="e-skill-line">{def.skills.map((s) => `${s.name}(${FAMILY_NAME[s.family]})`).join(' · ')}</small>
                  </span>
                  <span className="e-item-side">
                    <b className="e-gain">영입</b>
                    <small>예산 {ST.recruitCost}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </>
      )}
    </Sheet>
  );
}

// ───────── 멸망 확률 계기판 ─────────

function RiskChart({ e }: { e: Earth }) {
  const pts = e.history;
  if (pts.length < 2) return null;
  const W = 320;
  const H = 96;
  // 로그 눈금: 1/2 … 1/100,000
  const y = (x: number): number => {
    const v = Math.max(1e-5, Math.min(0.5, x));
    return ((Math.log10(0.5) - Math.log10(v)) / (Math.log10(0.5) - Math.log10(1e-5))) * (H - 12) + 6;
  };
  const x = (year: number): number => ((year - ST.startYear) / (ST.endYear + 1 - ST.startYear)) * (W - 8) + 4;
  const path = pts.map((p, k) => `${k === 0 ? 'M' : 'L'}${x(p.year).toFixed(1)} ${y(p.risk).toFixed(1)}`).join(' ');
  return (
    <svg className="e-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="세기 멸망 확률의 변화">
      <line className="goal" x1="0" x2={W} y1={y(ST.goal.safe)} y2={y(ST.goal.safe)} />
      <text className="goal-text" x={W - 4} y={y(ST.goal.safe) - 4} textAnchor="end">
        목표 1/1,000
      </text>
      <path className="line" d={path} />
    </svg>
  );
}

function RiskSheet({ e, r, onClose }: { e: Earth; r: Risk; onClose: () => void }) {
  const rows: Array<{ layer: Layer; p: number }> = [
    { layer: 'prevent', p: r.pOutbreak },
    { layer: 'detect', p: r.pSpread },
    { layer: 'respond', p: r.pFail },
    { layer: 'resil', p: r.pExt },
  ];
  return (
    <Sheet title="멸망 확률" onClose={onClose}>
      <div className="e-riskhead">
        <b>{oneIn(r.century)}</b>
        <span>
          지금 이대로 백 년이 흐를 때
          <br />
          인류가 사라질 확률입니다.
        </span>
      </div>
      <p className="sheet-lead">
        목표는 {ST.endYear}년까지 <b>{oneIn(ST.goal.safe)}</b> 아래. 네 겹이 모두 뚫려야 멸망이므로, 한 겹만 두껍게 하는 것보다 고르게 쌓는 편이 강합니다.
      </p>
      <div className="e-chain">
        {rows.map((x, k) => {
          const L = r.layers[x.layer];
          return (
            <div key={x.layer} className="e-link">
              <div className="e-link-head">
                <span>
                  <i>{k + 1}</i>
                  {LAYER_ROLE[x.layer]}
                </span>
                <b>{pct(x.p)}</b>
              </div>
              <div className="e-link-bar">
                <small>
                  {LAYER_NAME[x.layer]} {Math.round(L.level * 100)}%
                </small>
                <div className="proj-bar">
                  <span style={{ width: `${L.level * 100}%` }} />
                </div>
              </div>
              <small className="e-link-parts">
                시설 {L.fac.toFixed(0)} · 연구 {L.research.toFixed(0)} · 수호자 {L.guardians.toFixed(0)}
              </small>
            </div>
          );
        })}
      </div>
      <p className="e-sum">
        네 확률을 곱하면 한 해 <b>{pct(r.annual)}</b>, 백 년이면 <b>{oneIn(r.century)}</b>.
      </p>
      <p className="e-note">
        위협 ×{r.threat.toFixed(2)} — 기술이 퍼질수록 문턱이 낮아져, 가만히 있으면 해마다 위험이 커집니다.
      </p>
      <RiskChart e={e} />
    </Sheet>
  );
}

// ───────── 한 해의 보고 ─────────

function ReportModal({ e, rep }: { e: Earth; rep: Report }) {
  const region = content.regions.find((d) => d.id === rep.region)?.name ?? '';
  const better = rep.riskAfter < rep.riskBefore;
  const last = e.year >= ST.endYear;
  return (
    <div className="scrim">
      <section className="sheet sheet-center e-report" role="dialog" aria-label={`${rep.year}년 보고`}>
        <div className="sheet-body">
          <p className="eyebrow">{rep.year}년 보고</p>
          {rep.event === 'quiet' && (
            <>
              <h2>조용한 한 해였습니다</h2>
              <p className="dim">아무 일도 일어나지 않았습니다. 대비가 잘 될수록 이런 해가 늘어납니다.</p>
            </>
          )}
          {rep.event === 'blocked' && (
            <>
              <h2>일찍 잡아냈습니다</h2>
              <p className="dim">{region}에서 징후가 있었지만 위기로 번지기 전에 막았습니다. 세상은 거의 알아채지 못했습니다.</p>
            </>
          )}
          {rep.event === 'crisis' && rep.outcome && (
            <>
              <h2 className={rep.outcome === 'disaster' || rep.outcome === 'hurt' ? 'bad' : 'good'}>
                {region} 위기 — {OUTCOME_NAME[rep.outcome]}
              </h2>
              <p className="dim">{rep.grade ? GRADE_TEXT[rep.grade] : OUTCOME_TEXT[rep.outcome]}</p>
            </>
          )}

          <ul className="e-lines">
            {rep.trust.map((t, k) => (
              <li key={k}>
                <span>{TRUST_TEXT[t.code] ?? t.code}</span>
                <b className={t.v < 0 ? 'neg' : 'pos'}>
                  신뢰 {t.v > 0 ? '+' : ''}
                  {t.v}
                </b>
              </li>
            ))}
            {rep.scarred.length > 0 && (
              <li>
                <span>
                  흉터가 남았습니다 —{' '}
                  {rep.scarred.map((id) => content.regions.find((d) => d.id === id)?.name ?? id).join(', ')}
                  {rep.lost > 0 ? ` · 시설 ${rep.lost}곳을 잃었습니다` : ''}
                </span>
              </li>
            )}
            {rep.healed > 0 && (
              <li>
                <span>권역 {rep.healed}곳의 흉터가 옅어졌습니다</span>
              </li>
            )}
            {rep.levelUps.length > 0 && (
              <li>
                <span>{rep.levelUps.map((c) => CLASS[c].person).join(', ')} — 레벨이 올랐습니다</span>
              </li>
            )}
            <li>
              <span>새해 수입</span>
              <b>
                예산 +{rep.income.total} · 과학 +{rep.science}
              </b>
            </li>
            <li>
              <span>세기 멸망 확률</span>
              <b className={better ? 'pos' : rep.riskAfter > rep.riskBefore ? 'neg' : ''}>
                {oneIn(rep.riskBefore)} → {oneIn(rep.riskAfter)}
              </b>
            </li>
          </ul>

          <div className="sheet-foot">
            <button className="btn primary big" onClick={closeReport} autoFocus>
              {last ? '결과 보기' : `${rep.year + 1}년으로`} <Icon name="chevron" size={18} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

// ───────── 메뉴 · 안내 ─────────

function EarthMenu({ onClose }: { onClose: () => void }) {
  const [ask, setAsk] = useState(false);
  return (
    <Sheet title="메뉴" side="left" onClose={onClose}>
      <div className="menu-list">
        <button
          className="menu-item"
          onClick={() => {
            onClose();
            showIntro();
          }}
        >
          <Icon name="help" />
          <span>
            <b>도움말</b>
            <small>이 모드가 어떻게 흘러가는지 다시 봅니다</small>
          </span>
        </button>
        <button className="menu-item" onClick={() => leaveEarth('destroy')}>
          <Icon name="graph" />
          <span>
            <b>리허설하러 가기</b>
            <small>멸망 설계에서 취약점을 찾으면 방어 연구가 열립니다</small>
          </span>
        </button>
        <ThemeRow />
        <button className="menu-item" onClick={() => leaveEarth('survive')}>
          <Icon name="home" />
          <span>
            <b>처음 화면으로</b>
            <small>지구는 그대로 저장됩니다</small>
          </span>
        </button>
        {ask ? (
          <div className="menu-item plain e-ask">
            <Icon name="alert" />
            <span>
              <b>지금의 지구를 지우고 새로 시작할까요?</b>
              <small>되돌릴 수 없습니다</small>
            </span>
            <button
              className="btn small e-danger"
              onClick={() => {
                onClose();
                newEarth();
              }}
            >
              새로 시작
            </button>
          </div>
        ) : (
          <button className="menu-item" onClick={() => setAsk(true)}>
            <Icon name="rewind" />
            <span>
              <b>새 지구로 다시 시작</b>
              <small>지금의 지구는 사라집니다</small>
            </span>
          </button>
        )}
      </div>
    </Sheet>
  );
}

function IntroModal() {
  return (
    <div className="scrim">
      <section className="sheet sheet-center welcome e-intro" role="dialog" aria-label="살아남기">
        <div className="sheet-body">
          <div className="hero-mark hum" aria-hidden="true">
            <span />
          </div>
          <h2>여기는 진짜 지구입니다</h2>
          <ul className="e-steps">
            <li>
              <b>되감기가 없습니다.</b> 한 해 한 해가 그대로 쌓입니다.
            </li>
            <li>
              <b>해마다 행동 세 번.</b> 권역을 눌러 시설을 짓고, 방어를 연구하고, 수호자를 키우세요.
            </li>
            <li>
              <b>위기가 닥치면</b> 수호자 셋이 턴제로 맞섭니다. 리허설에서 써 본 특성은 미리 보입니다.
            </li>
            <li>
              <b>목표</b>는 {ST.endYear}년까지 세기 멸망 확률을 {oneIn(ST.goal.safe)} 아래로 낮추는 것입니다.
            </li>
          </ul>
          <div className="welcome-actions">
            <button className="btn primary" onClick={closeIntro} autoFocus>
              시작하기
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

// ───────── 엔딩 ─────────

function EarthEnding({ e }: { e: Earth }) {
  const end = ENDING[e.ending ?? 'survived'];
  const lastCrisis = e.crisis;
  const final = e.ending === 'extinct' ? 1 : risk(e, content).century;
  const top = [...e.guardians].sort((a, b) => b.level - a.level)[0];
  return (
    <div className="setup e-ending">
      <header className="hero">
        <div className={`hero-mark${e.ending === 'extinct' ? '' : ' hum'}`} aria-hidden="true">
          <span />
        </div>
        <p className="eyebrow">
          {ST.startYear}–{e.year}
        </p>
        <h1>{end.title}</h1>
        <p className="hero-tag">{end.text}</p>
        {e.ending === 'extinct' && lastCrisis && lastCrisis.grade && (
          <p className="hero-sub">
            {content.regions.find((d) => d.id === lastCrisis.regions[0])?.name} · {SCENARIOS[lastCrisis.scenario].name} — {GRADE_TEXT[lastCrisis.grade]}
          </p>
        )}
      </header>
      <main className="setup-main e-endmain">
        <div className="e-endrisk">
          <small>세기 멸망 확률</small>
          <b>
            {oneIn(e.risk0)} → {e.ending === 'extinct' ? '—' : oneIn(final)}
          </b>
        </div>
        <RiskChart e={e} />
        <div className="tiles">
          <div className="tile">
            <small>위기</small>
            <b>{e.stats.crises}번</b>
            <span>
              완벽 {e.stats.perfect} · 억제 {e.stats.held} · 피해 {e.stats.hurt} · 참사 {e.stats.disaster}
            </span>
          </div>
          <div className="tile">
            <small>일찍 잡아낸 징후</small>
            <b>{e.stats.blocked}번</b>
            <span>아무도 모르게 지나간 해들</span>
          </div>
          <div className="tile">
            <small>시설 · 연구</small>
            <b>
              {facilityCount(e)}곳 · {e.research.length}개
            </b>
            <span>잃은 시설 {e.stats.lost}곳</span>
          </div>
          {top && (
            <div className="tile">
              <small>가장 오래 버틴 수호자</small>
              <b>
                {CLASS[top.cls].person} Lv {top.level}
              </b>
              <span>
                {CLASS[top.cls].name} · 위기 {top.battles}번
              </span>
            </div>
          )}
        </div>
      </main>
      <footer className="setup-foot">
        <button className="btn" onClick={() => leaveEarth('survive')}>
          <Icon name="home" size={18} /> 처음으로
        </button>
        <button className="btn primary big start" onClick={newEarth}>
          <Icon name="globe" size={18} /> 새 지구
        </button>
      </footer>
    </div>
  );
}
