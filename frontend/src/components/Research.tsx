import { useEffect, useState } from 'react';
import { api } from '../api';
import { encountersOf, useStore } from '../store';
import { useLayout, useT } from '../hooks';
import { parseCSV, toCSV } from '../lib/csv';
import { fmtTime, placeName } from '../lib/geometry';
import type { InputData, Issue } from '../types';

const CFG_KEYS = ['simulation_step_seconds', 'cell_size', 'merge_time_tolerance_seconds', 'default_speed',
  'simulation_duration', 'path_tie_rule', 'random_seed', 'merge_mode'];
const FILES = ['nodes', 'edges', 'groups', 'floors'] as const;

function IssueList({ issues }: { issues: Issue[] }) {
  const t = useT();
  if (!issues.length) return null;
  return (
    <div className="tw"><table><thead><tr><th></th><th>code</th><th>ref</th><th></th></tr></thead><tbody>
      {issues.map((i, k) => <tr key={k} className={`lv-${i.level}`}><td>{t.issueLevels[i.level]}</td><td>{i.code}</td><td>{i.ref}</td><td>{i.message}</td></tr>)}
    </tbody></table></div>
  );
}

function Settings() {
  const t = useT();
  const { result, runResearch, loading } = useStore();
  const [cfg, setCfg] = useState<Record<string, any>>({});
  useEffect(() => { if (result) setCfg({ ...result.run.config }); }, [result]);
  const field = (k: string) => {
    const [label, hint] = t.cfg[k];
    const input = k === 'path_tie_rule'
      ? <select value={cfg[k] ?? 'fixed'} onChange={e => setCfg({ ...cfg, [k]: e.target.value })}><option value="fixed">{t.tieFixed}</option><option value="random">{t.tieRandom}</option></select>
      : k === 'merge_mode'
        ? <select value={cfg[k] ?? 'proximity'} onChange={e => setCfg({ ...cfg, [k]: e.target.value })}><option value="overlap">{t.modeOverlap}</option><option value="proximity">{t.modeProximity}</option></select>
        : <input type="number" step="any" inputMode="decimal" value={cfg[k] ?? ''} onChange={e => setCfg({ ...cfg, [k]: e.target.value === '' ? '' : Number(e.target.value) })} />;
    return <label key={k}>{label}<small>{k}{hint ? ` · ${hint}` : ''}</small>{input}</label>;
  };
  return (
    <div>
      <div className="form">{CFG_KEYS.map(field)}</div>
      <div className="row">
        <button className="btn pri" disabled={loading} onClick={() => runResearch({ config: Object.fromEntries(CFG_KEYS.map(k => [k, cfg[k]])) })}>{t.runBtn}</button>
        <span className="muted">{t.assumed}</span>
      </div>
    </div>
  );
}

function DataTab() {
  const t = useT();
  const { sample, data, runResearch, loading, issues: runIssues } = useStore();
  const src = data || sample;
  const [text, setText] = useState<Record<string, string>>({});
  const [issues, setIssues] = useState<Issue[] | null>(null);
  useEffect(() => { if (src) setText(Object.fromEntries(FILES.map(f => [f, toCSV((src as any)[f] || [])]))); }, [src]);
  const parsed = (): InputData => ({
    nodes: parseCSV(text.nodes), edges: parseCSV(text.edges), groups: parseCSV(text.groups),
    ...(text.floors?.trim() ? { floors: parseCSV(text.floors) } : {}),
  });
  return (
    <div>
      <p className="muted">{t.dataHint}</p>
      <div className="dgrid">
        {FILES.map(f => (
          <div key={f}>
            <h3>{f}.csv{f === 'floors' ? ' (optional)' : ''}</h3>
            <textarea spellCheck={false} value={text[f] || ''} onChange={e => { setText({ ...text, [f]: e.target.value }); setIssues(null); }} />
            <input type="file" accept=".csv,text/csv" onChange={async e => { const file = e.target.files?.[0]; if (file) { setText({ ...text, [f]: await file.text() }); setIssues(null); } }} />
          </div>
        ))}
      </div>
      <div className="row">
        <button className="btn" onClick={async () => setIssues((await api.validate(parsed())).issues)}>{t.validate}</button>
        <button className="btn pri" disabled={loading || !issues || issues.some(i => i.level === 'error')} onClick={() => runResearch({ data: parsed() })}>{t.applyRun}</button>
        <button className="btn" onClick={() => { setIssues(null); runResearch({ data: null }); }}>{t.useSample}</button>
        {issues && !issues.some(i => i.level === 'error') && <span className="ok">{t.issuesOk}</span>}
      </div>
      <IssueList issues={issues || runIssues} />
    </div>
  );
}

function ResultsTab() {
  const t = useT();
  const L = useLayout();
  const { result: r, data, lang, focusEncounter } = useStore();
  const [busy, setBusy] = useState(false);
  if (!r || !L) return null;
  const encs = encountersOf(r);
  const download = async () => {
    setBusy(true);
    try {
      const blob = await api.exportZip({ data, config: r.run.config, scenario: r.run.scenario_params, scenario_name: r.run.scenario });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'school-move-sim-results.zip'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } finally { setBusy(false); }
  };
  return (
    <div>
      <div className="row"><button className="btn pri" disabled={busy} onClick={download}>{t.exportZip}</button>
        <span className="muted">model {r.run.model_version} · {r.run.config.merge_mode}</span></div>
      {r.run.warnings.length > 0 && <><h3>{t.warnings}</h3><ul>{r.run.warnings.map(w => <li key={w}>{w}</li>)}</ul></>}
      <h3>{t.encList} ({encs.length})</h3>
      <div className="tw"><table><thead><tr><th>{t.th.time}</th><th>{t.th.place}</th><th>{t.th.groups}</th><th>{t.th.people}</th><th>{t.th.cell}</th></tr></thead><tbody>
        {encs.map(e => <tr key={e.encounter_id} onClick={() => focusEncounter(e)} className="click">
          <td>{fmtTime(e.time_start)}–{fmtTime(e.time_end)}</td><td>{placeName(r, L, e.cell_id, t, lang)}</td>
          <td>{e.group_a}, {e.group_b}</td><td className="n">{e.people}</td><td className="muted">{e.cells.join(' ')}</td></tr>)}
      </tbody></table></div>
      <h3>{t.groupTable}</h3>
      <div className="tw"><table><thead><tr><th>ID</th><th>{t.th.from}</th><th>{t.th.to}</th><th>{t.th.people}</th><th>{t.th.len}</th><th>{t.th.arrive}</th><th>{t.th.ties}</th></tr></thead><tbody>
        {r.groups.map(g => <tr key={g.id}><td>{g.id}</td><td>{g.origin}</td><td>{g.dest}</td><td className="n">{g.size}</td>
          <td className="n">{g.length}m</td><td className="n">{g.arrival}s</td><td className="n">{g.tie_count}</td></tr>)}
      </tbody></table></div>
    </div>
  );
}

export function Research() {
  const t = useT();
  const [tab, setTab] = useState<'set' | 'data' | 'res'>('set');
  return (
    <section className="research page-in">
      <div className="tabs" role="tablist">
        {([['set', t.tSettings], ['data', t.tData], ['res', t.tResults]] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>
      <div className="pane">{tab === 'set' ? <Settings /> : tab === 'data' ? <DataTab /> : <ResultsTab />}</div>
    </section>
  );
}
