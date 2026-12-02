import { useState } from 'react';
import { content } from '@lr/content';
import {
  BT,
  CLASS,
  FAMILY_NAME,
  FAMILY_ROLE,
  OUTCOME_NAME,
  OUTCOME_TEXT,
  PHASE_NAME as CRISIS_PHASE,
  SCENARIOS,
  battleText,
  canUse,
  cardAt,
  cardDef,
  countered,
  eligible,
  guardian,
  incoming,
  nodeName,
  perks,
  phaseOf,
  skillValue,
  suggestTeam,
} from '@lr/survival';
import type { BattleCard, ClassId, Crisis, Earth, Family, SkillBlock, SkillDef } from '@lr/survival';
import { Sheet } from '../components/Hud';
import { Icon } from '../components/Icons';
import { finishCrisis, finishRound, skill as useSkillNow, startFight } from '../earthStore';

/*
 * 위기 조우 화면 (턴제).
 * 위에는 기세·해결·피해·협조, 가운데는 이번 전개 카드, 아래는 대응팀 셋의 기술.
 * 기술은 한 번 누르면 설명이 뜨고, 한 번 더 누르면 쓴다.
 */

const HELP = 'lr.battle.help';
const FAMILIES: Family[] = ['detect', 'contain', 'relieve', 'persuade', 'push'];

const BLOCKED: Record<SkillBlock, string> = {
  stage: '',
  used: '이번 라운드에 이미 썼습니다',
  ap: '행동력이 모자랍니다',
  burnout: '소진되어 움직일 수 없습니다',
  jam: '이번 전개에는 탐지가 통하지 않습니다',
  none: '',
};

const n0 = (x: number): string => String(Math.round(x));

function effectText(e: Earth, cls: ClassId, s: SkillDef): string {
  const v = n0(skillValue(e, cls, s));
  switch (s.family) {
    case 'detect':
      return `전개 ${s.reveal ?? 1}장을 밝히고, 이번 전개의 기세 −${v}`;
    case 'contain':
      return `차단 +${v}`;
    case 'relieve':
      return `피해 −${v}`;
    case 'persuade':
      return `협조 +${v}`;
    case 'push':
      return `해결 +${v}${s.heal ? ` · 피해 −${s.heal}` : ''}${s.coopCost ? ` · 협조 −${s.coopCost}` : ''}`;
  }
}

export function Battle({ e }: { e: Earth }) {
  const cr = e.crisis;
  if (!cr) return null;
  return cr.stage === 'team' ? <TeamPick e={e} cr={cr} /> : <Fight e={e} cr={cr} />;
}

// ───────── 대응팀 고르기 ─────────

function TeamPick({ e, cr }: { e: Earth; cr: Crisis }) {
  const ok = eligible(e);
  const [team, setTeam] = useState<ClassId[]>(() => suggestTeam(e));
  const sc = SCENARIOS[cr.scenario];
  const region = content.regions.find((d) => d.id === cr.regions[0])?.name ?? '';
  const seen = cr.deck.filter((k) => k.open).length;
  const P = perks(e);
  const toggle = (cls: ClassId): void => {
    if (team.includes(cls)) setTeam(team.filter((c) => c !== cls));
    else if (team.length < BT.team) setTeam([...team, cls]);
  };
  const hasPush = team.some((cls) => CLASS[cls].skills.some((s) => s.family === 'push'));
  return (
    <div className="battle">
      <div className="b-intro">
        <p className="eyebrow sig">
          <Icon name="alert" size={15} /> 위기 발생 · {e.year}년
        </p>
        <h2>
          {region} — {sc.name}
        </h2>
        <p className="b-lead">{sc.lead}</p>
        <div className="b-facts">
          <span className="chip">
            세기
            <span className="pips">
              {[1, 2, 3].map((k) => (
                <i key={k} className={k <= cr.tier ? 'on' : ''} />
              ))}
            </span>
          </span>
          <span className="chip">
            전개 {cr.deck.length}장 가운데 <b>{seen}장</b>을 리허설에서 봤습니다
          </span>
        </div>
        <div className="b-facts">
          <span className="chip ok">기세 {n0(cr.momentum)}에서 시작</span>
          <span className="chip ok">협조 {n0(cr.coop)}에서 시작</span>
          {P.push > 0 && <span className="chip ok">돌파 +{n0(P.push * 100)}%</span>}
          {P.contain > 0 && <span className="chip ok">봉쇄 +{n0(P.contain * 100)}%</span>}
        </div>

        <h3 className="sheet-sub">
          대응팀 — 셋을 고르세요 ({team.length}/{BT.team})
        </h3>
        <div className="b-pick">
          {e.guardians.map((g) => {
            const def = CLASS[g.cls];
            const can = ok.includes(g.cls);
            const on = team.includes(g.cls);
            return (
              <button key={g.cls} className={`b-pick-card${on ? ' on' : ''}`} disabled={!can || (!on && team.length >= BT.team)} onClick={() => toggle(g.cls)}>
                <span className="b-pick-head">
                  <b>{def.person}</b>
                  <span>
                    {def.name} · Lv {g.level}
                  </span>
                  {on && <Icon name="check" size={16} />}
                </span>
                <small>{can ? def.skills.map((s) => FAMILY_NAME[s.family]).join(' · ') : '소진되어 나설 수 없습니다'}</small>
                {g.stress >= 50 && can && <small className="b-warn">스트레스 {n0(g.stress)}</small>}
              </button>
            );
          })}
        </div>
        {!hasPush && team.length > 0 && <p className="b-warn">「돌파」를 가진 사람이 없으면 해결 프로젝트를 끝낼 수 없습니다.</p>}
        <div className="sheet-foot">
          <button className="btn primary big" disabled={team.length === 0} onClick={() => startFight(team)}>
            대응 시작 <Icon name="chevron" size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

// ───────── 조우 ─────────

function Meter({ label, tone, value, max, note, warn }: { label: string; tone: 'sig' | 'hum'; value: number; max: number; note?: string; warn?: boolean }) {
  return (
    <div className={`b-meter ${tone}${warn ? ' warn' : ''}`}>
      <div className="b-meter-head">
        <b>{label}</b>
        {note && <em>{note}</em>}
        <span>
          {n0(value)} / {max}
        </span>
      </div>
      <div className="b-bar">
        <span style={{ width: `${Math.max(0, Math.min(100, (value / max) * 100))}%` }} />
      </div>
    </div>
  );
}

function CardView({ cr, card, now }: { cr: Crisis; card: BattleCard | undefined; now: boolean }) {
  if (!card) {
    return (
      <div className="b-card ghost">
        <small>다음 전개</small>
        <b>—</b>
      </div>
    );
  }
  const def = cardDef(card);
  if (!card.open) {
    return (
      <div className={`b-card hidden${now ? ' now' : ''}`}>
        <small>{now ? '이번 전개' : '다음 전개'}</small>
        <b>? 가려진 전개</b>
        {now && <p>기세가 더 크게 오르고, 무슨 효과인지 알 수 없습니다. 「탐지」로 밝힐 수 있습니다.</p>}
      </div>
    );
  }
  const stopped = now && countered(cr);
  return (
    <div className={`b-card${now ? ' now' : ''}${stopped ? ' stopped' : ''}`}>
      <small>
        {now ? '이번 전개' : '다음 전개'} · {CRISIS_PHASE[def.phase]}
      </small>
      <b>{nodeName(content, card.node)}</b>
      {now && (
        <>
          <p>{def.text}</p>
          {def.counter && def.special && (
            <span className={`b-counter${stopped ? ' ok' : ''}`}>
              {stopped ? (
                <>
                  <Icon name="check" size={14} /> 효과를 막았습니다
                </>
              ) : (
                <>
                  「{FAMILY_NAME[def.counter]}」 기술을 쓰면 효과를 막습니다
                </>
              )}
            </span>
          )}
        </>
      )}
    </div>
  );
}

function Fight({ e, cr }: { e: Earth; cr: Crisis }) {
  const [pick, setPick] = useState<{ cls: ClassId; id: string } | null>(null);
  const [help, setHelp] = useState<boolean>(() => {
    try {
      return localStorage.getItem(HELP) !== '1';
    } catch {
      return false;
    }
  });
  const closeHelp = (): void => {
    setHelp(false);
    try {
      localStorage.setItem(HELP, '1');
    } catch {
      // 다음에 한 번 더 보일 뿐이다
    }
  };

  const sc = SCENARIOS[cr.scenario];
  const region = content.regions.find((d) => d.id === cr.regions[0])?.name ?? '';
  const now = cardAt(cr, cr.round);
  const next = cardAt(cr, cr.round + 1);
  const inc = incoming(cr);
  const done = cr.stage === 'done';
  const picked = pick ? CLASS[pick.cls].skills.find((s) => s.id === pick.id) : undefined;
  const pickWhy = pick ? canUse(e, pick.cls, pick.id) : null;
  const lines = cr.log.slice(-3);
  // 지금 쓰면 좋은 계통: 가려진 전개에는 탐지, 보이는 전개에는 그 효과를 막는 계통 (기술 단추에 표시한다)
  const nowDef = now && now.open ? cardDef(now) : null;
  const hintFam = now && !now.open ? 'detect' : nowDef && nowDef.special && nowDef.counter && !countered(cr) ? nowDef.counter : null;

  const use = (cls: ClassId, id: string): void => {
    if (pick && pick.cls === cls && pick.id === id) {
      if (useSkillNow(cls, id)) setPick(null);
      return;
    }
    setPick({ cls, id });
  };

  return (
    <div className="battle">
      <header className="b-top">
        <div className="b-title">
          <b>
            {region} · {sc.name}
          </b>
          <span>
            라운드 {cr.round}/{cr.maxRounds} · {CRISIS_PHASE[phaseOf(cr)]}
          </span>
        </div>
        <button className="icon-btn" onClick={() => setHelp(true)} aria-label="도움말">
          <Icon name="help" />
        </button>
      </header>

      <div className="b-body">
        <section className="b-meters">
          <Meter
            label="기세"
            tone="sig"
            value={cr.momentum}
            max={100}
            note={done ? undefined : now && now.open ? (inc.gain > 0.5 ? `이번 라운드 +${n0(inc.gain)}` : '이번 라운드 막음') : '이번 라운드 +?'}
            warn={cr.momentum + inc.gain >= 85}
          />
          <Meter label={sc.project} tone="hum" value={cr.project} max={cr.goal} />
          <div className="b-mini">
            <span title="적을수록 좋은 결과가 됩니다">
              피해 <b className={cr.damage >= BT.held ? 'neg' : ''}>{n0(cr.damage)}</b>
            </span>
            <span title="높을수록 봉쇄가 잘 통합니다">
              협조 <b>{n0(cr.coop)}</b>
            </span>
            <span title="이번 라운드에 쌓은 차단">
              차단 <b>{n0(cr.block)}</b>
            </span>
          </div>
        </section>

        <section className="b-cards">
          <CardView cr={cr} card={now} now />
          <CardView cr={cr} card={next} now={false} />
        </section>

        <section className="b-team">
          {cr.team.map((cls) => {
            const def = CLASS[cls];
            const g = guardian(e, cls);
            if (!g) return null;
            return (
              <div key={cls} className={`b-guardian${g.stress >= 100 ? ' out' : ''}`}>
                <div className="b-who">
                  <b>{def.person}</b>
                  <span>
                    {def.name} · Lv {g.level}
                  </span>
                  <div className={`b-stress${g.stress >= 70 ? ' high' : ''}`} title="스트레스. 100이면 소진됩니다">
                    <span style={{ width: `${g.stress}%` }} />
                  </div>
                </div>
                <div className="b-skills">
                  {def.skills.map((s) => {
                    const why = canUse(e, cls, s.id);
                    const on = !!pick && pick.cls === cls && pick.id === s.id;
                    return (
                      <button
                        key={s.id}
                        className={`b-skill f-${s.family}${on ? ' on' : ''}${why ? ' off' : ''}${!why && hintFam === s.family ? ' hint' : ''}`}
                        onClick={() => use(cls, s.id)}
                        disabled={done}
                        aria-pressed={on}
                      >
                        <b>{s.name}</b>
                        <span>
                          {FAMILY_NAME[s.family]}
                          <i className="b-ap">
                            {Array.from({ length: s.ap }, (_, k) => (
                              <u key={k} />
                            ))}
                          </i>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>

        <section className="b-log" aria-live="polite">
          {lines.length === 0 ? <p className="dim">기술을 눌러 설명을 보고, 한 번 더 눌러 쓰세요.</p> : lines.map((l, k) => <p key={`${cr.log.length}-${k}`}>{battleText(content, l)}</p>)}
        </section>
      </div>

      <footer className="b-foot">
        {pick && picked && !done ? (
          <div className="b-detail">
            <div className="b-detail-text">
              <b>
                {picked.name} <i>{FAMILY_NAME[picked.family]}</i>
              </b>
              <span>{pickWhy && BLOCKED[pickWhy] ? BLOCKED[pickWhy] : `${effectText(e, pick.cls, picked)}. ${picked.text}`}</span>
            </div>
            <button className="btn primary" disabled={!!pickWhy} onClick={() => use(pick.cls, pick.id)}>
              쓰기
              <i className="b-ap">
                {Array.from({ length: picked.ap }, (_, k) => (
                  <u key={k} />
                ))}
              </i>
            </button>
          </div>
        ) : null}
        <div className="b-end">
          <span className="b-apbox" aria-label={`행동력 ${cr.ap}`}>
            <small>행동력</small>
            <span className="e-pips">
              {Array.from({ length: BT.ap }, (_, k) => (
                <i key={k} className={k < cr.ap ? 'on' : ''} />
              ))}
            </span>
          </span>
          <button
            className={`btn big${cr.ap <= 0 ? ' primary' : ''}`}
            disabled={done}
            onClick={() => {
              setPick(null);
              finishRound();
            }}
          >
            라운드 끝내기 <Icon name="chevron" size={18} />
          </button>
        </div>
      </footer>

      {done && cr.outcome && (
        <div className="scrim">
          <section className="sheet sheet-center b-result" role="dialog" aria-label="위기의 결과">
            <div className="sheet-body">
              <p className="eyebrow">
                {region} · {sc.name}
              </p>
              <h2 className={cr.outcome === 'perfect' || cr.outcome === 'held' ? 'good' : 'bad'}>{OUTCOME_NAME[cr.outcome]}</h2>
              <p>{OUTCOME_TEXT[cr.outcome]}</p>
              <ul className="e-lines">
                <li>
                  <span>걸린 라운드</span>
                  <b>{cr.round}</b>
                </li>
                <li>
                  <span>피해</span>
                  <b>{n0(cr.damage)}</b>
                </li>
                <li>
                  <span>{sc.project}</span>
                  <b>
                    {n0(Math.min(cr.project, cr.goal))} / {cr.goal}
                  </b>
                </li>
              </ul>
              <div className="sheet-foot">
                <button className="btn primary big" onClick={finishCrisis} autoFocus>
                  지구로 돌아가기 <Icon name="chevron" size={18} />
                </button>
              </div>
            </div>
          </section>
        </div>
      )}

      {help && (
        <Sheet title="위기에 맞서는 법" side="center" onClose={closeHelp}>
          <ul className="e-steps">
            <li>
              <b>기세</b>가 100이 되기 전에 <b>해결</b>을 끝까지 채우면 이깁니다. 기세가 높을수록 <b>피해</b>가 빨리 쌓이고, 피해가 적을수록 좋은 결과가 됩니다.
            </li>
            <li>
              위기는 라운드마다 <b>전개 카드</b> 한 장을 냅니다. 리허설에서 써 본 특성은 보이고, 아니면 가려져 있습니다.
            </li>
            <li>
              라운드마다 <b>행동력 {BT.ap}</b>을 셋이 나눠 씁니다. 같은 기술은 한 라운드에 한 번, 쓸수록 그 사람이 지칩니다.
            </li>
          </ul>
          <div className="b-families">
            {FAMILIES.map((f) => (
              <div key={f} className={`b-family f-${f}`}>
                <b>{FAMILY_NAME[f]}</b>
                <span>{FAMILY_ROLE[f]}</span>
              </div>
            ))}
          </div>
          <div className="sheet-foot">
            <button className="btn primary" onClick={closeHelp}>
              알겠습니다
            </button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
