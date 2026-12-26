// 분석 리포트: 그림 중심으로 내려 읽는 페이지. 그림 하나 → 그 아래 '자료 해석'(결과에서 계산한 문장) 순서로 6개.
import { useMemo, useState, type ReactNode } from 'react';
import { encountersOf, useStore } from '../store';
import { useT } from '../hooks';
import { fmtTime, makeLayout, nodeLabel, placeName } from '../lib/geometry';
import { reportText, type ReportFacts } from '../lib/reportText';
import type { SimResult } from '../types';

type Metric = 'pass' | 'meet' | 'peak';
const STOPS = ['#2f6bff', '#22c3e6', '#4cd964', '#ffd23f', '#ff3b30'];
function heatColor(v: number) {
  const x = Math.max(0, Math.min(1, v)) * (STOPS.length - 1), i = Math.min(STOPS.length - 2, Math.floor(x)), f = x - i;
  const a = STOPS[i], b = STOPS[i + 1], h = (s: string, k: number) => parseInt(s.slice(1 + k * 2, 3 + k * 2), 16);
  return `rgb(${[0, 1, 2].map(k => Math.round(h(a, k) + (h(b, k) - h(a, k)) * f)).join(',')})`;
}
// 행렬 칸: 칠판 초록 한 가지 색의 진하기 (적음 → 많음)
const greens = (v: number) => `rgb(${Math.round(232 - 201 * v)},${Math.round(242 - 165 * v)},${Math.round(236 - 173 * v)})`;

function cellValues(r: SimResult, m: Metric): Map<string, number> {
  const out = new Map<string, number>();
  if (m === 'pass') for (const c of r.cell_summary) out.set(c.cell_id, Number(c.people_passed));
  if (m === 'peak') for (const [cid, [n]] of Object.entries(r.cell_peaks || {})) out.set(cid, n);
  if (m === 'meet') for (const e of r.events[r.run.config.merge_mode as 'overlap' | 'proximity'] || []) out.set(e.cell_id, (out.get(e.cell_id) || 0) + 1);
  return out;
}

function Figure({ n, title, sub, children, interp, label, tools }: { n: number; title: string; sub: string; children: ReactNode; interp: string[]; label: string; tools?: ReactNode }) {
  return (
    <figure className="fig">
      <div className="fig-head">
        <div><h3><i>{n}</i>{title}</h3><p>{sub}</p></div>
        {tools}
      </div>
      <div className="fig-body">{children}</div>
      <figcaption className="fig-interp">
        <b>{label}</b>
        <ul>{interp.filter(Boolean).map(s => <li key={s}>{s}</li>)}</ul>
      </figcaption>
    </figure>
  );
}

export function Report() {
  const t = useT();
  const { result: r, lang, seek, setPage } = useStore();
  const rt = reportText[lang];
  const L = useMemo(() => (r ? makeLayout(r) : null), [r]);
  const [metric, setMetric] = useState<Metric>('meet');
  const [floor, setFloor] = useState<number | 'all'>('all');

  const d = useMemo(() => {
    if (!r || !L) return null;
    const name = (cid: string) => placeName(r, L, cid, t, lang);
    const encs = encountersOf(r);
    const movers = r.groups.reduce((a, g) => a + g.size, 0);
    const label = (id: string) => { const n = L.node.get(id); return n ? nodeLabel(n, lang) : id; };
    // 시간: 1초 간격 이동 중 학생 수
    const series = r.frames.map((fr, s) => ({ t: s * r.time.dt, n: fr.reduce((a, [gi]) => a + r.groups[gi].size, 0) }));
    const mp = series.reduce((a, b) => (b.n > a.n ? b : a), { t: 0, n: 0 });
    const endTime = Math.max(...r.groups.map(g => g.arrival));
    const earlyWindow = 30, earlyEnc = encs.filter(e => e.time_start < earlyWindow).length;
    // 장소
    const places = new Map<string, number>();
    for (const c of r.cell_summary) { const p = name(c.cell_id); places.set(p, Math.max(places.get(p) || 0, Number(c.people_passed))); }
    const topPlaces = [...places].sort((a, b) => b[1] - a[1]).slice(0, 10);
    // 층별 엇갈림
    const perFloor = new Map<number, number>();
    for (const e of encs) { const c = r.building.cells[e.cell_id]; if (c) perFloor.set(c[2], (perFloor.get(c[2]) || 0) + 1); }
    const mf = [...perFloor].sort((a, b) => b[1] - a[1])[0];
    // 계단
    const stairs = r.building.stairs.map(s => { const ids = new Set(s.node_ids); return { label: lang === 'ja' ? s.label_ja : s.label, n: r.groups.filter(g => g.path.some(p => ids.has(p))).reduce((a, g) => a + g.size, 0) }; });
    // 반별 이동
    // 한 반이 여러 무리로 나뉘어 있어도(class_id) 한 줄로 묶는다
    const names = [...new Set(r.groups.map(g => g.name))];
    const travel = names.map(nm => {
      const mine = r.groups.filter(g => g.name === nm), first = mine[0];
      const dests = new Set(mine.map(g => g.dest)), dep = Math.min(...mine.map(g => g.dep)), arr = Math.max(...mine.map(g => g.arrival));
      return { id: nm, route: `${label(first.origin)} → ${label(first.dest)}${dests.size > 1 ? ` +${dests.size - 1}` : ''}`, dep, dur: arr - dep, arr,
        segs: mine.map(g => [g.dep, g.arrival] as [number, number]),
        hits: encs.filter(e => e.group_a === nm || e.group_b === nm).map(e => e.time_start) };
    });
    // 반 짝
    const pm = new Map<string, { a: string; b: string; n: number; people: number }>();
    for (const e of encs) { const [a, b] = [e.group_a, e.group_b].sort(), k = a + '|' + b; const v = pm.get(k) || { a, b, n: 0, people: e.people }; v.n++; pm.set(k, v); }
    const pairs = [...pm.values()].sort((x, y) => y.n - x.n);
    const peaks = Object.entries(r.cell_peaks || {}).filter(([, v]) => (v[2] ?? 2) >= 2).sort((a, b) => b[1][0] - a[1][0])[0];
    const facts: ReportFacts = {
      movers, groups: r.groups.length, encs: encs.length,
      peakPlace: peaks ? { name: name(peaks[0]), n: peaks[1][0], time: peaks[1][1] } : undefined,
      topPlaces, meetFloor: mf ? { floor: t.floor(mf[0]), n: mf[1] } : undefined,
      movingPeak: mp, endTime, earlyEnc, earlyWindow, stairs, travel, pairs,
    };
    return { facts, series, travel, pairs, topPlaces, stairs, encs, movers, endTime };
  }, [r, L, t, lang]);

  if (!r || !L || !d) return null;
  const f = d.facts;
  const go = (time: number) => { seek(time); setPage('play'); };

  // ── 그림 1: 히트맵
  const vals = cellValues(r, metric), vmax = Math.max(1, ...vals.values());
  const shown = floor === 'all' ? L.floors : [floor];
  const top = Math.min(...shown.map(x => L.bands.get(x)!.top)), bottom = Math.max(...shown.map(x => { const b = L.bands.get(x)!; return b.top + b.h; }));
  const left = Math.min(...shown.map(x => L.bands.get(x)!.left)), right = Math.max(...shown.map(x => L.bands.get(x)!.left + L.bandW));

  // ── 그림 2: 시간 그래프 (영역 + 엇갈림 점)
  const W = 1000, H = 220, P = { l: 44, r: 12, t: 12, b: 28 };
  const tMax = Math.max(1, r.time.duration), nMax = Math.max(1, ...d.series.map(s => s.n));
  const X = (tt: number) => P.l + (tt / tMax) * (W - P.l - P.r), Y = (n: number) => H - P.b - (n / nMax) * (H - P.t - P.b);
  const area = `M${X(0)} ${Y(0)} ` + d.series.map(s => `L${X(s.t)} ${Y(s.n)}`).join(' ') + ` L${X(d.series[d.series.length - 1]?.t || 0)} ${Y(0)} Z`;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map(k => Math.round(tMax * k));

  // ── 그림 5: 반별 막대
  const tr = [...d.travel].sort((a, b) => a.dep - b.dep || b.dur - a.dur);
  const rowH = 22, GH = tr.length * rowH + 30, GL = 210;
  const GX = (tt: number) => GL + (tt / Math.max(1, d.endTime)) * (W - GL - 16);

  // ── 그림 6: 반 짝 행렬
  const ids = [...new Set(r.groups.map(g => g.name))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const pmx = new Map(d.pairs.map(p => [p.a + '|' + p.b, p.n])), pmax = Math.max(1, ...d.pairs.map(p => p.n));
  const cs = 28, M0 = 44;   // 칸 크기 고정: 반이 많아도 글자가 겹치지 않게 (넓으면 옆으로 스크롤)

  const stairTot = Math.max(1, d.stairs.reduce((a, s) => a + s.n, 0)), stairMax = Math.max(1, ...d.stairs.map(s => s.n));

  return (
    <section className="report long page-in">
      <header className="rep-head">
        <h2 className="big">{t.repTitle}</h2>
        <p className="rep-lead">{rt.summary(f)}</p>
        <dl className="rep-kpis">
          <div><dt>{t.kMovers}</dt><dd>{d.movers}{rt.people}</dd></div>
          <div><dt>{t.kMeets}</dt><dd>{d.encs.length}</dd></div>
          <div><dt>{t.kPeak}</dt><dd>{f.peakPlace ? `${f.peakPlace.n}${rt.people}` : '–'}</dd></div>
          <div><dt>{t.mLate}</dt><dd>{fmtTime(d.endTime)}</dd></div>
        </dl>
      </header>

      <Figure n={1} title={rt.f1} sub={rt.f1s} label={rt.interp} interp={rt.i1(f)} tools={
        <div className="fig-tools">
          <div className="chips" role="group">
            {([['pass', t.hmPass], ['meet', t.hmMeet], ['peak', t.hmPeak]] as [Metric, string][]).map(([k, l]) => (
              <button key={k} aria-pressed={metric === k} onClick={() => setMetric(k)}>{l}</button>))}
          </div>
          <div className="chips" role="group">
            <button aria-pressed={floor === 'all'} onClick={() => setFloor('all')}>{t.allFloors}</button>
            {[...L.floors].reverse().map(x => <button key={x} aria-pressed={floor === x} onClick={() => setFloor(x)}>{t.floor(x)}</button>)}
          </div>
        </div>}>
        <svg className="heatmap" viewBox={`${left} ${top} ${right - left} ${bottom - top}`} role="img" aria-label={rt.f1}>
          <defs><filter id="hm-blur" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2" /></filter></defs>
          {shown.map(x => { const b = L.bands.get(x)!; return (
            <g key={x}><rect x={b.left} y={b.top} width={L.bandW} height={b.h} fill="#fff" stroke="#d6dfeb" strokeWidth={0.3} />
              <text x={b.left + 2.5} y={b.top + 5.5} className="hm-floor">{t.floor(x)}</text></g>); })}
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
              if (A.floor !== B.floor) return null;
              const [ax, ay] = L.PN(e.a), [bx, by] = L.PN(e.b), k = (c[1] + 0.5) / e.n;
              const rel = v / vmax;
              return <circle key={cid} cx={ax + (bx - ax) * k} cy={ay + (by - ay) * k} r={2.2 + 2.4 * rel} fill={heatColor(rel)} opacity={0.35 + 0.6 * rel} />;
            })}
          </g>
          {r.building.nodes.filter(n => shown.includes(n.floor) && n.type !== 'corridor').map(n => {
            const [x, y] = L.PN(n.id);
            if (n.type === 'stairs') return <rect key={n.id} x={x - 1.6} y={y - 1.6} width={3.2} height={3.2} rx={0.4} fill="#e39a2b" />;
            const sp = n.type !== 'classroom', w = sp ? 11 : 8, lab = nodeLabel(n, lang);
            return (<g key={n.id}><rect x={x - w / 2} y={y - 2.4} width={w} height={4.8} rx={0.5} className="hm-room" />
              <text x={x} y={y + 0.9} className="hm-lab">{sp ? lab : lab.split(' ')[0]}</text></g>);
          })}
        </svg>
        <div className="scale"><i /><span><em>{t.few}</em><em>{t.many} ({metric === 'meet' ? t.times(vmax) : `${vmax}${t.people}`})</em></span></div>
      </Figure>

      <Figure n={2} title={rt.f2} sub={rt.f2s} label={rt.interp} interp={rt.i2(f)}>
        <div className="chart-scroll"><svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={rt.f2}>
          {[0, 0.5, 1].map(k => <g key={k}><line x1={P.l} x2={W - P.r} y1={Y(nMax * k)} y2={Y(nMax * k)} className="grid" /><text x={P.l - 6} y={Y(nMax * k) + 4} className="ax ax-y">{Math.round(nMax * k)}</text></g>)}
          {ticks.map(k => <text key={k} x={X(k)} y={H - 8} className="ax">{fmtTime(k)}</text>)}
          <path d={area} className="area" />
          <path d={d.series.map((s, i) => `${i ? 'L' : 'M'}${X(s.t)} ${Y(s.n)}`).join(' ')} className="line" />
          {d.encs.map(e => (
            <circle key={e.encounter_id} cx={X(e.time_start)} cy={H - P.b - 6} r={5} className="hit" onClick={() => go(e.time_start)}>
              <title>{`${fmtTime(e.time_start)} · ${e.group_a}–${e.group_b} · ${e.people}${rt.people}`}</title>
            </circle>))}
          <line x1={X(f.movingPeak.t)} x2={X(f.movingPeak.t)} y1={P.t} y2={H - P.b} className="mark" />
          <text x={X(f.movingPeak.t) + 6} y={P.t + 12} className="ax ax-l">{fmtTime(f.movingPeak.t)} · {f.movingPeak.n}{rt.people}</text>
        </svg></div>
      </Figure>

      <Figure n={3} title={rt.f3} sub={rt.f3s} label={rt.interp} interp={rt.i3(f)}>
        <div className="hbars">
          {d.topPlaces.map(([p, n], i) => (
            <div className="hrow" key={p}><span>{i + 1}. {p}</span><div className="bar"><i style={{ width: `${(n / d.topPlaces[0][1]) * 100}%` }} /></div><b>{n}{rt.people}</b></div>
          ))}
        </div>
      </Figure>

      <Figure n={4} title={rt.f4} sub={rt.f4s} label={rt.interp} interp={rt.i4(f)}>
        <div className="hbars">
          {[...d.stairs].sort((a, b) => b.n - a.n).map(s => (
            <div className="hrow" key={s.label}><span>{s.label}</span><div className="bar"><i className="st" style={{ width: `${(s.n / stairMax) * 100}%` }} /></div>
              <b>{s.n}{rt.people} <small>{Math.round((s.n / stairTot) * 100)}%</small></b></div>
          ))}
        </div>
      </Figure>

      <Figure n={5} title={rt.f5} sub={rt.f5s} label={rt.interp} interp={rt.i5(f)}>
        <div className="chart-scroll"><svg className="chart-svg" viewBox={`0 0 ${W} ${GH}`} role="img" aria-label={rt.f5}>
          {[0, 0.25, 0.5, 0.75, 1].map(k => { const tt = d.endTime * k; return <g key={k}><line x1={GX(tt)} x2={GX(tt)} y1={0} y2={GH - 24} className="grid" /><text x={GX(tt)} y={GH - 8} className="ax">{fmtTime(tt)}</text></g>; })}
          {tr.map((g, i) => (
            <g key={g.id} transform={`translate(0 ${i * rowH + 4})`}>
              <text x={8} y={14} className="ax ax-l"><tspan className="gid">{g.id}</tspan> {g.route}</text>
              <line x1={GX(g.dep)} x2={GX(g.arr)} y1={10} y2={10} className="gspan" />
              {g.segs.map(([a, b], k) => <rect key={k} x={GX(a)} y={4} width={Math.max(2, GX(b) - GX(a))} height={12} rx={3} className="gbar"><title>{`${g.id} ${g.route}: ${fmtTime(a)} → ${fmtTime(b)} (${Math.round(b - a)}s)`}</title></rect>)}
              {g.hits.map((h, k) => <circle key={k} cx={GX(h)} cy={10} r={4} className="hit" onClick={() => go(h)}><title>{fmtTime(h)}</title></circle>)}
            </g>))}
        </svg></div>
      </Figure>

      <Figure n={6} title={rt.f6} sub={rt.f6s} label={rt.interp} interp={rt.i6(f)}>
        <div className="matrix-wrap">
          <svg className="matrix" viewBox={`0 0 ${M0 + ids.length * cs} ${M0 + ids.length * cs}`} style={{ width: M0 + ids.length * cs, maxWidth: 'none' }} role="img" aria-label={rt.f6}>
            {ids.map((id, i) => <g key={id}>
              <text x={M0 - 6} y={M0 + i * cs + cs / 2} className="mx-lab mx-y">{id}</text>
              <text x={M0 + i * cs + (cs - 2) / 2} y={M0 - 8} className="mx-lab mx-x">{id}</text>
            </g>)}
            {ids.map((a, i) => ids.map((b, j) => {
              if (i === j) return <rect key={a + b} x={M0 + j * cs} y={M0 + i * cs} width={cs - 2} height={cs - 2} fill="#f1f3f2" />;
              const k = [a, b].sort().join('|'), v = pmx.get(k) || 0;
              return <g key={a + b}><rect x={M0 + j * cs} y={M0 + i * cs} width={cs - 2} height={cs - 2} rx={2} fill={v ? greens(v / pmax) : '#f6f8f7'}>
                <title>{`${a}–${b}: ${v}`}</title></rect>
                {v > 0 && <text x={M0 + j * cs + (cs - 2) / 2} y={M0 + i * cs + cs / 2} className={`mx-v${v / pmax > 0.55 ? ' on' : ''}`}>{v}</text>}</g>;
            }))}
          </svg>
        </div>
      </Figure>

      <details className="assume">
        <summary>{t.assumeTitle}</summary>
        <ul>{t.assume.map(a => <li key={a}>{a}</li>)}</ul>
      </details>
    </section>
  );
}
