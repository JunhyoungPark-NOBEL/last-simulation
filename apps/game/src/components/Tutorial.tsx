import { useEffect, useState } from 'react';
import type { CSSProperties } from 'react';
import { STEPS, Tut, currentStep, endTutorial, nextStep } from '../tutorial';

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const PAD = 6;
const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/**
 * 튜토리얼 말풍선. 가리키는 요소 둘레만 밝게 남기고 나머지를 어둡게 덮는다.
 * 행동 단계에서는 밝은 자리만 누를 수 있고, 설명 단계에서는 '다음'만 누를 수 있다.
 */
export function Tutorial() {
  const st = Tut.shown ? currentStep() : null;
  const id = st ? st.id : '';
  const target = st && st.target ? st.target : '';
  const scroll = !!(st && st.scroll);
  const [box, setBox] = useState<Box | null>(null);
  const [vp, setVp] = useState({ w: window.innerWidth, h: window.innerHeight });

  // 가리키는 요소의 자리를 따라간다 (서랍이 미끄러져 들어오는 동안에도 맞도록 매 프레임 확인)
  useEffect(() => {
    if (!id) return undefined;
    let raf = 0;
    let prev = '';
    let scrolled = false;
    const follow = (): void => {
      let next: Box | null = null;
      const el = target ? document.querySelector(target) : null;
      if (el) {
        if (scroll && !scrolled) {
          scrolled = true;
          el.scrollIntoView({ block: 'center', inline: 'center' });
        }
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.height > 0) next = { x: r.left, y: r.top, w: r.width, h: r.height };
      }
      const key = `${next ? `${Math.round(next.x)},${Math.round(next.y)},${Math.round(next.w)},${Math.round(next.h)}` : 'none'}|${window.innerWidth}x${window.innerHeight}`;
      if (key !== prev) {
        prev = key;
        setBox(next);
        setVp({ w: window.innerWidth, h: window.innerHeight });
      }
      raf = requestAnimationFrame(follow);
    };
    follow();
    return () => cancelAnimationFrame(raf);
  }, [id, target, scroll]);

  if (!st) return null;
  const action = !!st.done;
  const n = STEPS.indexOf(st) + 1;
  const hole = box && target ? { x: Math.max(0, box.x - PAD), y: Math.max(0, box.y - PAD), w: box.w + PAD * 2, h: box.h + PAD * 2 } : null;

  const W = Math.min(340, vp.w - 24);
  let cardStyle: CSSProperties = { width: W };
  let arrow: { side: 'up' | 'down'; x: number } | null = null;
  if (hole) {
    const cx = hole.x + hole.w / 2;
    const left = clamp(cx - W / 2, 12, vp.w - W - 12);
    const below = hole.y + hole.h / 2 < vp.h / 2;
    cardStyle = below ? { width: W, left, top: hole.y + hole.h + 14 } : { width: W, left, bottom: vp.h - hole.y + 14 };
    arrow = { side: below ? 'up' : 'down', x: clamp(cx - left, 24, W - 24) };
  }

  return (
    <div className="tut" role="dialog" aria-label={`튜토리얼 ${n}/${STEPS.length}: ${st.title}`}>
      {/* 누를 수 없는 자리를 막는다 */}
      {hole && action && (
        <>
          <div className="tut-block" style={{ left: 0, top: 0, right: 0, height: hole.y }} />
          <div className="tut-block" style={{ left: 0, top: hole.y + hole.h, right: 0, bottom: 0 }} />
          <div className="tut-block" style={{ left: 0, top: hole.y, width: hole.x, height: hole.h }} />
          <div className="tut-block" style={{ left: hole.x + hole.w, top: hole.y, right: 0, height: hole.h }} />
        </>
      )}
      {hole && !action && <div className="tut-block" style={{ inset: 0 }} />}
      {!hole && !action && <div className="tut-dim" />}
      {hole && <div className={`tut-ring${action ? ' act' : ''}`} style={{ left: hole.x, top: hole.y, width: hole.w, height: hole.h }} />}

      <div className={`tut-card${hole ? '' : ' center'}`} style={cardStyle}>
        {arrow && <i className={`tut-arrow ${arrow.side}`} style={{ left: arrow.x }} />}
        <div className="tut-top">
          <span className="tut-step">
            {n} / {STEPS.length}
          </span>
          <button className="tut-skip" onClick={endTutorial}>
            건너뛰기
          </button>
        </div>
        <h3>{st.title}</h3>
        <p>{st.body}</p>
        {action ? (
          <div className="tut-do">직접 눌러 보세요</div>
        ) : (
          <div className="tut-actions">
            <button key={st.id} className="btn primary small" onClick={nextStep} autoFocus>
              {st.button ?? '다음'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
