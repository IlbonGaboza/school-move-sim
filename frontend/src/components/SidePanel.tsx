import { encountersOf, useStore } from '../store';
import { useLayout, useT } from '../hooks';
import { groupColors, nodeLabel } from '../lib/geometry';

export function placeCounts(encs: ReturnType<typeof encountersOf>, name: (cid: string) => string, until = Infinity) {
  const m = new Map<string, { n: number; people: number }>();
  for (const e of encs) if (e.time_start <= until) {
    const p = name(e.cell_id), o = m.get(p) || { n: 0, people: 0 };
    o.n++; o.people = Math.max(o.people, e.people); m.set(p, o);
  }
  return [...m].sort((a, b) => b[1].n - a[1].n || b[1].people - a[1].people);
}

/** 연구자 보기에서만: 반 목록(누르면 경로 강조). */
export function GroupList() {
  const t = useT();
  const L = useLayout();
  const { result: r, time, lang, selectedGroup, selectGroup, colorBy } = useStore();
  if (!r || !L) return null;
  const colors = groupColors(r.groups.map(g => g.name), colorBy);
  const seen = new Set<string>();
  return (
    <div className="glist-box">
      <h3>{t.groups}</h3>
      <ul className="glist">
        {r.groups.map((g, i) => {
          if (seen.has(g.name)) return null;
          seen.add(g.name);
          const mine = r.groups.filter(x => x.name === g.name);
          const dep = Math.min(...mine.map(x => x.dep)), arr = Math.max(...mine.map(x => x.arrival));
          const st = time < dep ? 'waiting' : time >= arr ? 'arrived' : 'moving';
          const o = L.node.get(g.origin)!, d = L.node.get(g.dest)!, more = new Set(mine.map(x => x.dest)).size - 1;
          return (
            <li key={g.name}><button aria-pressed={selectedGroup === g.name} onClick={() => selectGroup(g.name)}>
              <i style={{ background: colors[i] }} /><b>{g.name}</b>
              <span>{nodeLabel(o, lang)} → {nodeLabel(d, lang)}{more > 0 ? ` +${more}` : ''} <em>{mine.reduce((a, x) => a + x.size, 0)}{t.people}</em></span>
              <span className={`st ${st}`}>{t[st]}</span>
            </button></li>
          );
        })}
      </ul>
    </div>
  );
}
