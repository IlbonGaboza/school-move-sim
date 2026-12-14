import { useMemo } from 'react';
import { encountersOf, useStore } from '../store';
import { useT } from '../hooks';
import { fmtTime } from '../lib/geometry';
import { metrics } from '../lib/metrics';
import { Clock, Meet, Spark } from './Icons';

/** 질문에 대한 답 세 장. 재생하는 동안 '지금까지' 값이 채워지고, 끝나면 '결과'가 된다. */
export function Insights() {
  const t = useT();
  const { result: r, lang, time, finished, seek, focusEncounter } = useStore();
  const done = finished || (r ? time >= r.time.duration - 1e-6 : false);
  const m = useMemo(() => metrics(r, t, lang, done ? Infinity : time), [r, t, lang, time, done]);
  if (!r) return null;
  const tag = done ? t.finalTag : t.soFarTag;
  const firstAt = (cell: string) => encountersOf(r).find(e => e.cell_id === cell);
  return (
    <div className="answers">
      <button className="ans a-meet" onClick={() => { const e = m.meetPlace && firstAt(m.meetPlace.cell); if (e) focusEncounter(e); }}>
        <span className="ans-top"><Meet /> {t.ansMeet}<em>{tag}</em></span>
        <b>{m.meetPlace ? m.meetPlace.name : t.none}</b>
        <span className="ans-num">{m.meetPlace ? t.times(m.meetPlace.n) : '–'}</span>
      </button>
      <button className="ans a-peak" onClick={() => m.peak && seek(m.peak.time)}>
        <span className="ans-top"><Spark /> {t.ansPeak}<em>{tag}</em></span>
        <b>{m.peak ? m.peak.name : t.none}</b>
        <span className="ans-num">{m.peak ? `${t.peopleAt(m.peak.people)} · ${fmtTime(m.peak.time)}` : '–'}</span>
      </button>
      <div className="ans a-late">
        <span className="ans-top"><Clock /> {t.ansLate}<em>{tag}</em></span>
        <b>{m.late ? m.late.group : t.none}</b>
        <span className="ans-num">{m.late ? t.arriveAt(fmtTime(m.late.time)) : '–'}</span>
      </div>
    </div>
  );
}
