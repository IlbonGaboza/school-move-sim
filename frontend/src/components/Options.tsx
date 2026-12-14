// 해결책 실험 조건. 시뮬레이션 화면과 해결책 실험 화면이 같은 것을 쓴다.
// 하나를 누르면 그 조건으로 바로 다시 계산하고 처음부터 재생한다.
import { EASY0, useStore, type EasyChoice } from '../store';
import { useT } from '../hooks';
import { Door, Meet, Shoe, Stairs } from './Icons';

export function useOptionDefs() {
  const t = useT();
  const { result, lang } = useStore();
  const stairs = result?.building.stairs || [];
  return [
    ['dep', t.qDep, <Door key="d" />, [['plan', t.plan], ['same', t.same], ['split', t.split]]],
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
    </div>
  );
}
