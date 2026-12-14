import { encountersOf, useStore } from '../store';
import { useLayout, useT } from '../hooks';
import { fmtTime, groupColors, nodeLabel, placeName } from '../lib/geometry';

export function placeCounts(encs: ReturnType<typeof encountersOf>, name: (cid: string) => string, until = Infinity) {
  const m = new Map<string, { n: number; people: number }>();
  for (const e of encs) if (e.time_start <= until) {
    const p = name(e.cell_id), o = m.get(p) || { n: 0, people: 0 };
    o.n++; o.people = Math.max(o.people, e.people); m.set(p, o);
  }
  return [...m].sort((a, b) => b[1].n - a[1].n || b[1].people - a[1].people);
}

export function SidePanel() {
  const t = useT();
  const L = useLayout();
  const { result: r, time, lang, selectedGroup, selectGroup, focusEncounter } = useStore();
  if (!r || !L) return null;
  const encs = encountersOf(r), name = (cid: string) => placeName(r, L, cid, t, lang);
  const past = encs.filter(e => e.time_start <= time);
  const top = placeCounts(encs, name, time)[0];
  const colors = groupColors(r.groups.map(g => g.id));
  return (
    <aside className="side">
      <div className="key">
        <span>{t.soFar}</span>
        <b>{t.times(past.length)}</b>
        <em>{t.topPlace}: {top ? `${top[0]} (${t.times(top[1].n)})` : t.none}</em>
      </div>
      <div>
        <h2>{t.recent}</h2>
        <ul className="recent">
          {past.slice(-4).reverse().map(e => (
            <li key={e.encounter_id}><button onClick={() => focusEncounter(e)}>
              <b>{fmtTime(e.time_start)}</b> {name(e.cell_id)} — {e.group_a}·{e.group_b} ({e.people}{t.people})
            </button></li>
          ))}
          {!past.length && <li className="muted">{t.none}</li>}
        </ul>
      </div>
      <div>
        <h2>{t.groups}</h2>
        <p className="note">{t.pickHint}</p>
        <ul className="glist">
          {r.groups.map((g, i) => {
            const st = time < g.dep ? 'waiting' : time >= g.arrival ? 'arrived' : 'moving';
            const o = L.node.get(g.origin)!, d = L.node.get(g.dest)!;
            return (
              <li key={g.id}><button aria-pressed={selectedGroup === g.id} onClick={() => selectGroup(g.id)}>
                <i style={{ background: colors[i] }} /><b>{g.id}</b>
                <span>{nodeLabel(o, lang)} → {nodeLabel(d, lang)} <em>{g.size}{t.people}</em></span>
                <span className={`st ${st}`}>{t[st]}</span>
              </button></li>
            );
          })}
        </ul>
      </div>
    </aside>
  );
}
