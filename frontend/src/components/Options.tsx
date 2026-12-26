// 해결책 실험 조건. 시뮬레이션 화면과 해결책 실험 화면이 같은 것을 쓴다.
// 하나를 누르면 그 조건으로 바로 다시 계산하고 처음부터 재생한다.
import { EASY0, useStore, type EasyChoice } from '../store';
import { useT } from '../hooks';
import { Bell, Door, Meet, Shoe, Stairs } from './Icons';

export function useOptionDefs() {
  const t = useT();
  const { result, lang } = useStore();
  const stairs = result?.building.stairs || [];
  return [
    ['dep', t.qDep, <Door key="d" />, [['plan', t.plan], ['same', t.same], ['rush', t.rush], ['last', t.last]]],
    ['brk', t.qBrk, <Bell key="b" />, [['5', t.min(5)], ['10', t.min(10)], ['15', t.min(15)]]],
    ['size', t.qSize, <Meet key="z" />, [['less', t.sizeLess], ['normal', t.sizeSame], ['more', t.sizeMore]]],
    ['stairs', t.qStairs, <Stairs key="s" />, [['none', t.closeNone], ...stairs.map(s => [s.key, lang === 'ja' ? s.label_ja : s.label] as [string, string])]],
    ['speed', t.qSpeed, <Shoe key="w" />, [['slow', t.slow], ['normal', t.normal], ['fast', t.fast]]],
    ['meet', t.qMeet, <Meet key="m" />, [['overlap', t.overlap], ['proximity', t.proximity]]],
  ] as [keyof EasyChoice, string, JSX.Element, [string, string][]][];
}

export function choiceLabel(defs: ReturnType<typeof useOptionDefs>, c: EasyChoice) {
  return defs.map(([k, , , opts]) => opts.find(o => o[0] === c[k])?.[1] ?? c[k]).join(' · ');
}

/** 작은 조건판: 줄마다 [아이콘 이름 | 칩들] */
export function OptionPanel() {
  const t = useT();
  const defs = useOptionDefs();
  const { easy, runEasy, loading } = useStore();
  const changed = JSON.stringify(easy) !== JSON.stringify(EASY0);
  return (
    <div className="opt-panel">
      <div className="opt-head">
        <b>{t.optTitle}</b>
        {loading ? <span className="opt-busy">{t.recalc}</span>
          : changed && <button className="opt-reset" onClick={() => runEasy(EASY0)}>{t.reset}</button>}
      </div>
      {defs.map(([k, label, icon, opts]) => (
        <div className="opt-row" key={k}>
          <span className="opt-label">{icon}{label}</span>
          <div className="opt-chips">
            {opts.map(([v, l]) => (
              <button key={v} aria-pressed={easy[k] === v} disabled={loading}
                onClick={() => easy[k] !== v && runEasy({ ...easy, [k]: v } as EasyChoice)}>{l}</button>
            ))}
          </div>
        </div>
      ))}
      {easy.dep === 'split' && <small className="opt-note">{t.splitNote}</small>}
      {easy.brk !== '10' && <small className="opt-note">{t.brkNote}</small>}
    </div>
  );
}

/** 쉬는 시간 고르기: 요일 + 몇 교시 뒤. 시간표가 있는 학교에서만 보인다. */
export function BreakPicker({ bar = false }: { bar?: boolean }) {
  const t = useT();
  const { sample, breakId, setBreak, loading, lang } = useStore();
  const breaks = sample?.breaks;
  if (!breaks?.length) return null;
  const cur = breaks.find(b => b.id === breakId) ?? breaks[0];
  const days = [...new Set(breaks.map(b => b.day))];
  const ofDay = breaks.filter(b => b.day === cur.day);
  const pick = (id: string) => { if (id !== breakId && !loading) setBreak(id); };
  return (
    <div className={bar ? 'brk brk-bar' : 'brk'}>
      <div className="brk-head">
        <b>{bar ? t.brkNow(lang === 'ja' ? cur.label_ja : cur.label) : t.brkTitle}</b>
        <span>{t.brkMoving(cur.moving)}</span>
      </div>
      <div className="brk-days" role="group" aria-label={t.brkTitle}>
        {days.map(d => {
          const first = breaks.filter(b => b.day === d).find(b => b.after === cur.after) ?? breaks.find(b => b.day === d)!;
          return <button key={d} aria-pressed={d === cur.day} disabled={loading} onClick={() => pick(first.id)}>{t.dayName[d as keyof typeof t.dayName]}</button>;
        })}
      </div>
      <div className="brk-periods">
        {ofDay.map(b => (
          <button key={b.id} aria-pressed={b.id === cur.id} disabled={loading} onClick={() => pick(b.id)}>
            {t.brkAfter(b.after)}<em>{b.moving}{t.people}</em>
          </button>
        ))}
      </div>
      {sample?.break_default === cur.id && <small className="brk-note">{t.brkBusiest}</small>}
      <span className="sr-only">{lang === 'ja' ? cur.label_ja : cur.label}</span>
    </div>
  );
}

/** 보기 설정: 다시 계산하지 않고 화면만 바꾼다 */
export function DisplayPanel() {
  const t = useT();
  const { colorBy, roomNames, setDisplay } = useStore();
  const row = (label: string, cur: string, opts: [string, string][], set: (v: string) => void) => (
    <div className="opt-row">
      <span className="opt-label">{label}</span>
      <div className="opt-chips">{opts.map(([v, l]) => <button key={v} aria-pressed={cur === v} onClick={() => set(v)}>{l}</button>)}</div>
    </div>
  );
  return (
    <div className="opt-panel disp-panel">
      <div className="opt-head"><b>{t.dispTitle}</b></div>
      {row(t.dColor, colorBy, [['class', t.dByClass], ['grade', t.dByGrade]], v => setDisplay({ colorBy: v as 'class' | 'grade' }))}
      {row(t.dRooms, roomNames, [['all', t.dRoomsAll], ['used', t.dRoomsUsed], ['off', t.dRoomsOff]], v => setDisplay({ roomNames: v as 'all' | 'used' | 'off' }))}
    </div>
  );
}
