import { useMemo } from 'react';
import { EASY0, encountersOf, useStore } from '../store';
import { useT } from '../hooks';
import { fmtTime } from '../lib/geometry';
import { metrics } from '../lib/metrics';
import { Clock, Meet, Spark } from './Icons';

/** 답 세 장. 재생 중엔 '지금까지', 끝나면 '결과'. 누르면 그 장소를 파란 불빛으로 보여준다.
 *  조건을 바꿨으면 처음 조건과 비교한 변화(▲▼)를 함께 보여준다. */
export function Insights() {
  const t = useT();
  const { result: r, base, easy, lang, time, finished, seek, focusEncounter, showSpot, spot } = useStore();
  const done = finished || (r ? time >= r.time.duration - 1e-6 : false);
  const m = useMemo(() => metrics(r, t, lang, done ? Infinity : time), [r, t, lang, time, done]);
  const fin = useMemo(() => metrics(r, t, lang), [r, t, lang]);
  const b0 = useMemo(() => metrics(base, t, lang), [base, t, lang]);
  if (!r) return null;
  const changed = JSON.stringify(easy) !== JSON.stringify(EASY0);
  const tag = done ? t.finalTag : t.soFarTag;
  const firstAt = (cell: string) => encountersOf(r).find(e => e.cell_id === cell);
  const moving = new Set(r.groups.filter(g => g.arrival > time).map(g => g.name)).size;   // 아직 이동 중인 반 수
  const lateDone = done || moving === 0;
  const delta = (a: number | undefined, b: number | undefined, fmt: (d: number) => string) => {
    if (!changed || !done || a == null || b == null || a === b) return null;
    const d = b - a;
    return <span className={`delta ${d > 0 ? 'up' : 'down'}`}>{t.vsBase} {d > 0 ? '▲' : '▼'}{fmt(Math.abs(d))}</span>;
  };
  const on = (k: string) => (spot && (spot.cell === k || spot.node === k) ? ' on' : '');
  return (
    <div className="answers">
      <button className={`ans a-meet${on(m.meetPlace?.cell || '-')}`} title={t.tapToSee}
        onClick={() => { if (!m.meetPlace) return; showSpot({ cell: m.meetPlace.cell }); const e = firstAt(m.meetPlace.cell); if (e) focusEncounter(e); }}>
        <span className="ans-top"><Meet /> {t.ansMeet}<em>{tag}</em></span>
        <b>{m.meetPlace ? m.meetPlace.name : t.none}</b>
        <span className="ans-num">{m.meetPlace ? t.times(m.meetPlace.n) : '–'} {delta(b0.meets, fin.meets, d => t.times(d))}</span>
      </button>
      <button className={`ans a-peak${on(m.peak?.cell || '-')}`} title={t.tapToSee}
        onClick={() => { if (!m.peak) return; showSpot({ cell: m.peak.cell }); seek(m.peak.time); }}>
        <span className="ans-top"><Spark /> {t.ansPeak}<em>{tag}</em></span>
        <b>{m.peak ? m.peak.name : t.none}</b>
        <span className="ans-num">{m.peak ? `${t.peopleAt(m.peak.people)} · ${fmtTime(m.peak.time)}` : '–'} {delta(b0.peak?.people, fin.peak?.people, d => `${d}${t.people}`)}</span>
      </button>
      <button className={`ans a-late${on(fin.late?.dest || '-')}`} title={t.tapToSee}
        onClick={() => { if (lateDone && fin.late) showSpot({ node: fin.late.dest }); }}>
        <span className="ans-top"><Clock /> {t.ansLate}<em>{tag}</em></span>
        <b>{lateDone ? (fin.late ? fin.late.group : t.none) : t.movingN(moving)}</b>
        <span className="ans-num">{lateDone && fin.late ? t.arriveAt(fmtTime(fin.late.time)) : '…'} {lateDone && delta(b0.late?.time, fin.late?.time, d => fmtTime(d))}</span>
      </button>
    </div>
  );
}
