import { encountersOf, useStore } from '../store';
import { useLayout, useT } from '../hooks';
import { placeName } from '../lib/geometry';
import { placeCounts } from './SidePanel';

export function Results() {
  const t = useT();
  const L = useLayout();
  const { result: r, lang } = useStore();
  if (!r || !L) return null;
  const encs = encountersOf(r), top = placeCounts(encs, cid => placeName(r, L, cid, t, lang)).slice(0, 5);
  const maxN = Math.max(1, ...top.map(x => x[1].n));
  const bin = 30, bins = Array.from({ length: Math.ceil(r.time.duration / bin) }, (_, i) => encs.filter(e => e.time_start >= i * bin && e.time_start < (i + 1) * bin).length);
  const maxB = Math.max(1, ...bins);
  return (
    <section className="results">
      <h2 className="big">{t.doneTitle}</h2>
      <div className="stats">
        <div className="hot"><b>{encs.length}</b><span>{t.total}</span></div>
        <div><b>{r.groups.length}</b><span>{t.groupsN}</span></div>
        <div><b>{r.groups.reduce((a, g) => a + g.size, 0)}</b><span>{t.peopleN}</span></div>
      </div>
      <div className="res-grid">
        <div>
          <h3>{t.top5}</h3>
          {top.length ? top.map(([p, o]) => (
            <div className="bar-row" key={p}><span>{p}</span><div className="bar"><i style={{ width: `${(o.n / maxN) * 100}%` }} /></div><b>{t.times(o.n)}</b></div>
          )) : <p className="muted">{t.none}</p>}
        </div>
        <div>
          <h3>{t.overTime}</h3>
          <div className="hist">
            {bins.map((n, i) => (
              <div key={i} className="hcol" title={`${t.secRange(i * bin, (i + 1) * bin)}: ${n}`}>
                <i style={{ height: `${(n / maxB) * 100}%` }} /><span>{i * bin}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <p className="caution">{t.caution}</p>
    </section>
  );
}
