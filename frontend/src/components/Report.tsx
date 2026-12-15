// 분석 리포트: 층별 평면도 히트맵 + 핵심 숫자 + 그래프. 3D 재생이 끝난 뒤 보는 '결과 화면'.
import { useMemo, useState } from 'react';
import { encountersOf, useStore } from '../store';
import { useT } from '../hooks';
import { makeLayout, nodeLabel, placeName } from '../lib/geometry';
import type { SimResult } from '../types';

type Metric = 'pass' | 'meet' | 'peak';
const STOPS = ['#2f6bff', '#22c3e6', '#4cd964', '#ffd23f', '#ff3b30'];
function heatColor(v: number) {
  const x = Math.max(0, Math.min(1, v)) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(x)), f = x - i;
  const a = STOPS[i], b = STOPS[i + 1], h = (s: string, k: number) => parseInt(s.slice(1 + k * 2, 3 + k * 2), 16);
  return `rgb(${[0, 1, 2].map(k => Math.round(h(a, k) + (h(b, k) - h(a, k)) * f)).join(',')})`;
}

function cellValues(r: SimResult, m: Metric): Map<string, number> {
  const out = new Map<string, number>();
  if (m === 'pass') for (const c of r.cell_summary) out.set(c.cell_id, Number(c.people_passed));
  if (m === 'peak') for (const [cid, [n]] of Object.entries(r.cell_peaks || {})) out.set(cid, n);
  if (m === 'meet') for (const e of r.events[r.run.config.merge_mode as 'overlap' | 'proximity'] || []) out.set(e.cell_id, (out.get(e.cell_id) || 0) + 1);
  return out;
}

export function Report() {
  const t = useT();
  const { result: r, lang, seek, setPage } = useStore();
  // 리포트 지도는 세로로 긴 칸에 들어가니 층을 위아래로 쌓는다
  const L = useMemo(() => (r ? makeLayout(r, 'stack') : null), [r]);
  // 첫 번째 답 카드(가장 많이 엇갈리는 곳)와 같은 지표로 시작
  const [metric, setMetric] = useState<Metric>('meet');
  const [floor, setFloor] = useState<number | 'all'>('all');

  const data = useMemo(() => {
    if (!r || !L) return null;
    const name = (cid: string) => placeName(r, L, cid, t, lang);
    const size = new Map(r.groups.map(g => [g.id, g.size]));
    const movers = r.groups.reduce((a, g) => a + g.size, 0);
    const encs = encountersOf(r);
    const peak = Math.max(0, ...Object.values(r.cell_peaks || {}).map(v => v[0]));
    // 시간대별 이동 중인 학생
    const nb = Math.min(36, r.frames.length), per = r.frames.length / nb;
    const bins = Array.from({ length: nb }, (_, i) => {
      const s0 = Math.floor(i * per), s1 = Math.max(s0 + 1, Math.floor((i + 1) * per));
      let mx = 0;
      for (let s = s0; s < s1 && s < r.frames.length; s++) mx = Math.max(mx, r.frames[s].reduce((a, [gi]) => a + r.groups[gi].size, 0));
      const t0 = s0 * r.time.dt, t1 = s1 * r.time.dt;
      return { n: mx, hot: encs.some(e => e.time_start >= t0 && e.time_start < t1), t0 };
    });
    // 장소별 지나간 인원 (같은 이름의 칸들 중 최댓값)
    const places = new Map<string, number>();
    for (const c of r.cell_summary) { const p = name(c.cell_id); places.set(p, Math.max(places.get(p) || 0, Number(c.people_passed))); }
    const topPlaces = [...places].sort((a, b) => b[1] - a[1]).slice(0, 6);
    // 계단별 이용 인원
    const stairs = r.building.stairs.map(s => {
      const ids = new Set(s.node_ids);
      return { label: lang === 'ja' ? s.label_ja : s.label, n: r.groups.filter(g => g.path.some(p => ids.has(p))).reduce((a, g) => a + g.size, 0) };
    });
    // 층별 이동 인원 (그 층을 지나간 반의 인원)
    const floors = [...new Set(r.building.nodes.map(n => n.floor))].sort((a, b) => b - a).map(f => ({
      f, n: r.groups.filter(g => g.path.some(p => L.node.get(p)!.floor === f)).reduce((a, g) => a + g.size, 0),
    }));
    return { name, size, movers, encs, peak, bins, topPlaces, stairs, floors };
  }, [r, L, t, lang]);

  if (!r || !L || !data) return null;
  const vals = cellValues(r, metric), vmax = Math.max(1, ...vals.values());
  const shown = floor === 'all' ? L.floors : [floor];
  const top = Math.min(...shown.map(f => L.bands.get(f)!.top));
  const bottom = Math.max(...shown.map(f => { const b = L.bands.get(f)!; return b.top + b.h; }));
  const left = Math.min(...shown.map(f => L.bands.get(f)!.left)), right = Math.max(...shown.map(f => L.bands.get(f)!.left + L.bandW));
  const maxBin = Math.max(1, ...data.bins.map(b => b.n));

  return (
    <section className="report page-in">
      <div className="sec-head"><h2 className="big">{t.repTitle}</h2></div>
      <div className="rep-grid">
        <div className="card rep-map">
          <div className="rep-bar">
            <div className="chips" role="group">
              {([['pass', t.hmPass], ['meet', t.hmMeet], ['peak', t.hmPeak]] as [Metric, string][]).map(([k, l]) => (
                <button key={k} aria-pressed={metric === k} onClick={() => setMetric(k)}>{l}</button>
              ))}
            </div>
            <div className="chips" role="group">
              <button aria-pressed={floor === 'all'} onClick={() => setFloor('all')}>{t.allFloors}</button>
              {L.floors.map(f => <button key={f} aria-pressed={floor === f} onClick={() => setFloor(f)}>{t.floor(f)}</button>)}
            </div>
          </div>
          <svg className="heatmap" viewBox={`${left} ${top} ${right - left} ${bottom - top}`} role="img" aria-label={t.repTitle}>
            <defs><filter id="hm-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2" /></filter></defs>
            {shown.map(f => { const b = L.bands.get(f)!; return (
              <g key={f}>
                <rect x={b.left} y={b.top} width={L.bandW} height={b.h} fill="#fff" stroke="#d6dfeb" strokeWidth={0.3} />
                <text x={b.left + 2.5} y={b.top + 5.5} className="hm-floor">{t.floor(f)}</text>
              </g>); })}
            {r.building.edges.map(e => {
              const A = L.node.get(e.a)!, B = L.node.get(e.b)!;
              if (A.floor !== B.floor || !shown.includes(A.floor)) return null;
              const [ax, ay] = L.PN(e.a), [bx, by] = L.PN(e.b);
              return <line key={e.id} x1={ax} y1={ay} x2={bx} y2={by} className="hm-corr" />;
            })}
            <g filter="url(#hm-blur)" opacity={0.85}>
              {[...vals].sort((a, b) => a[1] - b[1]).map(([cid, v]) => {
                const c = r.building.cells[cid]; if (!c || !shown.includes(c[2])) return null;
                const e = r.building.edges.find(x => x.id === c[0])!, A = L.node.get(e.a)!, B = L.node.get(e.b)!;
                if (A.floor !== B.floor) return null; // 계단 경사 구간은 층 사이라 평면도에는 그리지 않음
                const [ax, ay] = L.PN(e.a), [bx, by] = L.PN(e.b), k = (c[1] + 0.5) / e.n;
                const x = ax + (bx - ax) * k, y = ay + (by - ay) * k, rel = v / vmax;
                return <circle key={cid} cx={x} cy={y} r={2.2 + 2.4 * rel} fill={heatColor(rel)} opacity={0.35 + 0.6 * rel} />;
              })}
            </g>
            {r.building.nodes.filter(n => shown.includes(n.floor) && n.type !== 'corridor').map(n => {
              const [x, y] = L.PN(n.id);
              if (n.type === 'stairs') return <rect key={n.id} x={x - 1.6} y={y - 1.6} width={3.2} height={3.2} rx={0.4} fill="#f0a830" />;
              const sp = n.type !== 'classroom', w = sp ? 11 : 8, lab = nodeLabel(n, lang);
              return (<g key={n.id}><rect x={x - w / 2} y={y - 2.4} width={w} height={4.8} rx={0.5} className="hm-room" />
                <text x={x} y={y + 0.9} className="hm-lab">{sp ? lab : lab.split(' ')[0]}</text></g>);
            })}
          </svg>
          <div className="scale" style={{ marginTop: 8 }}>
            <i /><span><em>{t.few}</em><em>{t.many} ({metric === 'meet' ? t.times(vmax) : `${vmax}${t.people}`})</em></span>
          </div>
        </div>

        <div className="rep-side">
          <div className="card kpis">
            <div><b>{data.movers}</b><span>{t.kMovers}</span></div>
            <div><b>{data.encs.length}</b><span>{t.kMeets}</span></div>
            <div><b>{data.peak}</b><span>{t.kPeak}</span></div>
          </div>
          <div className="card chart">
            <h3>{t.cTime}<small>{t.cTimeNote}</small></h3>
            <div className="vchart">
            <div className="yaxis">{[1, 0.5, 0].map(k => <span key={k}>{Math.round(maxBin * k)}{t.people}</span>)}</div>
            <div className="vbars">
              {[0.5, 1].map(k => <hr key={k} style={{ bottom: `${k * 100}%` }} />)}
              {data.bins.map((b, i) => (
                <div key={i} title={`${Math.round(b.t0)}${t.sec}: ${b.n}${t.people}`} onClick={() => { seek(b.t0); setPage('play'); }} style={{ cursor: 'pointer' }}>
                  <i className={b.hot ? 'hot' : ''} style={{ height: `${(b.n / maxBin) * 100}%` }} />
                </div>
              ))}
            </div>
            </div>
            <div className="vaxis"><span>0{t.sec}</span><span>{Math.round(r.time.duration / 2)}{t.sec}</span><span>{Math.round(r.time.duration)}{t.sec}</span></div>
          </div>
          <details className="assume">
            <summary>{t.assumeTitle}</summary>
            <ul>{t.assume.map(a => <li key={a}>{a}</li>)}</ul>
          </details>
        </div>
        <div className="rep-side">
          <div className="card chart">
            <h3>{t.cPlaces}</h3>
            {data.topPlaces.map(([p, n]) => (
              <div className="hbar" key={p}><span>{p}</span><div className="bar"><i style={{ width: `${(n / data.topPlaces[0][1]) * 100}%`, background: heatColor(n / data.topPlaces[0][1]) }} /></div><b>{n}{t.people}</b></div>
            ))}
          </div>
          <div className="card chart">
            <h3>{t.cStairs}</h3>
            {data.stairs.map(s => (
              <div className="hbar" key={s.label}><span>{s.label}</span><div className="bar"><i style={{ width: `${(s.n / Math.max(1, data.movers)) * 100}%`, background: '#f0a830' }} /></div>
                <b>{s.n}{t.people}</b></div>
            ))}
            <h3 style={{ marginTop: 12 }}>{t.cFloors}</h3>
            {data.floors.map(f => (
              <div className="hbar" key={f.f}><span>{t.floor(f.f)}</span><div className="bar"><i style={{ width: `${(f.n / Math.max(1, data.movers)) * 100}%`, background: '#8f7bff' }} /></div>
                <b>{f.n}{t.people}</b></div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
