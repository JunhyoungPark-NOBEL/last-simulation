import { useState } from 'react';
import { content, GRADE_NAME, PREP_ORDER } from '@lr/content';
import { RESEARCH, ST, needMet, risk } from '@lr/survival';
import { knowledge, loadCodex } from '../codex';
import { newEarth, openEarth, peekEarth } from '../earthStore';
import { SettingsSheet } from '../components/Hud';
import { Icon } from '../components/Icons';
import { S, setConfig, setMode, startRun } from '../session';
import { oneIn } from './Earth';
import { declineTutorial, startTutorial, tutorialSeen } from '../tutorial';

/** 첫 문장만: 카드에는 한 줄만 싣는다 */
const firstSentence = (text: string): string => {
  const i = text.indexOf('. ');
  return i < 0 ? text : text.slice(0, i + 1);
};

/** 시작 화면: 모드를 고르고, 멸망 설계라면 시나리오 · 세계 준비도 · 발원지를 고른다. */
export function Setup() {
  const cfg = S.cfg;
  const origin = content.bio.origins.find((o) => o.id === cfg.originId) ?? content.bio.origins[0];
  const prep = content.preps[cfg.prep];
  const codex = loadCodex();
  const region = content.regions.find((r) => r.id === cfg.startRegion);
  const known = Object.keys(codex.found).length;
  const level = PREP_ORDER.indexOf(cfg.prep) + 1;
  // 처음 온 사람에게 한 번만 튜토리얼을 권한다
  const [welcome, setWelcome] = useState(() => !tutorialSeen());
  const [settings, setSettings] = useState(false);
  const survive = S.mode === 'survive';
  const decline = (): void => {
    declineTutorial();
    setWelcome(false);
  };

  return (
    <div className="setup">
      <header className="hero">
        <div className="hero-mark" aria-hidden="true">
          <span />
        </div>
        <h1>
          라스트
          <wbr />
          시뮬레이션
        </h1>
        <p className="hero-tag">인류를 지키려면, 먼저 수천 번 멸망시켜 봐야 한다.</p>
        <p className="hero-sub">
          {survive ? '리허설에서 배운 것으로, 하나뿐인 진짜 지구를 지키세요.' : '멸망의 경로를 설계하고, 방어가 뚫리는 자리를 찾아 기록하세요.'}
        </p>
        <div className="mode-switch" role="group" aria-label="모드">
          <button className={survive ? '' : 'on'} aria-pressed={!survive} onClick={() => setMode('destroy')}>
            <Icon name="graph" size={18} />
            <span>
              <b>멸망 설계</b>
              <small>리허설 · 취약점 찾기</small>
            </span>
          </button>
          <button className={survive ? 'on hum' : ''} aria-pressed={survive} onClick={() => setMode('survive')}>
            <Icon name="shield" size={18} />
            <span>
              <b>살아남기</b>
              <small>진짜 지구 · 방어 쌓기</small>
            </span>
          </button>
        </div>
        <div className="hero-actions">
          <button className="btn small" onClick={startTutorial}>
            <Icon name="help" size={15} /> 튜토리얼
          </button>
          <button className="btn small" onClick={() => setSettings(true)}>
            <Icon name="settings" size={15} /> 설정
          </button>
        </div>
        {codex.runs > 0 && (
          <div className="hero-stats">
            <span>
              <b>{codex.runs}</b> 판
            </span>
            <span>
              <b>{known}</b> 취약점
            </span>
          </div>
        )}
      </header>

      {survive ? (
        <SurviveSetup />
      ) : (
        <>
          <main className="setup-main">
            <section className="pick">
              <h2>
                <i>1</i> 시나리오
              </h2>
              <div className="pick-cards">
                {content.bio.origins.map((o) => {
                  const best = codex.best[`${o.id}|${cfg.prep}`];
                  return (
                    <button key={o.id} className={`pick-card${o.id === cfg.originId ? ' on' : ''}`} onClick={() => setConfig({ originId: o.id })}>
                      <b>{o.scenario}</b>
                      <span className="pick-desc">{firstSentence(o.desc)}</span>
                      <span className="pick-foot">
                        <span className="goal-badge">
                          목표 {o.goal} · {GRADE_NAME[o.goal]}
                        </span>
                        {best && <span className="best">최고 {best.grade}</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>

            <section className="pick">
              <h2>
                <i>2</i> 세계 준비도
              </h2>
              <div className="seg" role="group" aria-label="세계 준비도">
                {PREP_ORDER.map((id, i) => (
                  <button key={id} className={id === cfg.prep ? 'on' : ''} onClick={() => setConfig({ prep: id })}>
                    <span className="pips">
                      {[0, 1, 2, 3].map((k) => (
                        <i key={k} className={k <= i ? 'on' : ''} />
                      ))}
                    </span>
                    {content.preps[id].name}
                  </button>
                ))}
              </div>
              <p className="pick-note">
                {prep.blurb} <span className="dim">난이도 {level}/4 · 되감기 {prep.tokens}회 · 평가 ×{prep.rewardMult}</span>
              </p>
            </section>

            <section className="pick">
              <h2>
                <i>3</i> 발원지
              </h2>
              <div className="region-chips">
                {content.regions.map((r) => {
                  const ok = r.science >= origin.minScience;
                  return (
                    <button
                      key={r.id}
                      className={r.id === cfg.startRegion ? 'on' : ''}
                      disabled={!ok}
                      onClick={() => setConfig({ startRegion: r.id })}
                      title={ok ? '' : '이 시나리오는 연구 역량이 있는 권역에서만 시작할 수 있습니다'}
                    >
                      {r.name}
                    </button>
                  );
                })}
              </div>
              {region && (
                <p className="pick-note">
                  감시 {prep.prevent[region.income] >= 0.4 ? '촘촘함' : prep.prevent[region.income] >= 0.2 ? '보통' : '성김'} · 이동 허브{' '}
                  {region.hub >= 0.7 ? '큼' : region.hub >= 0.4 ? '보통' : '작음'}.{' '}
                  <span className="dim">감시가 성기면 늦게 들키고, 허브에서는 빨리 퍼집니다.</span>
                </p>
              )}
            </section>
          </main>

          <footer className="setup-foot">
            <label className="seed" title="같은 시드와 같은 선택은 같은 결과를 냅니다">
              시드
              <input
                type="number"
                inputMode="numeric"
                value={cfg.seed}
                onChange={(e) => setConfig({ seed: Math.max(0, Math.floor(Number(e.target.value) || 0)) })}
              />
            </label>
            {S.error && <span className="error">{S.error}</span>}
            <button className="btn primary big start" onClick={startRun}>
              <Icon name="play" size={18} /> 시뮬레이션 시작
            </button>
          </footer>
        </>
      )}

      {settings && <SettingsSheet onClose={() => setSettings(false)} />}

      {welcome && (
        <div className="scrim">
          <div className="sheet sheet-center welcome" role="dialog" aria-label="처음 오셨나요?">
            <div className="sheet-body">
              <div className="hero-mark" aria-hidden="true">
                <span />
              </div>
              <h2>처음 오셨나요?</h2>
              <p>
                이 게임에서 당신은 병원체 쪽입니다. 인류의 방어가 어디서 뚫리는지 찾아내는 것이 목표입니다.
              </p>
              <p className="dim">2분짜리 첫 판으로 조작을 익혀 보세요.</p>
              <div className="welcome-actions">
                <button className="btn" onClick={decline}>
                  바로 시작
                </button>
                <button className="btn primary" onClick={startTutorial} autoFocus>
                  <Icon name="play" size={16} /> 튜토리얼 시작
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** 살아남기 모드의 시작: 이어 하기, 또는 새 지구. 리허설에서 건너올 지식을 미리 보여 준다. */
function SurviveSetup() {
  const saved = peekEarth();
  const k = knowledge();
  const open = RESEARCH.filter((r) => needMet(k, r)).length;
  const [ask, setAsk] = useState(false);
  const going = saved && saved.phase !== 'ended' ? saved : null;
  return (
    <>
      <main className="setup-main">
        <section className="pick">
          <div className="surv-cards">
            <div className="surv-card">
              <small>목표</small>
              <b>
                {ST.endYear}년까지 세기 멸망 확률 {oneIn(ST.goal.safe)} 아래
              </b>
              <span>해마다 행동 세 번으로 시설을 짓고, 방어를 연구하고, 수호자를 키웁니다. 위기가 닥치면 턴제로 맞섭니다.</span>
            </div>
            <div className="surv-card">
              <small>리허설에서 건너오는 것</small>
              <b>
                방어 연구 {open}/{RESEARCH.length}개 열림
              </b>
              <span>
                {k.runs === 0
                  ? '아직 리허설을 하지 않았습니다. 멸망 설계에서 취약점을 찾을수록 더 많은 방어 연구가 열립니다.'
                  : `리허설 ${k.runs}판 · 취약점 ${k.found.length}종 · 써 본 특성 ${k.nodes.length}개. 써 본 특성은 위기 때 미리 보입니다.`}
              </span>
            </div>
            {going && (
              <div className="surv-card on">
                <small>이어 하기</small>
                <b>
                  {going.year}년 · 세기 멸망 확률 {oneIn(risk(going, content).century)}
                </b>
                <span>
                  시설 {going.regions.reduce((n, r) => n + r.fac.length, 0)}곳 · 연구 {going.research.length}개 · 수호자 {going.guardians.length}명
                </span>
              </div>
            )}
          </div>
        </section>
      </main>
      <footer className="setup-foot">
        {going &&
          (ask ? (
            <button className="btn e-danger" onClick={newEarth}>
              지금의 지구를 지우고 새로 시작
            </button>
          ) : (
            <button className="btn" onClick={() => setAsk(true)}>
              새 지구
            </button>
          ))}
        <button className="btn primary big start hum" onClick={going ? openEarth : newEarth}>
          <Icon name="globe" size={18} /> {going ? '이어 하기' : '지구 지키기 시작'}
        </button>
      </footer>
    </>
  );
}
