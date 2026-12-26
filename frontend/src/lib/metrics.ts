// 화면에 보여줄 '답'을 결과에서 뽑는다. 계산은 서버 결과를 세기만 한다.
import type { Lang, T } from '../i18n';
import type { SimResult } from '../types';
import { encountersOf } from '../store';
import { makeLayout, placeName } from './geometry';

export interface Metrics {
  meets: number;
  meetPlace: { name: string; n: number; cell: string } | null;
  peak: { name: string; people: number; time: number; cell: string } | null;
  late: { group: string; time: number; origin: string; dest: string } | null;
}

export function metrics(r: SimResult | null, t: T, lang: Lang, until = Infinity): Metrics {
  if (!r) return { meets: 0, meetPlace: null, peak: null, late: null };
  const L = makeLayout(r), name = (cid: string) => placeName(r, L, cid, t, lang);
  const encs = encountersOf(r).filter(e => e.time_start <= until);
  const byPlace = new Map<string, { n: number; cell: string }>();
  for (const e of encs) { const p = name(e.cell_id), o = byPlace.get(p) || { n: 0, cell: e.cell_id }; o.n++; byPlace.set(p, o); }
  const mp = [...byPlace].sort((a, b) => b[1].n - a[1].n)[0];
  let peak: Metrics['peak'] = null;
  // 반 하나만 지나간 칸은 제외: 여러 반이 겹쳐서 몰린 곳만 본다
  for (const [cid, [n, time, ng]] of Object.entries(r.cell_peaks || {})) {
    if (time > until || (ng ?? 2) < 2) continue;
    if (!peak || n > peak.people || (n === peak.people && time < peak.time)) peak = { name: name(cid), people: n, time, cell: cid };
  }
  const arrived = r.groups.filter(g => g.arrival <= until).sort((a, b) => b.arrival - a.arrival)[0];
  return {
    meets: encs.length,
    meetPlace: mp ? { name: mp[0], n: mp[1].n, cell: mp[1].cell } : null,
    peak,
    late: arrived ? { group: arrived.name, time: arrived.arrival, origin: arrived.origin, dest: arrived.dest } : null,
  };
}
