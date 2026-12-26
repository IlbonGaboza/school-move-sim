import { useMemo, useState } from 'react';
import { EASY0, fillChoice, useStore, type EasyChoice } from '../store';
import { useT } from '../hooks';
import { fmtTime } from '../lib/geometry';
import { metrics } from '../lib/metrics';
import { BreakPicker, OptionPanel, choiceLabel, useOptionDefs } from './Options';
import { PlanEditor } from './PlanEditor';

interface SavedExp { choice: EasyChoice; brk?: string | null; plan?: Record<string, string | number>[] | null; meets: number; peak: number; peakPlace: string; late: number; at: number }
const KEY = 'sms-experiments-v2';
function loadSaved(): SavedExp[] { try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; } }
function storeSaved(v: SavedExp[]) { try { localStorage.setItem(KEY, JSON.stringify(v.slice(-30))); } catch { /* 저장 불가 */ } }

/** 해결책 실험: 조건을 바꾸고 세 지표를 처음 상태와 나란히 비교한다. */
export function WhatIf() {
  const t = useT();
  const { easy, runEasy, base, result, lang, loading, plan, runPlan, setPage, breakId, setBreak, sample } = useStore();
  const mb = useMemo(() => metrics(base, t, lang), [base, t, lang]);
  const mr = useMemo(() => metrics(result, t, lang), [result, t, lang]);
  const [saved, setSaved] = useState<SavedExp[]>(loadSaved);
  const saveExp = (e: Omit<SavedExp, 'at'>) => { const next = [...saved, { ...e, at: Date.now() }]; setSaved(next); storeSaved(next); };
  const delExp = (at: number) => { const next = saved.filter(x => x.at !== at); setSaved(next); storeSaved(next); };
  const defs = useOptionDefs();
  if (!result) return null;
  const label = (c: EasyChoice) => choiceLabel(defs, c);
  void runEasy; void EASY0;
  const rows: [string, number | null, number | null, string, string][] = [
    [t.mMeet, mb.meets, mr.meets, t.times(mb.meets), t.times(mr.meets)],
    [t.mPeak, mb.peak?.people ?? null, mr.peak?.people ?? null,
      mb.peak ? `${mb.peak.people}${t.people} · ${mb.peak.name}` : '–', mr.peak ? `${mr.peak.people}${t.people} · ${mr.peak.name}` : '–'],
    [t.mLate, mb.late?.time ?? null, mr.late?.time ?? null, mb.late ? fmtTime(mb.late.time) : '–', mr.late ? fmtTime(mr.late.time) : '–'],
  ];
  return (
    <section className="exp page-in">
      <div className="sec-head"><h2 className="big">{t.expTitle}</h2></div>
      <div className="exp-grid">
      <div className="exp-build">
        <PlanEditor />
        <BreakPicker />
        <OptionPanel />
      </div>
      <div className="exp-side">
      <div className="exp-main card">
      <h3>{t.resultTitle}{plan && <span className="pill">{t.planOn}</span>}</h3>
      <div className="cmp-wrap">
        <table className="cmp-table">
          <thead><tr><th>{t.metric}</th><th>{t.before}</th><th>{t.after}</th><th>{t.change}</th></tr></thead>
          <tbody>
            {rows.map(([label, a, b, sa, sb]) => {
              const d = a == null || b == null ? 0 : b - a;
              return (
                <tr key={label}>
                  <td>{label}</td><td>{sa}</td><td><b>{loading ? t.loading : sb}</b></td>
                  <td className={d > 0 ? 'up' : d < 0 ? 'down' : ''}>{d > 0 ? `▲ ${t.worse}` : d < 0 ? `▼ ${t.better}` : t.sameV}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        <div className="saved-row">
          <button className="btn" onClick={() => setPage('play')}>{t.seeSim}</button>
          <button className="btn pri" disabled={loading} onClick={() => saveExp({ choice: easy, brk: breakId, plan, meets: mr.meets, peak: mr.peak?.people ?? 0, peakPlace: mr.peak?.name ?? '', late: mr.late?.time ?? 0 })}>{t.saveExp}</button>
        </div>
      </div>
      </div>
      <div className="saved card">
        <h3>{t.savedTitle}</h3>
        {saved.length ? (
          <div className="tw"><table>
            <thead><tr><th>#</th><th>{t.expName}</th><th>{t.mMeet}</th><th>{t.mPeak}</th><th>{t.mLate}</th><th>{t.savedAt}</th><th></th></tr></thead>
            <tbody>{saved.map((e, i) => (
              <tr key={e.at}>
                <td>{i + 1}</td><td className="name">{e.brk ? `${(lang === 'ja' ? sample?.breaks?.find(b => b.id === e.brk)?.label_ja : sample?.breaks?.find(b => b.id === e.brk)?.label) ?? ''} · ` : ''}{label(fillChoice(e.choice))}{e.plan ? ` · ${t.planOn}` : ''}</td><td className="n">{e.meets}</td>
                <td>{e.peak}{t.people} · {e.peakPlace}</td><td className="n">{fmtTime(e.late)}</td>
                <td>{new Date(e.at).toLocaleString(lang === 'ja' ? 'ja-JP' : 'ko-KR', { hour: '2-digit', minute: '2-digit', month: 'numeric', day: 'numeric' })}</td>
                <td><button className="btn sm" onClick={() => (e.brk && e.brk !== breakId ? setBreak(e.brk, e.plan ?? null, fillChoice(e.choice)) : runPlan(e.plan ?? null, fillChoice(e.choice)))}>{t.rerun}</button> <button className="btn sm" onClick={() => delExp(e.at)}>{t.del}</button></td>
              </tr>))}</tbody>
          </table></div>
        ) : <p className="muted">{t.noSaved}</p>}
      </div>
      </div>
      </div>
    </section>
  );
}
