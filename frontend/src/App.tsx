import { useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import { useStore } from './store';
import { useT } from './hooks';
import { Footer, Header } from './components/Header';
import { Insights } from './components/Insights';
import { Clock } from './components/Icons';
import { fmtTime } from './lib/geometry';
import { MapView } from './components/MapView';
import { Timeline } from './components/Timeline';
import { GroupList } from './components/SidePanel';
import { Report } from './components/Report';
import { WhatIf } from './components/WhatIf';
import { Research } from './components/Research';
import { BuildingView } from './three/BuildingView';
import { isKagaku, kagakuData, shopId } from './lib/kagaku';

/** 화면 1: 시뮬레이션 재생. 왼쪽 큰 무대 + 오른쪽 질문과 답 카드. */
function PlayPage({ draw }: { draw: MutableRefObject<((seconds: number) => void) | null> }) {
  const t = useT();
  const { result, time, setView, finished, setPage, mode, view, runResearch, data, loading } = useStore();
  const [fallback, setFallback] = useState<'fallback' | null>(null);
  const shown = fallback ? '2d' : view === '3d' || view === '2d' ? view : window.innerWidth >= 700 ? '3d' : '2d';
  const tokyo = useMemo(() => result && isKagaku(result), [result]);
  const lunch = tokyo && result?.groups.some(g => g.dest === shopId);
  async function changeCampus(target: 'demo' | 'school' | 'lunch') {
    await runResearch({ data: target === 'demo' ? null : kagakuData(target === 'lunch') });
    if (useStore.getState().error) return;
    if (!fallback && target !== 'demo' && window.innerWidth >= 700) setView('3d');
    if (mode === 'easy') useStore.getState().play();
  }

  if (!result) return null;
  return (
    <section className="play page-in">
      <div className="stage-card">
        <div className="stage">
          {shown === '3d' ? <BuildingView draw={draw} setView={setFallback} /> : <MapView />}
          <div className="hud hud-tl"><Clock size={16} /><b>{fmtTime(time)}</b><span>/ {fmtTime(result.time.duration)}</span></div>
          <div className="hud hud-tr view-seg">
            <button aria-pressed={shown === '2d'} onClick={() => setView('2d')}>{t.view2d}</button>
            <button aria-pressed={shown === '3d'} disabled={!!fallback} onClick={() => setView('3d')}>{t.view3d}</button>
          </div>
        </div>
        <Timeline />
        <div className="legend">
          <span><i className="lg-dot" />{t.legendGroup}</span>
          <span><i className="lg-heat" />{shown === '3d' ? t.heat3d : t.legendMeet}</span>
          <span><i className="lg-stair" />{t.legendStair}</span>
          <span className="legend-note">{fallback ? t.fallback : shown === '3d' ? t.note3d : t.visualNote}</span>
        </div>
      </div>
      <aside className="play-side">
        <div className="question">
          <h2>{t.question}</h2>
          <p>{t.questionSub}</p>
        </div>
        {(tokyo || !data) && <div className="campus-choice">
          <div><b>{tokyo ? t.tokyo : t.demo}</b>
            {!data && <small>{t.sample}</small>}
            {tokyo && <small>{t.estimate} <a href="https://www.metro.ed.jp/kagakugijyutu-h/school_life/facility.html" target="_blank" rel="noreferrer">{t.source}</a></small>}
          </div>
          <div className="campus-actions">
            <button className="btn" disabled={loading} onClick={() => changeCampus(tokyo ? 'demo' : 'school')}>{tokyo ? t.useSample : t.tokyo}</button>
            <button className="btn pri" disabled={loading} onClick={() => changeCampus(lunch ? 'school' : 'lunch')}>{lunch ? t.lesson : t.lunch}</button>
          </div>
        </div>}
        <Insights />
        {lunch && <p className="note">{t.shopNote} <a href="https://www.metro.ed.jp/kagakugijyutu-h/assets/2025文化祭パンフweb.pdf#page=6" target="_blank" rel="noreferrer">{t.shopPlan}</a></p>}
        {mode === 'research' && <GroupList />}
        <button className={`btn next${finished ? ' pri' : ''}`} onClick={() => setPage('report')}>{t.toReport} →</button>
      </aside>
    </section>
  );
}

export default function App() {
  const t = useT();
  const { init, mode, error, loading, result, page } = useStore();
  const draw = useRef<((seconds: number) => void) | null>(null);

  useEffect(() => { document.documentElement.lang = useStore.getState().lang; init(); }, [init]);

  // 재생 시계: 하나의 requestAnimationFrame 이 공통 시간을 움직인다
  useEffect(() => {
    let raf = 0, last = performance.now();
    const loop = (now: number) => {
      const ms = Math.min(100, now - last);
      last = now;
      raf = requestAnimationFrame(loop);
      useStore.getState().tick(ms, now);
      draw.current?.(ms / 1000);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  // 화면을 바꾸면 맨 위부터 보이게
  useEffect(() => { window.scrollTo({ top: 0 }); }, [page]);

  return (
    <div className="app">
      <Header />
      <main className="page">
        {error && <div className="error"><b>{t.errorTitle}</b> {error}</div>}
        {!result && loading && <p className="muted pad">{t.loading}</p>}
        {result && page === 'play' && <PlayPage draw={draw} />}
        {result && page === 'report' && <Report />}
        {result && page === 'exp' && mode === 'easy' && <><WhatIf /><Footer /></>}
        {result && page === 'research' && mode === 'research' && <Research />}
      </main>
    </div>
  );
}
