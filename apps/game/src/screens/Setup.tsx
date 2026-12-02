import { useState } from 'react';
import { content, GRADE_NAME, PREP_ORDER } from '@lr/content';
import { loadCodex } from '../codex';
import { SettingsSheet } from '../components/Hud';
import { Icon } from '../components/Icons';
import { S, setConfig, startRun } from '../session';
import { declineTutorial, startTutorial, tutorialSeen } from '../tutorial';

/** 첫 문장만: 카드에는 한 줄만 싣는다 */
const firstSentence = (text: string): string => {
  const i = text.indexOf('. ');
  return i < 0 ? text : text.slice(0, i + 1);
};

/** 시작 화면: 시나리오 · 세계 준비도 · 발원지를 고르고 시작한다. */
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
        <p className="hero-sub">멸망의 경로를 설계하고, 방어가 뚫리는 자리를 찾아 기록하세요.</p>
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
