import { Suspense, lazy, useEffect } from 'react';
import { useStore, type Page } from './store';
import { useT } from './hooks';
import { Footer, Header } from './components/Header';
import { Insights } from './components/Insights';
import { OptionPanel, useOptionDefs } from './components/Options';
import { EASY0 } from './store';
import { Clock } from './components/Icons';
import { fmtTime } from './lib/geometry';
import { MapView } from './components/MapView';
import { Timeline } from './components/Timeline';
import { GroupList } from './components/SidePanel';
import { Report } from './components/Report';
import { Home } from './components/Home';
import { WhatIf } from './components/WhatIf';
import { Research } from './components/Research';
import { webglAvailable } from './lib/webgl';
// 3D(Three.js)는 3D 화면을 열 때만 내려받는다
const Scene3D = lazy(() => import('./components/Scene3D'));

/** 화면 1: 시뮬레이션 재생. 왼쪽 큰 무대 + 오른쪽 질문과 답 카드. */
function PlayPage({ shown, can3d }: { shown: '2d' | '3d'; can3d: boolean }) {
  const t = useT();
  const { result, time, setView, finished, setPage, mode, easy } = useStore();
  const defs = useOptionDefs();
  if (!result) return null;
  // 처음 조건과 다른 것만 짧게: 지금 화면이 어떤 조건의 결과인지 무대 위에 표시
  const cond = defs.filter(([k]) => easy[k] !== EASY0[k]).map(([k, label, , opts]) => `${label} ${opts.find(o => o[0] === easy[k])?.[1] ?? easy[k]}`);
  return (
    <section className="play page-in">
      <div className="stage-card">
        <div className="stage">
          {shown === '3d' ? <Suspense fallback={<p className="muted pad">{t.loading}</p>}><Scene3D /></Suspense> : <MapView />}
          <div className="hud hud-tl"><Clock size={16} /><b>{fmtTime(time)}</b><span>/ {fmtTime(result.time.duration)}</span></div>
          {cond.length > 0 && <div className="hud hud-cond">{t.condNow}: {cond.join(' · ')}</div>}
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
          <span className="legend-note">{t.sampleShort}</span>
        </div>
      </div>
      <aside className="play-side">
        <h2 className="question">{t.question}</h2>
        <Insights />
        {mode === 'easy' && <OptionPanel />}
        {mode === 'research' && <GroupList />}
        <button className={`btn next${finished ? ' pri' : ''}`} onClick={() => setPage('report')}>{t.toReport}</button>
      </aside>
    </section>
  );
}

export default function App() {
  const t = useT();
  const { init, mode, error, loading, result, view, page } = useStore();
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

  // 지금 보이는 구역을 머리글 탭에 표시하고, 시뮬레이션 구역이 처음 보이면 재생을 시작한다
  useEffect(() => {
    if (!result) return;
    let started = false;
    const io = new IntersectionObserver(es => {
      for (const e of es) if (e.isIntersecting) {
        const p = (e.target as HTMLElement).dataset.page as Page;
        useStore.getState().seen(p);
        if (p === 'play' && !started) { started = true; const st = useStore.getState(); if (!st.playing && st.time === 0) st.play(); }
      }
    }, { rootMargin: '-45% 0px -50% 0px' });
    document.querySelectorAll<HTMLElement>('[data-page]').forEach(el => io.observe(el));
    return () => io.disconnect();
  }, [result, mode]);

  return (
    <div className="app">
      <Header />
      <main>
        {error && <div className="error wrap"><b>{t.errorTitle}</b> {error}</div>}
        <div id="sec-home" data-page="home"><Home /></div>
        {!result && loading && <p className="muted pad wrap">{t.loading}</p>}
        {result && <>
          <section id="sec-play" data-page="play" className="screen"><PlayPage shown={shown} can3d={can3d} /></section>
          <section id="sec-report" data-page="report" className="screen alt long"><Report /></section>
          <section id="sec-exp" data-page="exp" className="screen long"><WhatIf /></section>
          {mode === 'research' && <section id="sec-research" data-page="research" className="screen alt"><Research /></section>}
        </>}
        <Footer />
      </main>
    </div>
  );
}
