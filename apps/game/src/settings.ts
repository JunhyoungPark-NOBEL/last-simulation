import { touch } from './session';

/**
 * 기기에 남는 화면 설정. 판의 결과에는 영향을 주지 않는다.
 * 화면 색은 <html data-theme> 로 전하고, 실제 색 값은 styles.css 의 변수가 정한다.
 */
export type Theme = 'dark' | 'light';

const KEY = 'lr.settings.v1';
/** 브라우저 주소창·상태 표시줄에 쓰는 색 */
const BAR: Record<Theme, string> = { dark: '#07111f', light: '#f3efe6' };

export const Settings: { theme: Theme } = { theme: 'dark' };

/** Android 앱(Capacitor)에서만 있는 창구: 상태 표시줄의 글자색을 바꾼다 */
interface NativeBars {
  Capacitor?: { Plugins?: { SystemBars?: { setStyle?: (o: { style: 'DARK' | 'LIGHT' }) => Promise<void> } } };
}

function apply(): void {
  document.documentElement.dataset.theme = Settings.theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', BAR[Settings.theme]);
  // 'DARK' = 어두운 바탕용(밝은 글자), 'LIGHT' = 밝은 바탕용(어두운 글자)
  try {
    const bars = (window as unknown as NativeBars).Capacitor?.Plugins?.SystemBars;
    void bars?.setStyle?.({ style: Settings.theme === 'light' ? 'LIGHT' : 'DARK' })?.catch(() => undefined);
  } catch {
    // 브라우저에서는 해당 없음
  }
}

/** 앱을 띄울 때 한 번: 저장된 설정을 읽어 화면에 입힌다. */
export function initSettings(): void {
  try {
    const raw = localStorage.getItem(KEY);
    const saved = raw ? (JSON.parse(raw) as { theme?: unknown }) : null;
    if (saved && (saved.theme === 'light' || saved.theme === 'dark')) Settings.theme = saved.theme;
  } catch {
    // 저장소를 못 쓰는 환경에서는 기본값(어두운 색)으로 둔다
  }
  apply();
}

export function setTheme(theme: Theme): void {
  if (Settings.theme === theme) return;
  Settings.theme = theme;
  try {
    localStorage.setItem(KEY, JSON.stringify(Settings));
  } catch {
    // 저장하지 못해도 이번 실행 동안은 적용된다
  }
  apply();
  touch();
}
