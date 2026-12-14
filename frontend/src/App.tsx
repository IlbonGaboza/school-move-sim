import { useEffect } from 'react';
import { useStore } from './store';
import { useT } from './hooks';
import { Footer, Header } from './components/Header';
import { Insights } from './components/Insights';
import { Clock } from './components/Icons';
import { fmtTime } from './lib/geometry';
import { MapView } from './components/MapView';
import { Timeline } from './components/Timeline';
import { SidePanel } from './components/SidePanel';
import { Report } from './components/Report';
import { WhatIf } from './components/WhatIf';
import { Research } from './components/Research';
import { Scene3D, webglAvailable } from './components/Scene3D';

export default function App() {
  const t = useT();
  const { init, mode, finished, error, loading, result, view, setView, time } = useStore();
  // 처음 열 때: WebGL 이 되고 화면이 넓으면 3D, 휴대폰이면 2D
  const can3d = webglAvailable();
  const shown = view === '3d' || view === '2d' ? (view === '3d' && !can3d ? '2d' : view) : (can3d && window.innerWidth >= 700 ? '3d' : '2d');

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
            <section className="question">
              <h2>{t.question}</h2>
              <p>{t.questionSub}</p>
              <Insights />
            </section>
            <div className="main">
              <div className="stage-card">
                <div className="stage">
                  {shown === '3d' ? <Scene3D /> : <MapView />}
                  <div className="hud hud-tl"><Clock size={16} /><b>{fmtTime(time)}</b><span>/ {fmtTime(result.time.duration)}</span></div>
                  <div className="hud hud-tr view-seg">
                    <button aria-pressed={shown === '2d'} onClick={() => setView('2d')}>{t.view2d}</button>
                    <button aria-pressed={shown === '3d'} disabled={!can3d} onClick={() => setView('3d')}>{t.view3d}</button>
                  </div>
                </div>
                <Timeline />
                <div className="legend">
                  <span><i className="lg-dot" />{t.legendGroup}</span>
                  <span><i className="lg-heat" />{t.legendMeet}</span>
                  <span><i className="lg-stair" />{t.legendStair}</span>
                </div>
                <p className="note">{t.sample} {t.visualNote}</p>
              </div>
              <SidePanel />
            </div>
            {(finished || mode === 'research') && <Report />}
            {mode === 'easy' ? <WhatIf /> : <Research />}
          </>
        )}
      </main>
      <Footer />
    </>
  );
}
