// 분석 리포트 7~10번: 시간표가 들어온 뒤에 볼 수 있는 것들
//  7) 요일·교시별 비교 (모든 쉬는 시간을 같은 조건으로)  8) 층별  9) 학년별  10) 많이 오가는 방
import { useEffect, useMemo, useState } from 'react';
import { api, type WeekRow } from '../api';
import { easyRequest, encountersOf, useStore } from '../store';
import { useLayout, useT } from '../hooks';
import { fmtTime, nodeLabel } from '../lib/geometry';
import type { SimResult } from '../types';
import { Figure, greens } from './Figure';

const TXT = {
  ko: {
    f7: '요일·교시별로 비교하면', f7s: '모든 쉬는 시간을 지금 조건 그대로 돌린 결과예요. 칸을 누르면 그 쉬는 시간으로 바뀌어요',
    mEnc: '엇갈림', mMove: '이동 학생', mLast: '모두 도착',
    times: (n: number) => `${n}번`, people: (n: number) => `${n}명`, now: '지금',
    loading: '쉬는 시간 25개를 계산하는 중…',
    i7: (top: WeekRow, low: WeekRow, cur: WeekRow | undefined, rank: number, n: number) => [
      `엇갈림이 가장 많은 쉬는 시간은 ${top.label}(${top.encounters}번, 이동 ${top.moving}명)이에요.`,
      `가장 적은 때는 ${low.label}(${low.encounters}번)이에요.`,
      cur ? `지금 보고 있는 ${cur.label}는 ${n}개 중 ${rank}번째로 많이 엇갈려요.` : '',
    ],
    f8: '층별로 보면', f8s: '막대 = 그 층에서 일어난 엇갈림. 옆 숫자 = 그 층을 지나간 학생 수',
    pass: (n: number) => `${n}명 지나감`,
    i8: (top: string, n: number, share: number, quiet: string) => [
      `엇갈림의 ${share}%가 ${top}에서 일어났어요 (${n}번).`, quiet ? `${quiet}은 조용했어요.` : '',
    ],
    f9: '학년별로 보면', f9s: '이동한 학생, 걸린 시간, 걸은 거리, 그리고 어느 학년끼리 엇갈렸는지',
    grade: (g: string) => `${g}학년`, hMove: '이동 학생', hTime: '평균 걸린 시간', hDist: '평균 거리', hEnc: '엇갈림',
    sec: (s: number) => `${Math.round(s)}초`, m: (x: number) => `${Math.round(x)}m`,
    i9: (far: string, d: number, pair: string, n: number) => [
      `가장 멀리 걷는 학년은 ${far}이에요 (평균 ${Math.round(d)}m).`,
      pair ? `가장 자주 엇갈리는 조합은 ${pair}이에요 (${n}번).` : '',
    ],
    f10: '많이 오가는 방', f10s: '진한 막대 = 그 방에서 나간 학생, 연한 막대 = 들어온 학생',
    out: '나감', in: '들어옴',
    i10: (top: string, n: number) => [`이번 쉬는 시간에 학생이 가장 많이 오가는 방은 ${top}이에요 (${n}명).`],
  },
  ja: {
    f7: '曜日・時限ごとに比べると', f7s: 'すべての休み時間を今の条件のまま計算した結果です。マスを押すとその休み時間に切り替わります',
    mEnc: 'すれ違い', mMove: '移動する生徒', mLast: '全員到着',
    times: (n: number) => `${n}回`, people: (n: number) => `${n}人`, now: 'いま',
    loading: '25の休み時間を計算中…',
    i7: (top: WeekRow, low: WeekRow, cur: WeekRow | undefined, rank: number, n: number) => [
      `すれ違いがいちばん多い休み時間は${top.label_ja}（${top.encounters}回、移動${top.moving}人）です。`,
      `いちばん少ないのは${low.label_ja}（${low.encounters}回）です。`,
      cur ? `いま見ている${cur.label_ja}は${n}個中${rank}番目に多くすれ違います。` : '',
    ],
    f8: '階ごとに見ると', f8s: '棒 = その階で起きたすれ違い。横の数 = その階を通った生徒の数',
    pass: (n: number) => `${n}人が通過`,
    i8: (top: string, n: number, share: number, quiet: string) => [
      `すれ違いの${share}%が${top}で起きました（${n}回）。`, quiet ? `${quiet}は静かでした。` : '',
    ],
    f9: '学年ごとに見ると', f9s: '移動した生徒、かかった時間、歩いた距離、そしてどの学年同士がすれ違ったか',
    grade: (g: string) => `${g}年`, hMove: '移動する生徒', hTime: '平均所要時間', hDist: '平均距離', hEnc: 'すれ違い',
    sec: (s: number) => `${Math.round(s)}秒`, m: (x: number) => `${Math.round(x)}m`,
    i9: (far: string, d: number, pair: string, n: number) => [
      `いちばん遠くまで歩く学年は${far}です（平均${Math.round(d)}m）。`,
      pair ? `いちばんよくすれ違う組み合わせは${pair}です（${n}回）。` : '',
    ],
    f10: 'よく行き来する部屋', f10s: '濃い棒 = その部屋から出た生徒、うすい棒 = 入った生徒',
    out: '出た', in: '入った',
    i10: (top: string, n: number) => [`この休み時間に生徒がいちばん多く行き来する部屋は${top}です（${n}人）。`],
  },
};

type WMetric = 'encounters' | 'moving' | 'last_arrival';

export function ReportMore({ r, label, start }: { r: SimResult; label: string; start: number }) {
  const t = useT();
  const L = useLayout();
  const { lang, easy, sample, breakId, setBreak, loading } = useStore();
  const T = TXT[lang];
  const encs = encountersOf(r);

  // 7) 요일·교시 표: 조건이 바뀌면 다시 받는다
  const [week, setWeek] = useState<WeekRow[] | null>(null);
  const [wm, setWm] = useState<WMetric>('encounters');
  const req = sample?.breaks?.length ? easyRequest(easy, sample.stairs) : null;
  const reqKey = JSON.stringify(req);
  useEffect(() => {
    if (!req) return;
    let alive = true;
    setWeek(null);
    api.week(req).then(w => { if (alive) setWeek(w.breaks); }).catch(() => { if (alive) setWeek([]); });
    return () => { alive = false; };
  }, [reqKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const d = useMemo(() => {
    if (!L) return null;
    const grade = (name: string) => (/^\d+-/.test(name) ? name.split('-')[0] : '');
    // 8) 층
    const floors = L.floors;
    const encF = new Map<number, number>(), passF = new Map<number, number>();
    for (const e of encs) { const c = r.building.cells[e.cell_id]; if (c) encF.set(c[2], (encF.get(c[2]) || 0) + 1); }
    for (const g of r.groups) for (const f of new Set(g.path.map(id => L.node.get(id)?.floor).filter((x): x is number => x != null))) passF.set(f, (passF.get(f) || 0) + g.size);
    // 9) 학년
    const gs = [...new Set(r.groups.map(g => grade(g.name)).filter(Boolean))].sort();
    const gRows = gs.map(G => {
      const mine = r.groups.filter(g => grade(g.name) === G), n = mine.reduce((a, g) => a + g.size, 0) || 1;
      return { G, move: mine.reduce((a, g) => a + g.size, 0),
        time: mine.reduce((a, g) => a + (g.arrival - g.dep) * g.size, 0) / n,
        dist: mine.reduce((a, g) => a + g.length * g.size, 0) / n,
        enc: encs.filter(e => grade(e.group_a) === G || grade(e.group_b) === G).length };
    });
    const gp = new Map<string, number>();
    for (const e of encs) { const a = grade(e.group_a), b = grade(e.group_b); if (!a || !b) continue; const k = [a, b].sort().join('|'); gp.set(k, (gp.get(k) || 0) + 1); }
    // 10) 방
    const rooms = new Map<string, { out: number; in: number }>();
    for (const g of r.groups) {
      const o = rooms.get(g.origin) || { out: 0, in: 0 }; o.out += g.size; rooms.set(g.origin, o);
      const i = rooms.get(g.dest) || { out: 0, in: 0 }; i.in += g.size; rooms.set(g.dest, i);
    }
    const topRooms = [...rooms].map(([id, v]) => ({ id, ...v, tot: v.out + v.in })).sort((a, b) => b.tot - a.tot).slice(0, 10);
    return { floors, encF, passF, gs, gRows, gp, topRooms };
  }, [r, L, encs]);

  if (!L || !d) return null;
  let n = start;

  // 7) 표 그리기
  const days = week ? [...new Set(week.map(w => w.day))] : [];
  const afters = week ? [...new Set(week.map(w => w.after))].sort((a, b) => a - b) : [];
  const wv = (w: WeekRow) => w[wm];
  const wmax = week?.length ? Math.max(1, ...week.map(wv)) : 1;
  const byEnc = week ? [...week].sort((a, b) => b.encounters - a.encounters) : [];
  const cur = week?.find(w => w.id === breakId);
  const fmtW = (w: WeekRow) => (wm === 'last_arrival' ? fmtTime(w.last_arrival) : wm === 'moving' ? T.people(w.moving) : T.times(w.encounters));

  // 8)
  const encTot = Math.max(1, [...d.encF.values()].reduce((a, b) => a + b, 0)), encMax = Math.max(1, ...d.encF.values());
  const fTop = [...d.encF].sort((a, b) => b[1] - a[1])[0];
  const quiet = d.floors.filter(f => d.passF.get(f) && !d.encF.get(f)).map(f => t.floor(f)).join(', ');

  // 9)
  const far = [...d.gRows].sort((a, b) => b.dist - a.dist)[0];
  const gpTop = [...d.gp].sort((a, b) => b[1] - a[1])[0];
  const gpName = (k: string) => k.split('|').map(T.grade).join(lang === 'ja' ? 'と' : '–');
  const gpMax = Math.max(1, ...d.gp.values());

  // 10)
  const rMax = Math.max(1, ...d.topRooms.map(x => x.tot));
  const nodeName = (id: string) => { const nd = L.node.get(id); return nd ? nodeLabel(nd, lang) : id; };

  return (
    <>
      {sample?.breaks?.length ? (
        <Figure n={n++} title={T.f7} sub={T.f7s} label={label}
          interp={week?.length ? T.i7(byEnc[0], byEnc[byEnc.length - 1], cur, cur ? byEnc.findIndex(w => w.id === cur.id) + 1 : 0, byEnc.length) : []}
          tools={<div className="fig-tools"><div className="chips" role="group">
            {([['encounters', T.mEnc], ['moving', T.mMove], ['last_arrival', T.mLast]] as [WMetric, string][]).map(([k, l]) =>
              <button key={k} aria-pressed={wm === k} onClick={() => setWm(k)}>{l}</button>)}
          </div></div>}>
          {!week ? <p className="muted">{T.loading}</p> : (
            <div className="wk-wrap">
              <table className="wk">
                <thead><tr><th />{days.map(dd => <th key={dd} scope="col">{t.dayName[dd as keyof typeof t.dayName]}</th>)}</tr></thead>
                <tbody>{afters.map(a => (
                  <tr key={a}><th scope="row">{t.brkAfter(a)}</th>
                    {days.map(dd => {
                      const w = week.find(x => x.day === dd && x.after === a);
                      if (!w) return <td key={dd} />;
                      const v = wv(w) / wmax, on = w.id === breakId;
                      return <td key={dd}><button className={`wk-cell${on ? ' on' : ''}`} disabled={loading}
                        style={{ background: greens(v), color: v > 0.55 ? '#fff' : 'var(--ink)' }}
                        onClick={() => !on && setBreak(w.id)} title={lang === 'ja' ? w.label_ja : w.label}>
                        <b>{fmtW(w)}</b>{on && <em>{T.now}</em>}
                      </button></td>;
                    })}
                  </tr>))}
                </tbody>
              </table>
            </div>)}
        </Figure>
      ) : null}

      <Figure n={n++} title={T.f8} sub={T.f8s} label={label}
        interp={fTop ? T.i8(t.floor(fTop[0]), fTop[1], Math.round((fTop[1] / encTot) * 100), quiet) : []}>
        <div className="hbars">
          {[...d.floors].reverse().map(f => (
            <div className="hrow" key={f}><span>{t.floor(f)}</span>
              <div className="bar"><i className="mt" style={{ width: `${((d.encF.get(f) || 0) / encMax) * 100}%` }} /></div>
              <b>{T.times(d.encF.get(f) || 0)} <small>{T.pass(d.passF.get(f) || 0)}</small></b></div>
          ))}
        </div>
      </Figure>

      {d.gRows.length > 0 && (
        <Figure n={n++} title={T.f9} sub={T.f9s} label={label}
          interp={far ? T.i9(T.grade(far.G), far.dist, gpTop ? gpName(gpTop[0]) : '', gpTop ? gpTop[1] : 0) : []}>
          <div className="grade-wrap">
            <table className="tbl">
              <thead><tr><th /><th>{T.hMove}</th><th>{T.hTime}</th><th>{T.hDist}</th><th>{T.hEnc}</th></tr></thead>
              <tbody>{d.gRows.map(g => (
                <tr key={g.G}><th scope="row">{T.grade(g.G)}</th><td>{T.people(g.move)}</td><td>{T.sec(g.time)}</td><td>{T.m(g.dist)}</td><td>{T.times(g.enc)}</td></tr>))}
              </tbody>
            </table>
            <table className="gmx" aria-label={T.hEnc}>
              <thead><tr><th />{d.gs.map(G => <th key={G}>{T.grade(G)}</th>)}</tr></thead>
              <tbody>{d.gs.map(A => (
                <tr key={A}><th scope="row">{T.grade(A)}</th>
                  {d.gs.map(B => { const v = d.gp.get([A, B].sort().join('|')) || 0;
                    return <td key={B} style={{ background: v ? greens(v / gpMax) : '#f6f8f7', color: v / gpMax > 0.55 ? '#fff' : 'var(--ink)' }}>{v}</td>; })}
                </tr>))}
              </tbody>
            </table>
          </div>
        </Figure>
      )}

      <Figure n={n++} title={T.f10} sub={T.f10s} label={label}
        interp={d.topRooms[0] ? T.i10(nodeName(d.topRooms[0].id), d.topRooms[0].tot) : []}>
        <div className="hbars">
          {d.topRooms.map(x => (
            <div className="hrow" key={x.id}><span>{nodeName(x.id)}</span>
              <div className="bar dual">
                <i className="out" style={{ width: `${(x.out / rMax) * 100}%` }} title={`${T.out} ${x.out}`} />
                <i className="in" style={{ width: `${(x.in / rMax) * 100}%` }} title={`${T.in} ${x.in}`} />
              </div>
              <b>{T.people(x.tot)} <small>{T.out} {x.out} · {T.in} {x.in}</small></b></div>
          ))}
        </div>
      </Figure>
    </>
  );
}
