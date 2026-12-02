import { useEffect, useState } from 'react';
import { content } from '@lr/content';
import { CausalGraph } from '../components/CausalGraph';
import { Globe } from '../components/Globe';
import {
  Advisor,
  BottomHud,
  HumanitySheet,
  LogSheet,
  MenuSheet,
  PauseToast,
  RefugeSheet,
  RegionCard,
  RewindSheet,
  StatusChips,
  TopBar,
  ViewSwitch,
} from '../components/Hud';
import { SystemView } from '../components/SystemView';
import {
  S,
  buy,
  closeGraph,
  focusNode,
  openGraph,
  requestVerdict,
  rewind,
  selectRegion,
  setAutoPause,
  setSpeed,
  setView,
  toSetup,
  togglePause,
} from '../session';
import { tutorialGuiding } from '../tutorial';

type Panel = 'menu' | 'log' | 'rewind' | 'humanity' | 'refuges' | null;

/** 플레이 화면: 지구가 화면 전체를 쓰고, HUD 가 그 위에 얹힌다. */
export function Play({ version }: { version: number }) {
  const world = S.world;
  const [panel, setPanel] = useState<Panel>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent): void => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        if (!S.graphOpen) togglePause();
      } else if (e.key === '1' || e.key === '2' || e.key === '3') {
        setSpeed(Number(e.key) as 1 | 2 | 3);
      } else if (e.key === 'g' || e.key === 'G') {
        if (S.graphOpen) closeGraph();
        else openGraph();
      } else if (e.key === 'Tab') {
        e.preventDefault();
        setView(S.view === 'globe' ? 'system' : 'globe');
      } else if (e.key === 'Escape') {
        if (S.graphOpen) closeGraph();
        else setPanel(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (!world) return null;
  const refugesAlive = world.refuges.filter((f, i) => f.pop >= content.refuges[i].pop * 0.5).length;
  const close = (): void => setPanel(null);

  return (
    <div className="play">
      <div className={`stage v-${S.view}`}>
        {S.view === 'globe' ? (
          <Globe world={world} content={content} version={version} selected={S.selected} onSelect={selectRegion} />
        ) : (
          <SystemView world={world} content={content} selected={S.selected} onSelect={selectRegion} />
        )}
      </div>

      <TopBar
        world={world}
        content={content}
        paused={S.paused}
        speed={S.speed}
        tokens={S.tokens}
        onMenu={() => setPanel('menu')}
        onLog={() => setPanel('log')}
        onRewind={() => setPanel('rewind')}
        onPause={togglePause}
        onSpeed={setSpeed}
      />
      <StatusChips world={world} content={content} />
      <ViewSwitch
        view={S.view}
        refuges={refugesAlive}
        refugeTotal={world.refuges.length}
        onView={setView}
        onRefuges={() => setPanel('refuges')}
      />
      <PauseToast note={S.paused ? S.pauseNote : ''} onResume={togglePause} />

      {S.view === 'globe' && S.selected && (
        <RegionCard world={world} content={content} id={S.selected} onClose={() => selectRegion(null)} />
      )}
      {S.view === 'globe' && !tutorialGuiding() && <Advisor world={world} />}
      <BottomHud world={world} content={content} onGraph={() => openGraph()} onHumanity={() => setPanel('humanity')} />

      {panel === 'humanity' && <HumanitySheet world={world} content={content} onClose={close} />}
      {panel === 'refuges' && <RefugeSheet world={world} content={content} onClose={close} />}
      {panel === 'log' && <LogSheet world={world} content={content} onClose={close} />}
      {panel === 'rewind' && (
        <RewindSheet world={world} checkpoints={S.checkpoints} tokens={S.tokens} onRewind={rewind} onClose={close} />
      )}
      {panel === 'menu' && (
        <MenuSheet autoPause={S.autoPause} onAutoPause={setAutoPause} onVerdict={requestVerdict} onQuit={toSetup} onClose={close} />
      )}

      {S.graphOpen && (
        <CausalGraph world={world} content={content} focus={S.focusNode} onFocus={focusNode} onBuy={buy} onClose={closeGraph} />
      )}
    </div>
  );
}
