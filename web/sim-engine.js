/* 교내 학생 이동 시뮬레이션 엔진 (웹판). python/school_move_sim/sim.py 와 같은 규칙·같은 출력. */
const SchoolSim = (() => {
  const EPS = 1e-9;

  function parseCSV(text) {
    text = String(text || '').replace(/^﻿/, '');
    const rows = []; let row = [], f = '', q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
        else f += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(f); f = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(f); f = ''; rows.push(row); row = [];
      } else f += c;
    }
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    const clean = rows.filter(r => r.some(v => v.trim() !== ''));
    if (!clean.length) return [];
    const head = clean[0].map(h => h.trim());
    return clean.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
  }

  const esc = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  function toCSV(rows, cols) {
    return [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\n') + '\n';
  }

  // toFixed(3) 후 불필요한 0 제거 (Python 판의 fmt 와 동일 규칙)
  function fmt(x) {
    const s = Number(x).toFixed(3).replace(/\.?0+$/, '');
    return s === '-0' ? '0' : s;
  }

  function mulberry32(a) {
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), a | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  function cmpPath(p, q) {
    for (let i = 0; i < Math.min(p.length, q.length); i++) { const c = cmpStr(p[i], q[i]); if (c) return c; }
    return p.length - q.length;
  }

  function parseTime(v) {
    const s = String(v ?? '').trim();
    if (s.includes(':')) { const [m, sec] = s.split(':').map(Number); return m * 60 + sec; }
    return Number(s);
  }

  function simulate(nodesIn, edgesIn, groupsIn, cfgIn) {
    const cfg = Object.assign({ simulation_step_seconds: 1, cell_size: 2, merge_time_tolerance_seconds: 0,
      default_speed: 1.2, simulation_duration: 180, path_tie_rule: 'fixed', random_seed: 42 }, cfgIn || {});
    const dt = Number(cfg.simulation_step_seconds), cs = Number(cfg.cell_size);
    const warnings = [];
    if (!(dt > 0) || !(cs > 0)) throw new Error('simulation_step_seconds and cell_size must be > 0');

    const nodes = new Map();
    for (const n of nodesIn) nodes.set(n.node_id, { id: n.node_id, floor: Number(n.floor), type: n.node_type,
      label: n.label || n.node_id, label_ja: n.label_ja || n.label || n.node_id, x: Number(n.x), y: Number(n.y) });

    // 무방향 그래프, 엣지 id 는 정렬된 노드쌍 "a~b"
    const adj = new Map([...nodes.keys()].map(k => [k, []]));
    const edges = new Map();
    for (const e of edgesIn) {
      const u = e.from_node, v = e.to_node, len = Number(e.length);
      if (!nodes.has(u) || !nodes.has(v)) { warnings.push(`edge ${u}-${v}: unknown node`); continue; }
      if (String(e.accessible ?? '1') === '0') continue;
      if (!(len > 0)) { warnings.push(`edge ${u}-${v}: length must be > 0`); continue; }
      const [a, b] = cmpStr(u, v) <= 0 ? [u, v] : [v, u];
      const id = `${a}~${b}`;
      if (edges.has(id)) { warnings.push(`edge ${id}: duplicate ignored`); continue; }
      const n = Math.max(1, Math.round(len / cs));
      edges.set(id, { id, a, b, len, n, seg: len / n });
      adj.get(a).push([b, len, id]); adj.get(b).push([a, len, id]);
    }

    // 셀: 엣지를 n 등분
    const cells = new Map();
    for (const e of edges.values()) {
      const A = nodes.get(e.a), B = nodes.get(e.b);
      for (let k = 0; k < e.n; k++) {
        const r = (k + 0.5) / e.n;
        cells.set(`${e.id}#${k}`, { cell_id: `${e.id}#${k}`, edge_id: e.id, k,
          floor: A.floor === B.floor ? A.floor : (r < 0.5 ? A.floor : B.floor),
          x: A.x + (B.x - A.x) * r, y: A.y + (B.y - A.y) * r, cell_size: e.seg });
      }
    }

    function dijkstra(src) {
      const dist = new Map([[src, 0]]), done = new Set();
      while (true) {
        let best = null, bd = Infinity;
        for (const [k, d] of dist) if (!done.has(k) && (d < bd || (d === bd && cmpStr(k, best) < 0))) { best = k; bd = d; }
        if (best === null) break;
        done.add(best);
        for (const [nb, w] of adj.get(best)) { const nd = bd + w; if (!dist.has(nb) || nd < dist.get(nb)) dist.set(nb, nd); }
      }
      return dist;
    }

    function shortestPaths(src, dst) {
      const dist = dijkstra(src);
      if (!dist.has(dst)) return [];
      const out = [];
      const back = (v, acc) => {
        if (out.length >= 1000) return;
        if (v === src) { out.push([src, ...acc]); return; }
        for (const [p, w] of adj.get(v)) if (dist.has(p) && Math.abs(dist.get(p) + w - dist.get(v)) < EPS) back(p, [v, ...acc]);
      };
      back(dst, []);
      return out.sort(cmpPath);
    }

    const rng = mulberry32(Number(cfg.random_seed) | 0);
    const groups = [];
    for (const g of groupsIn) {
      const o = g.origin_node, d = g.destination_node;
      if (!nodes.has(o) || !nodes.has(d)) { warnings.push(`${g.group_id}: unknown node`); continue; }
      if (o === d) { warnings.push(`${g.group_id}: origin = destination`); continue; }
      const paths = shortestPaths(o, d);
      const r = rng();
      if (!paths.length) { warnings.push(`${g.group_id}: no path`); continue; }
      const path = cfg.path_tie_rule === 'random' ? paths[Math.floor(r * paths.length)] : paths[0];
      const legs = []; let cum = 0;
      for (let i = 0; i < path.length - 1; i++) {
        const u = path[i], v = path[i + 1];
        const id = cmpStr(u, v) <= 0 ? `${u}~${v}` : `${v}~${u}`;
        const e = edges.get(id);
        legs.push({ u, v, e, start: cum }); cum += e.len;
      }
      const sp = Number(g.speed);
      groups.push({ id: g.group_id, origin: o, dest: d, dep: parseTime(g.departure_time), size: Number(g.group_size) || 0,
        speed: g.speed !== '' && g.speed != null && sp > 0 ? sp : Number(cfg.default_speed), path, legs, total: cum,
        tieCount: paths.length });
    }
    const order = new Map(groups.map((g, i) => [g.id, i]));

    const S = Math.floor(Number(cfg.simulation_duration) / dt + EPS);
    const positions = [], occ = [];
    const frames = []; // 웹 애니메이션용: 각 시각의 그룹 위치
    for (let s = 0; s <= S; s++) {
      const t = s * dt, cellsAt = new Map(), fr = [];
      for (const g of groups) {
        if (t < g.dep) continue;
        const dist = g.speed * (t - g.dep);
        if (dist >= g.total) continue;
        let i = g.legs.length - 1;
        while (i > 0 && g.legs[i].start > dist) i--;
        const L = g.legs[i], e = L.e, o = dist - L.start;
        const offA = L.u === e.a ? o : e.len - o;
        const k = Math.min(e.n - 1, Math.floor(offA / e.seg));
        const cid = `${e.id}#${k}`;
        const U = nodes.get(L.u), V = nodes.get(L.v), r = o / e.len;
        const x = U.x + (V.x - U.x) * r, y = U.y + (V.y - U.y) * r, floor = r < 0.5 ? U.floor : V.floor;
        positions.push({ group_id: g.id, time: fmt(t), cell_id: cid, edge_id: e.id, floor, x: fmt(x), y: fmt(y) });
        fr.push({ id: g.id, x, y, floor, U: L.u, V: L.v, r, cell: cid });
        if (!cellsAt.has(cid)) cellsAt.set(cid, []);
        cellsAt.get(cid).push(g.id);
      }
      occ.push(cellsAt); frames.push(fr);
    }

    // 합류 후보: 판정 시간 범위(W 스텝) 안에 같은 셀에 있던 서로 다른 그룹이 2개 이상
    const W = Math.floor(Number(cfg.merge_time_tolerance_seconds) / dt + EPS);
    const size = new Map(groups.map(g => [g.id, g.size]));
    const open = new Map(), merges = [], candAt = [];
    const cellStat = new Map();
    const stat = c => { if (!cellStat.has(c)) cellStat.set(c, { groups: new Set(), merge_events: 0, merge_steps: 0, max_groups: 0 }); return cellStat.get(c); };
    const close = (cid, ev) => {
      const c = cells.get(cid);
      merges.push({ cell_id: cid, edge_id: c.edge_id, floor: c.floor, location: `${c.floor}F:${c.edge_id}`, x: fmt(c.x), y: fmt(c.y),
        time: fmt(ev.start * dt), time_end: fmt(ev.last * dt), group_ids: ev.ids.join(';'), group_count: ev.ids.length,
        total_people: ev.ids.reduce((s, id) => s + size.get(id), 0), _s: ev.start });
      stat(cid).merge_events++;
    };
    for (let s = 0; s <= S; s++) {
      const now = new Set();
      for (const [cid, ids] of occ[s]) {
        const st = stat(cid); ids.forEach(id => st.groups.add(id));
        st.max_groups = Math.max(st.max_groups, ids.length);
        const set = new Set();
        for (let s2 = Math.max(0, s - W); s2 <= s; s2++) (occ[s2].get(cid) || []).forEach(id => set.add(id));
        if (set.size < 2) continue;
        const ids2 = [...set].sort((p, q) => order.get(p) - order.get(q)), key = ids2.join(';');
        now.add(cid); st.merge_steps++;
        const ev = open.get(cid);
        if (ev && ev.key === key && ev.last === s - 1) ev.last = s;
        else { if (ev) close(cid, ev); open.set(cid, { key, ids: ids2, start: s, last: s }); }
      }
      for (const [cid, ev] of [...open]) if (!now.has(cid)) { close(cid, ev); open.delete(cid); }
      candAt.push(now);
    }
    for (const [cid, ev] of open) close(cid, ev);
    merges.sort((p, q) => p._s - q._s || cmpStr(p.cell_id, q.cell_id));
    merges.forEach(m => delete m._s);

    const cellSummary = [...cellStat.entries()].sort((p, q) => cmpStr(p[0], q[0])).map(([cid, st]) => {
      const c = cells.get(cid), ids = [...st.groups];
      return { cell_id: cid, edge_id: c.edge_id, floor: c.floor, x: fmt(c.x), y: fmt(c.y), groups_passed: ids.length,
        people_passed: ids.reduce((s, id) => s + size.get(id), 0), merge_events: st.merge_events,
        merge_steps: st.merge_steps, max_groups_same_time: st.max_groups };
    });

    const groupSummary = groups.map(g => ({ group_id: g.id, origin_node: g.origin, destination_node: g.dest,
      departure_time: fmt(g.dep), group_size: g.size, speed: fmt(g.speed), path_length: fmt(g.total),
      arrival_time: fmt(g.dep + g.total / g.speed), shortest_path_count: g.tieCount, path: g.path.join('>') }));

    const cellRows = [...cells.values()].map(c => ({ cell_id: c.cell_id, edge_id: c.edge_id, node_id: '', floor: c.floor,
      x: fmt(c.x), y: fmt(c.y), cell_size: fmt(c.cell_size) }));

    return { cfg, nodes, edges, cells, groups, positions, merges, cellSummary, groupSummary, cellRows, frames, candAt, warnings, dt, S };
  }

  const COLS = {
    positions: ['group_id', 'time', 'cell_id', 'edge_id', 'floor', 'x', 'y'],
    merges: ['cell_id', 'location', 'edge_id', 'floor', 'x', 'y', 'time', 'time_end', 'group_ids', 'group_count', 'total_people'],
    cellSummary: ['cell_id', 'edge_id', 'floor', 'x', 'y', 'groups_passed', 'people_passed', 'merge_events', 'merge_steps', 'max_groups_same_time'],
    groupSummary: ['group_id', 'origin_node', 'destination_node', 'departure_time', 'group_size', 'speed', 'path_length', 'arrival_time', 'shortest_path_count', 'path'],
    cellRows: ['cell_id', 'edge_id', 'node_id', 'floor', 'x', 'y', 'cell_size'],
  };

  return { parseCSV, toCSV, simulate, COLS, fmt };
})();
if (typeof module !== 'undefined') module.exports = SchoolSim;
