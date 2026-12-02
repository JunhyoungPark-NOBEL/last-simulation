import type { Content } from '@lr/sim-core';
import { CLASS, OUTCOME_NAME } from './data';
import { RESEARCH_BY_ID } from './earth';
import type { BattleLine, ClassId, ResearchDef } from './types';

/** 살아남기 모드의 문장. 코어는 코드와 인자만 남기고, 문장은 여기서 만든다. */

export function nodeName(c: Content, id: string): string {
  return c.bio.nodes.find((n) => n.id === id)?.name ?? id;
}

const n0 = (x: string | number): string => String(Math.round(Number(x)));

function skillName(who: string | number, id: string | number): string {
  const def = CLASS[who as ClassId];
  const s = def?.skills.find((k) => k.id === id);
  return s ? `${def.person} · ${s.name}` : String(id);
}

/** 조우 기록 한 줄 */
export function battleText(c: Content, l: BattleLine): string {
  const a = l.args;
  switch (l.code) {
    case 'detect':
      return `${skillName(a.who, a.skill)} — 전개를 밝히고, 이번 전개의 기세 −${n0(a.v)}`;
    case 'jammed':
      return `${skillName(a.who, a.skill)} — 통하지 않았습니다. 「${nodeName(c, String(a.node))}」이었습니다.`;
    case 'contain':
      return `${skillName(a.who, a.skill)} — 차단 +${n0(a.v)}`;
    case 'relieve':
      return `${skillName(a.who, a.skill)} — 피해 −${n0(a.v)}`;
    case 'persuade':
      return `${skillName(a.who, a.skill)} — 협조 +${n0(a.v)}`;
    case 'push':
      return `${skillName(a.who, a.skill)} — 해결 +${n0(a.v)}`;
    case 'card': {
      const name = nodeName(c, String(a.node));
      const blocked = Number(a.block) > 0.5 ? ` (차단 ${n0(Math.min(Number(a.block), Number(a.push)))})` : '';
      return `전개 「${name}」 — 기세 +${n0(a.gain)}${blocked}${a.hidden ? ' · 가려져 있었습니다' : ''}`;
    }
    case 'countered':
      return `「${nodeName(c, String(a.node))}」의 효과를 막았습니다.`;
    case 'fog':
      return '다음 전개가 가려졌습니다.';
    case 'surge':
      return `다음 전개의 기세가 ${n0(a.v)} 더 오릅니다.`;
    case 'coop':
      return `협조가 ${n0(a.v)} 깎였습니다.`;
    case 'shielded':
      return '협조를 지켜 냈습니다.';
    case 'damage':
      return `피해가 ${n0(a.v)} 늘었습니다.`;
    case 'setback':
      return `해결이 ${n0(a.v)} 뒤로 밀렸습니다.`;
    case 'tire':
      return '다음 라운드의 행동력이 1 줄어듭니다.';
    case 'win':
      return `해결 프로젝트를 끝냈습니다 — ${OUTCOME_NAME[a.outcome as keyof typeof OUTCOME_NAME] ?? ''}`;
    case 'lose':
      return '기세가 끝까지 찼습니다. 위기가 재앙으로 커졌습니다.';
    case 'drawn':
      return '끝내 해결하지 못했습니다. 위기가 길어지며 상처를 남겼습니다.';
    default:
      return l.code;
  }
}

/** 잠긴 연구를 여는 방법 한 줄 */
export function needText(c: Content, def: ResearchDef): string {
  if (def.need.disc) {
    const d = c.discoveries.find((x) => x.id === def.need.disc);
    const title = (d?.title ?? def.need.disc)
      .replace('연쇄: {from} → {to}', '기둥 연쇄')
      .replace(/\{region\}\s*/g, '')
      .replace(/\{pillar\}\s*/g, '')
      .trim();
    return `리허설에서 「${title}」 취약점을 찾으면 열립니다.`;
  }
  if (def.need.node) {
    const origin = c.bio.origins.find((o) => o.id === def.need.node);
    if (origin) return `리허설에서 「${origin.scenario}」 시나리오를 해 보면 열립니다.`;
    return `리허설에서 「${nodeName(c, def.need.node)}」 특성을 써 보면 열립니다.`;
  }
  return '';
}

export function researchName(id: string): string {
  return RESEARCH_BY_ID[id]?.name ?? id;
}
