import type { Branch, Content, DefenseLayer, DiscoveryDef, EndReason, Grade, LogEntry, PillarId, Tier } from '@lr/sim-core';

/** 화면에 나가는 문자열. 코어는 코드와 인자만 남기고, 문장은 여기서 만든다 (현지화 대비). */

export const PILLAR_NAME: Record<PillarId, string> = {
  food: '식량',
  energy: '에너지',
  health: '보건',
  gov: '통치',
  info: '정보',
  logi: '물류',
  eco: '생태',
};

export const ALERT_NAME = ['평시', '주의', '경계', '비상', '총력'];
export const PHASE_NAME: Record<number, string> = { 1: 'Ⅰ 잠복', 2: 'Ⅱ 발현', 3: 'Ⅲ 연쇄', 4: 'Ⅳ 잔존' };

export const GRADE_NAME: Record<Grade, string> = {
  D: '억제',
  C: '대재앙',
  B: '문명 붕괴',
  A: '회복 불능 붕괴',
  S: '멸종',
};

export const GRADE_DESC: Record<Grade, string> = {
  D: '인류가 막아 냈습니다. 사망은 세계 인구의 10%에 못 미칩니다.',
  C: '세계 인구의 10% 이상이 죽었습니다. 문명은 남았습니다.',
  B: '권역의 4분의 3 이상에서 문명이 무너졌습니다. 사람은 남았습니다.',
  A: '생존자가 1%에 못 미치고, 문명을 다시 세울 발판이 없습니다.',
  S: '종을 이을 수 있는 집단이 하나도 남지 않았습니다.',
};

export const BRANCH_NAME: Record<Branch, string> = {
  origin: '발원',
  spread: '확대',
  terminal: '종결',
  conceal: '은폐·교란',
  cascade: '연쇄',
};

export const TIER_NAME: Record<Tier, string> = {
  1: 'T1 · 흔히 관측됨',
  2: 'T2 · 실증됨',
  3: 'T3 · 이론·부분 실증',
  4: 'T4 · 사변',
};

export const LAYER_NAME: Record<DefenseLayer, string> = {
  prevent: '예방',
  respond: '대응',
  resilience: '회복력',
};

export const END_REASON: Record<EndReason, string> = {
  horizon: '관측 기간이 끝났습니다',
  extinct: '남은 사람이 없습니다',
  burnout: '병원체가 사라졌습니다',
  called: '판정을 요청했습니다',
};

export const CAT_NAME: Record<DiscoveryDef['cat'], string> = {
  spread: '확산 경로',
  detect: '탐지 실패',
  cascade: '기둥·연쇄',
  response: '대응 실패',
  refuge: '피난처',
  toll: '규모',
};

function regionName(c: Content, id: string): string {
  return c.regions.find((r) => r.id === id)?.name ?? id;
}
function refugeName(c: Content, id: string): string {
  return c.refuges.find((r) => r.id === id)?.name ?? id;
}
function nodeName(c: Content, id: string): string {
  return c.bio.nodes.find((n) => n.id === id)?.name ?? id;
}
function projectName(c: Content, id: string): string {
  return c.bio.projects.find((p) => p.id === id)?.name ?? id;
}
function pillarName(id: string): string {
  return PILLAR_NAME[id as PillarId] ?? id;
}

export interface DiscoveryView {
  id: string;
  title: string;
  text: string;
  reward: number;
  cat: DiscoveryDef['cat'];
  defense: string;
}

/** 발견 id (`base` 또는 `base:인자`) 를 화면용 문구로 푼다. */
export function discoveryView(c: Content, id: string): DiscoveryView {
  const cut = id.indexOf(':');
  const base = cut < 0 ? id : id.slice(0, cut);
  const arg = cut < 0 ? '' : id.slice(cut + 1);
  const def = c.discoveries.find((d) => d.id === base);
  if (!def) return { id, title: id, text: '', reward: 1, cat: 'spread', defense: '' };
  let from = '';
  let to = '';
  if (base === 'cascade') {
    const [a, b] = arg.split('>');
    from = pillarName(a ?? '');
    to = pillarName(b ?? '');
  }
  const fill = (s: string): string =>
    s
      .replace(/\{region\}/g, regionName(c, arg))
      .replace(/\{pillar\}/g, pillarName(arg))
      .replace(/\{from\}/g, from)
      .replace(/\{to\}/g, to);
  return { id, title: fill(def.title), text: fill(def.text), reward: def.reward, cat: def.cat, defense: fill(def.defense) };
}

/** 관측 일지 한 줄 */
export function formatLog(c: Content, e: LogEntry): string {
  const a = e.args;
  const s = (k: string): string => String(a[k] ?? '');
  const n = (k: string): number => Number(a[k] ?? 0);
  switch (e.code) {
    case 'start':
      return `시뮬레이션 시작 — ${nodeName(c, s('origin'))}, 발원지 ${regionName(c, s('region'))}`;
    case 'node':
      return `설계: 「${nodeName(c, s('node'))}」 획득 (◆ −${n('cost')})`;
    case 'seed':
      return `${regionName(c, s('region'))}에 유입 — ${regionName(c, s('from'))}에서`;
    case 'alert':
      return `경보 격상 — ${ALERT_NAME[n('level')]}`;
    case 'alertDown':
      return `경보 완화 — ${ALERT_NAME[n('level')]}`;
    case 'phase':
      return `국면 전환 — ${PHASE_NAME[n('phase')]}`;
    case 'projectStart':
      return `인류 프로젝트 착수 — ${projectName(c, s('project'))}`;
    case 'projectDone':
      return `인류 프로젝트 완료 — ${projectName(c, s('project'))}`;
    case 'projectBlocked':
      return `인류 프로젝트 중단 — ${projectName(c, s('project'))} (성립 불가)`;
    case 'pillarWarn':
      return `${regionName(c, s('region'))} ${pillarName(s('pillar'))} 기둥 '위태' 진입`;
    case 'pillarCollapse':
      return `${regionName(c, s('region'))} ${pillarName(s('pillar'))} 기둥 '붕괴'`;
    case 'regionCollapse':
      return `${regionName(c, s('region'))} — 권역 붕괴 (문명 지수 20 미만)`;
    case 'discovery': {
      const v = discoveryView(c, s('id'));
      return `취약점 발견 — ${v.title} (◆ +${n('reward')})`;
    }
    case 'drift':
      return `항원 표류 — ${n('n')}번째 변이. 면역 일부가 무효가 됐습니다`;
    case 'refugeInfected':
      return `피난처 유입 — ${refugeName(c, s('refuge'))}`;
    case 'refugeCut':
      return `피난처 고립 — ${refugeName(c, s('refuge'))}의 보급이 끊겼습니다`;
    case 'rewind':
      return `분기 — D+${n('tick')} 시점으로 되감았습니다`;
    case 'end':
      return `시뮬레이션 종료 — ${END_REASON[s('reason') as EndReason] ?? s('reason')}`;
    default:
      return e.code;
  }
}

/** 노드 효과를 한 줄씩 풀어 쓴다 (원인 분해용). */
export function effectLines(c: Content, nodeId: string): string[] {
  const node = c.bio.nodes.find((x) => x.id === nodeId);
  if (!node) return [];
  const out: string[] = [];
  for (const e of node.effects) {
    switch (e.trait) {
      case 'beta':
        out.push(`전파력 +${Math.round(e.value * 100)}`);
        break;
      case 'aerosol':
        out.push(`거리두기 효과 −${Math.round(e.value * 100)}%`);
        break;
      case 'asym':
        out.push(`무증상 비율 +${Math.round(e.value * 100)}%p`);
        break;
      case 'incubHide':
        out.push(`드러나는 환자 −${Math.round(e.value * 100)}%`);
        break;
      case 'envPersist':
        out.push('해상 화물 전파 강화, 거리두기 효과 −30%');
        break;
      case 'reach':
        out.push(`피난처 도달 수준 +${e.value}`);
        break;
      case 'coldAdapt':
        out.push('한랭 권역 전파 0.82배 → 1.1배');
        break;
      case 'tropicAdapt':
        out.push('열대·건조 권역 전파 0.8배 → 1.1배');
        break;
      case 'drift':
        out.push('유행 규모에 비례해 변이 사건 발생');
        break;
      case 'waning':
        out.push(`면역이 약 ${Math.round(1 / e.value)}일에 걸쳐 사라짐 (기본 약 450일)`);
        break;
      case 'delayed':
        out.push('사망 지연 4일 → 25일, 숙주 소진 −70%');
        break;
      case 'ifrMult':
        out.push(`치명률 ×${e.value}`);
        break;
      case 'healthLoad':
        out.push(`병상 부담 ×${e.value}`);
        break;
      case 'chronic':
        out.push(`회복자의 ${Math.round(e.value * 100)}%가 만성 후유`);
        break;
      case 'hcwAttrition':
        out.push('과부하 권역의 보건 기둥이 계속 깎임');
        break;
      case 'crop':
        out.push('감염이 지나간 권역의 식량·생태 기둥 직접 타격');
        break;
      case 'mimic':
        out.push(`원인 규명 전까지 드러나는 환자·사망 −${Math.round(e.value * 100)}%`);
        break;
      case 'diagEvasion':
        out.push(`진단 체계 작업량 +${Math.round(e.value * 100)}%, 탐지 저하`);
        break;
      case 'fatigueBoost':
        out.push('방역 피로 누적 2배');
        break;
      case 'misinfo':
        out.push('순응도 −30%, 접종률 −40%, 정보·통치 기둥 부담');
        break;
      case 'govCascade':
        out.push('보건 40 미만 권역의 통치 기둥에 추가 부담');
        break;
      case 'supplyCascade':
        out.push('방역 조치의 물류 부담 2.6배');
        break;
      case 'costMult':
        out.push(`이후 노드 비용 ×${e.value}`);
        break;
      case 'reservoir':
        out.push('근절 캠페인 무효, 사라진 권역에 재유입');
        break;
      default:
        break;
    }
  }
  if (node.trigger === 'multiSeed') out.push('허브 권역 3곳에 즉시 유입');
  return out;
}
