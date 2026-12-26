// 시나리오 만들기: 반마다 도착지·출발 시각·인원을 바꾼다. 빠른 시나리오 버튼으로 한 번에 바꿀 수도 있다.
import { useEffect, useMemo, useState } from 'react';
import { useStore } from '../store';
import { useT } from '../hooks';

type Row = Record<string, string | number>;
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function PlanEditor() {
  const t = useT();
  const { sample, plan, runPlan, loading, lang, easy, breakId, origGroups } = useStore();
  const orig = useMemo(() => origGroups() as unknown as Row[], [sample, breakId]); // eslint-disable-line react-hooks/exhaustive-deps
  const [rows, setRows] = useState<Row[]>(() => (plan || orig).map(r => ({ ...r })));
  const [allTo, setAllTo] = useState('');
  useEffect(() => { if (!plan) setRows(orig.map(r => ({ ...r }))); }, [plan, orig]); // eslint-disable-line react-hooks/exhaustive-deps

  const rooms = useMemo(() => (sample?.nodes || []).filter(n => n.node_type !== 'corridor' && n.node_type !== 'stairs')
    .map(n => ({ id: String(n.node_id), label: String((lang === 'ja' && n.label_ja) || n.label || n.node_id) })), [sample, lang]);
  const name = (id: unknown) => rooms.find(r => r.id === String(id))?.label ?? String(id);
  if (!sample) return null;
  const keys = ['destination_node', 'departure_time', 'group_size'] as const;
  const changed = rows.reduce((a, r, i) => a + keys.filter(k => String(r[k]) !== String(orig[i]?.[k])).length, 0);
  const set = (i: number, k: string, v: string | number) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  const preset = (f: (r: Row) => Row) => setRows(rs => rs.map(r => f({ ...r })));

  return (
    <div className="plan">
      <div className="plan-head">
        <div><h3>{t.planTitle}</h3><p className="muted">{t.planSub}</p></div>
        {changed > 0 && <span className="pill">{t.planChanged(changed)}</span>}
      </div>
      <div className="presets" role="group" aria-label={t.presets}>
        <span className="presets-l">{t.presets}</span>
        <span className="preset-all">
          <select value={allTo} onChange={e => setAllTo(e.target.value)} aria-label={t.colTo}>
            <option value="">{t.colTo}…</option>
            {rooms.map(r => <option key={r.id} value={r.id}>{r.label}</option>)}
          </select>
          <button className="btn sm" disabled={!allTo} onClick={() => preset(r => ({ ...r, destination_node: r.origin_node === allTo ? r.destination_node : allTo }))}>{t.pAll}</button>
        </span>
        <button className="btn sm" onClick={() => preset(r => ({ ...r, departure_time: 0 }))}>{t.pEarly}</button>
        <button className="btn sm" onClick={() => preset(r => ({ ...r, group_size: Math.round(num(r.group_size) * 1.2) }))}>{t.pBig}</button>
      </div>
      <div className="plan-table-wrap">
        <table className="plan-table">
          <thead><tr><th>{t.colClass}</th><th>{t.colFrom}</th><th>{t.colTo}</th><th>{t.colDep}</th><th>{t.colSize}</th></tr></thead>
          <tbody>
            {rows.map((r, i) => {
              const o = orig[i] || {}, ch = (k: string) => (String(r[k]) !== String(o[k]) ? 'ch' : '');
              return (
                <tr key={String(r.group_id)}>
                  <td><b>{String(r.group_id)}</b></td>
                  <td className="muted">{name(r.origin_node)}</td>
                  <td className={ch('destination_node')}>
                    <select value={String(r.destination_node)} onChange={e => set(i, 'destination_node', e.target.value)} aria-label={`${r.group_id} ${t.colTo}`}>
                      {rooms.filter(x => x.id !== String(r.origin_node)).map(x => <option key={x.id} value={x.id}>{x.label}</option>)}
                    </select>
                  </td>
                  <td className={ch('departure_time')}><input type="number" min={0} max={590} step={5} value={num(r.departure_time)} onChange={e => set(i, 'departure_time', Math.max(0, Number(e.target.value)))} aria-label={`${r.group_id} ${t.colDep}`} /></td>
                  <td className={ch('group_size')}><input type="number" min={1} max={60} value={num(r.group_size)} onChange={e => set(i, 'group_size', Math.max(1, Number(e.target.value)))} aria-label={`${r.group_id} ${t.colSize}`} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="plan-btns">
        <button className="btn pri" disabled={loading} onClick={() => runPlan(changed ? rows : null, easy)}>{loading ? t.recalc : t.runPlan}</button>
        <button className="btn" disabled={loading || (!changed && !plan)} onClick={() => { setRows(orig.map(r => ({ ...r }))); runPlan(null, easy); }}>{t.resetPlan}</button>
      </div>
    </div>
  );
}
