import { EASY0, encountersOf, useStore, type EasyChoice } from '../store';
import { useT } from '../hooks';

export function WhatIf() {
  const t = useT();
  const { easy, runEasy, base, result, lang, loading } = useStore();
  if (!result) return null;
  const stairs = result.building.stairs;
  const Q: [keyof EasyChoice, string, [string, string][]][] = [
    ['speed', t.qSpeed, [['slow', t.slow], ['normal', t.normal], ['fast', t.fast]]],
    ['dep', t.qDep, [['plan', t.plan], ['same', t.same], ['spread', t.spread], ['split', t.split]]],
    ['stairs', t.qStairs, [['all', t.all], ...(stairs.length > 1 ? stairs.map(s => [s.key, t.only(lang === 'ja' ? s.label_ja : s.label)] as [string, string]) : [])]],
    ['meet', t.qMeet, [['overlap', t.overlap], ['proximity', t.proximity]]],
  ];
  const a = encountersOf(base).length, b = encountersOf(result).length;
  const same = JSON.stringify(easy) === JSON.stringify(EASY0);
  return (
    <section className="whatif">
      <h2 className="big">{t.whatIfTitle}</h2>
      <p className="muted">{t.whatIfSub}</p>
      <div className="qs">
        {Q.map(([k, label, opts]) => (
          <div className="q" key={k}>
            <b>{label}</b>
            <div className="opts">
              {opts.map(([v, l]) => (
                <button key={v} aria-pressed={easy[k] === v} disabled={loading}
                  onClick={() => runEasy({ ...easy, [k]: v } as EasyChoice)}>{l}</button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {easy.dep === 'split' && <p className="muted">{t.splitNote}</p>}
      <div className="cmp">
        {loading ? t.loading : same || a === b ? t.compareSame(b) : <span className={b > a ? 'up' : 'down'}>{t.compareDiff(a, b)}</span>}
      </div>
      {!same && <button className="btn" onClick={() => runEasy(EASY0)}>{t.reset}</button>}
    </section>
  );
}
