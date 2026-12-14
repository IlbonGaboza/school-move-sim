import { useEffect } from 'react';
import { useStore } from './store';
import { useT } from './hooks';
import { Header } from './components/Header';
import { MapView } from './components/MapView';
import { Timeline } from './components/Timeline';
import { SidePanel } from './components/SidePanel';
import { Results } from './components/Results';
import { WhatIf } from './components/WhatIf';
import { Research } from './components/Research';

export default function App() {
  const t = useT();
  const { init, mode, finished, error, loading, result } = useStore();

  useEffect(() => { document.documentElement.lang = useStore.getState().lang; init(); }, [init]);

  // 재생 시계: 하나의 requestAnimationFrame 이 공통 시간을 움직인다
  useEffect(() => {
    let raf = 0, last = performance.now();
    const loop = (now: number) => { useStore.getState().tick(Math.min(100, now - last), now); last = now; raf = requestAnimationFrame(loop); };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  return (
    <>
      <Header />
      <main className="wrap">
        {error && <div className="error"><b>{t.errorTitle}</b> {error}</div>}
        {!result && loading && <p className="muted pad">{t.loading}</p>}
        {result && (
          <>
            <div className="legend">
              <span><i className="lg-dot" />{t.legendGroup}</span>
              <span><i className="lg-heat" />{t.legendMeet}</span>
              <span><i className="lg-stair" />{t.legendStair}</span>
              <span className="view-seg"><button aria-pressed>{t.view2d}</button><button disabled>{t.view3d}</button></span>
            </div>
            <div className="main">
              <div className="stage"><MapView /><Timeline /><p className="note">{t.sample} {t.visualNote}</p></div>
              <SidePanel />
            </div>
            {(finished || mode === 'research') && <Results />}
            {mode === 'easy' ? <WhatIf /> : <Research />}
          </>
        )}
      </main>
    </>
  );
}
