import { useEffect, useMemo, useRef, useState } from 'react';
import { encountersOf, useStore } from '../store';
import { useLayout, useT } from '../hooks';
import { cellXY, groupColors, nodeLabel, placeName, positionsAt } from '../lib/geometry';

type VB = [number, number, number, number];

/** 가까이 붙은 그룹은 이름을 한 줄로 합쳐서 겹치지 않게 한다. */
function labels(items: { id: string; name: string; p?: [number, number]; rad: number }[]) {
  const pts = items.filter(x => x.p) as { id: string; name: string; p: [number, number]; rad: number }[];
  const used = new Set<string>(), out: JSX.Element[] = [];
  for (const q of pts) {
    if (used.has(q.id)) continue;
    const near = pts.filter(o => !used.has(o.id) && Math.hypot(o.p[0] - q.p[0], o.p[1] - q.p[1]) < 3.5);
    near.forEach(o => used.add(o.id));
    const names = [...new Set(near.map(o => o.name))];   // 같은 반은 한 번만
    const y = Math.min(...near.map(o => o.p[1] - o.rad)) - 0.6;
    out.push(<text key={q.id} x={q.p[0]} y={y} className="grp-lab">{names.length > 3 ? `${names[0]} +${names.length - 1}` : names.join('·')}</text>);
  }
  return out;
}

export function MapView() {
  const t = useT();
  const L = useLayout();
  const { result: r, time, focus, selectedGroup, lang, holdUntil, spot, colorBy, roomNames } = useStore();
  const encs = encountersOf(r);
  const focusEnc = encs.find(e => e.encounter_id === focus) || null;
  // 한 번에 한 층만 본다 (층 버튼). 엇갈림 순간에는 그 층으로 따라간다
  const [floorSel, setFloorSel] = useState<number | null>(null);
  const busiest = useMemo(() => {
    if (!r || !L) return null;
    const w = new Map<number, number>();
    for (const g of r.groups) for (const id of [g.origin, g.dest]) { const f = L.node.get(id)?.floor; if (f != null) w.set(f, (w.get(f) || 0) + g.size); }
    return [...w].sort((a, b) => b[1] - a[1])[0]?.[0] ?? L.floors[0];
  }, [r, L]);
  useEffect(() => { setFloorSel(null); }, [r]);
  const fl = floorSel ?? busiest ?? 0;
  useEffect(() => {
    if (!r || !focusEnc) return;
    const c = r.building.cells[focusEnc.cell_id]; if (c) setFloorSel(c[2]);
  }, [focusEnc?.encounter_id]); // eslint-disable-line react-hooks/exhaustive-deps

  // 정적 부분 (건물)
  const staticSvg = useMemo(() => {
    if (!r || !L) return null;
    const live = new Set<string>(r.building.edges.flatMap(e => [e.a, e.b]));
    const used = new Set<string>(r.groups.flatMap(g => [g.origin, g.dest]));
    return (
      <g>
        {L.floors.map(f => { const b = L.bands.get(f)!; return (
          <g key={f}>
            <rect x={b.left} y={b.top} width={L.bandW} height={b.h} rx={2} className="band" />
            {L.floors.length === 1 && <text x={b.left + 2.5} y={b.top + 6} className="floor-label">{t.floor(f)}</text>}
          </g>); })}
        {r.building.edges.map(e => {
          const A = L.node.get(e.a)!, B = L.node.get(e.b)!, [ax, ay] = L.PN(e.a), [bx, by] = L.PN(e.b);
          const stair = A.floor !== B.floor, corr = A.type === 'corridor' && B.type === 'corridor';
          if (stair && L.grid) return null;
          return <line key={e.id} x1={ax} y1={ay} x2={bx} y2={by} className={stair ? 'e-stair' : corr ? 'e-corr' : 'e-room'} />;
        })}
        {r.building.nodes.map(n => {
          const [x, y] = L.PN(n.id);
          if (n.type === 'corridor') return <circle key={n.id} cx={x} cy={y} r={0.9} className="n-corr" />;
          if (n.type === 'stairs') {
            const closed = !live.has(n.id);
            return (<g key={n.id}>
              <rect x={x - 2} y={y - 2} width={4} height={4} rx={0.6} className={closed ? 'n-stair closed' : 'n-stair'} />
              <text x={x} y={y + 5.6} className={closed ? 'n-sub closed' : 'n-sub'}>{closed ? t.closed : t.stairs}</text>
            </g>);
          }
          const sp = n.type !== 'classroom', lab = nodeLabel(n, lang);
          // 방 이름: 모두(오가지 않는 방은 흐리고 작게) / 오가는 방만 / 끄기. 이름이 없으면 작은 칸 + 마우스를 올리면 이름
          const quiet = roomNames === 'off' || (sp && !used.has(n.id) && roomNames === 'used');
          if (quiet) return (<g key={n.id} className="n-quiet">
            <title>{lab}</title>
            <rect x={x - 1.6} y={y - 1.6} width={3.2} height={3.2} rx={0.5} className={sp ? 'n-room sp quiet' : 'n-room quiet'} />
          </g>);
          if (sp && !used.has(n.id)) {
            const w2 = Math.min(n.w ? n.w - 0.8 : 12, 1.6 + lab.length * 1.15);
            return (<g key={n.id}>
              <title>{lab}</title>
              <rect x={x - w2 / 2} y={y - 1.9} width={w2} height={3.8} rx={0.8} className="n-room sp dim" />
              <text x={x} y={y + 0.75} className="n-lab sp dim" textLength={lab.length * 1.15 > w2 - 1 ? w2 - 1 : undefined} lengthAdjust="spacingAndGlyphs">{lab}</text>
            </g>);
          }
          const w = sp ? Math.min(14, 2.2 + lab.length * 1.55) : 6.4;
          return (<g key={n.id}>
            <title>{lab}</title>
            <rect x={x - w / 2} y={y - 2.4} width={w} height={4.8} rx={1} className={sp ? 'n-room sp used' : 'n-room'} />
            <text x={x} y={y + 1} className={sp ? 'n-lab sp' : 'n-lab'}>{sp ? lab : lab.split(' ')[0]}</text>
          </g>);
        })}
      </g>
    );
  }, [r, L, t, lang, roomNames]);

  // 카메라: 만남 순간에는 그 장소로 다가갔다가 돌아온다
  const band = L?.bands.get(fl);
  const full: VB = L && band ? [band.left - 1, band.top - 1, L.bandW + 2, band.h + 2] : L ? [0, 0, L.W, L.H] : [0, 0, 100, 100];
  const target: VB = useMemo(() => {
    if (!r || !L || !focusEnc || !(holdUntil > 0)) return full;
    const [cx, cy] = cellXY(r, L, focusEnc.cell_id), w = full[2] / 1.6, h = full[3] / 1.6;
    return [Math.max(full[0], Math.min(full[0] + full[2] - w, cx - w / 2)), Math.max(full[1], Math.min(full[1] + full[3] - h, cy - h / 2)), w, h];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, L, focusEnc?.encounter_id, holdUntil > 0, fl]);
  const [vb, setVb] = useState<VB>(full);
  const vbRef = useRef(vb);
  useEffect(() => { vbRef.current = full; setVb(full); /* 새 결과·층 바꿈 */ }, [L, fl]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) { vbRef.current = target; setVb(target); return; }
    let raf = 0;
    const step = () => {
      const c = vbRef.current, n = c.map((v, i) => v + (target[i] - v) * 0.14) as VB;
      vbRef.current = n; setVb(n);
      if (n.some((v, i) => Math.abs(v - target[i]) > 0.05)) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);

  if (!r || !L) return <div className="map-empty" />;

  const pos = positionsAt(r, L, time);
  // 층마다 지금 움직이는 학생 수 (층 버튼에 표시)
  const onFloor = new Map<number, number>();
  for (const [gi, p] of pos) for (const f of L.floors) { const b = L.bands.get(f)!;
    if (p[0] >= b.left && p[0] <= b.left + L.bandW && p[1] >= b.top && p[1] <= b.top + b.h) { onFloor.set(f, (onFloor.get(f) || 0) + r.groups[gi].size); break; } }
  // 지금까지 일어난 만남을 장소(셀)별로 누적
  const so = new Map<string, number>();
  for (const e of encs) if (e.time_start <= time) so.set(e.cell_id, (so.get(e.cell_id) || 0) + 1);
  const mx = Math.max(1, ...so.values());
  const sel = r.groups.findIndex(g => g.name === selectedGroup);
  const colors = groupColors(r.groups.map(g => g.name), colorBy);
  const fx = focusEnc ? cellXY(r, L, focusEnc.cell_id) : null;
  const bubble = focusEnc && fx ? {
    left: ((fx[0] - vb[0]) / vb[2]) * 100, top: ((fx[1] - vb[1]) / vb[3]) * 100,
    text: t.bubble(placeName(r, L, focusEnc.cell_id, t, lang), focusEnc.group_a, focusEnc.group_b, focusEnc.people),
  } : null;

  return (
    <>
      {L.floors.length > 1 && (
        <div className="floor-tabs" role="group" aria-label={t.floorPick}>
          {[...L.floors].reverse().map(f => (
            <button key={f} aria-pressed={f === fl} onClick={() => setFloorSel(f)}>
              {t.floor(f)}{onFloor.get(f) ? <em>{onFloor.get(f)}</em> : null}
            </button>))}
        </div>
      )}
    <div className="map-wrap map2d" style={{ ['--ar' as string]: vb[2] / vb[3] }}>
      <svg viewBox={vb.join(' ')} className="map" role="img" aria-label={t.title}>
        {staticSvg}
        {[...so].map(([cid, n]) => { const [x, y] = cellXY(r, L, cid); return (
          <circle key={cid} cx={x} cy={y} r={1.2 + 2.6 * n / mx} className="heat" style={{ opacity: 0.25 + 0.45 * n / mx }} />); })}
        {sel >= 0 && (
          <g>{r.groups[sel].path.reduce<string[][]>((segs, id, k, path) => {
            if (k === 0 || (L.grid && L.node.get(path[k - 1])!.floor !== L.node.get(id)!.floor)) segs.push([]);
            segs[segs.length - 1].push(id); return segs;
          }, []).map((seg, k) => <polyline key={k} points={seg.map(id => L.PN(id).join(',')).join(' ')} className="route" style={{ stroke: colors[sel] }} />)}</g>
        )}
        {fx && <circle cx={fx[0]} cy={fx[1]} r={4.2} className="focus-ring" />}
        {spot && (() => { const p = spot.cell ? cellXY(r, L, spot.cell) : spot.node ? L.PN(spot.node) : null; return p ? (
          <g key={spot.at} className="spot2d"><circle cx={p[0]} cy={p[1]} r={7.5} className="spot-glow" /><circle cx={p[0]} cy={p[1]} r={4.2} className="spot-ring" /><circle cx={p[0]} cy={p[1]} r={4.2} className="spot-ripple" /></g>) : null; })()}
        {r.groups.map((g, i) => {
          const p = pos.get(i); if (!p) return null;
          const rad = 1.1 + Math.sqrt(g.size) * 0.22, dim = sel >= 0 && sel !== i;
          return <circle key={g.id} cx={p[0]} cy={p[1]} r={rad} fill={colors[i]} className="grp" style={{ opacity: dim ? 0.3 : 1 }} />;
        })}
        {labels(r.groups.map((g, i) => ({ id: g.id, name: g.name, p: pos.get(i), rad: 1.1 + Math.sqrt(g.size) * 0.22 })))}
      </svg>
      {bubble && bubble.left > -5 && bubble.left < 105 && (
        <div className="bubble" style={{ left: `${Math.min(80, Math.max(20, bubble.left))}%`, top: `${Math.max(8, bubble.top)}%` }}>
          {bubble.text}
        </div>
      )}
    </div>
    </>
  );
}
