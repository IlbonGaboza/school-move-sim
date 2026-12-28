import { Suspense, lazy, useEffect } from 'react';
import { useStore, type Page } from './store';
import { useT } from './hooks';
import { Footer, Header } from './components/Header';
import { Insights } from './components/Insights';
import { BreakPicker, DisplayPanel, OptionPanel, useOptionDefs } from './components/Options';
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

/** 옆 페이지로 넘어가는 버튼 (이전 · 다음) */
function PageNav({ prev, next }: { prev?: Page; next?: Page }) {
  const t = useT();
  const { setPage } = useStore();
  const name: Record<string, string> = { play: t.navPlay, report: t.navReport, exp: t.navExp };
  return (
    <nav className="pagenav">
      {prev ? <button className="btn" onClick={() => setPage(prev)}>← {name[prev]}</button> : <span />}
      {next && <button className="btn pri" onClick={() => setPage(next)}>{name[next]} →</button>}
    </nav>
  );
}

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
        {mode === 'easy' && <BreakPicker bar />}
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
        <DisplayPanel />
        {mode === 'research' && <GroupList />}
        <button className={`btn next${finished ? ' pri' : ''}`} onClick={() => setPage('report')}>{t.toReport}</button>
      </aside>
    </section>
  );
}

export default function App() {
  const t = useT();
  const { init, mode, error, loading, result, view, page, prevPage } = useStore();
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

  // 옆으로 넘기는 방향: 순서상 뒤쪽 페이지로 가면 오른쪽에서, 앞쪽으로 돌아가면 왼쪽에서 들어온다
  const ORDER: Page[] = ['home', 'play', 'report', 'exp', 'research'];
  const dir = ORDER.indexOf(page) >= ORDER.indexOf(prevPage) ? 'from-right' : 'from-left';

  return (
    <div className="app">
      <Header />
      <main>
        {error && <div className="error wrap"><b>{t.errorTitle}</b> {error}</div>}
        {page === 'home' && <div key="home" className={`slide ${dir}`}><Home /><Footer /></div>}
        {page !== 'home' && !result && loading && <p className="muted pad wrap">{t.loading}</p>}
        {result && page === 'play' && <section key="play" className={`screen slide ${dir}`}><PlayPage shown={shown} can3d={can3d} /></section>}
        {result && page === 'report' && <section key="report" className={`screen alt long slide ${dir}`}><Report /><PageNav prev="play" next="exp" /></section>}
        {result && page === 'exp' && <section key="exp" className={`screen long slide ${dir}`}><WhatIf /><PageNav prev="report" /><Footer /></section>}
        {result && page === 'research' && mode === 'research' && <section key="research" className={`screen alt slide ${dir}`}><Research /></section>}
      </main>
    </div>
  );
}
