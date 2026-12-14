import type { InputData, SimResult } from '../types';

export function isKagaku(result: SimResult) {
  const ids = new Set(result.building.nodes.map(n => n.id));
  return ['SH0-1', 'SH5-1', 'NH0-1', 'GYM-2', 'MID-1', 'MID-3'].every(id => ids.has('KST-' + id));
}

const south = [
  ['관리실|主事室', '기획실|経営企画室', '', '교장실|校長室', '소회의실|小会議室', ''],
  ['도서실|図書室', '교무실|職員室', '방송실|放送室', '시청각실|視聴覚室', '진로실|進路相談室', '회의실|大会議室'],
  ...[1, 2, 3].map(grade => Array.from({ length: 6 }, (_, i) => `${grade}-${i + 1} 교실|${grade}-${i + 1} 教室`)),
  ['음악실|音楽室', '미술실|美術室']
];
const north = [
  ['기계공장|機械工場', '재료시험|材料試験室', '로봇제어|ロボット制御室', '공업계측|工業計測室', '프로그래밍|プログラミング室', '유체실|流体・原動機室'],
  ['전기실|電気工作室', 'CAD실|CAD室', '제도실|製図室', '기기제어|制御機器室', '응용계측|応用計測室', '세미나실|ゼミ室'],
  ['화학분석|化学分析室', '재료화학|材料化学室', '환경분석|環境分析室', '기기분석|機器分析室', '화학제조|化学製造室', '생물화학|バイオ化学室'],
  ['정보기술|情報技術室', '컴퓨터실|パソコン室', '정보디자인|情報デザイン室', '편집실|レイアウト室', '어학실|CALL教室', '세미나실|ゼミ室']
];

export const shopId = 'KST-PAN-1';

export function kagakuData(lunch = false): InputData {
  const data: InputData = { nodes: [], edges: [], groups: [], floors: [] };
  const positions = new Map<string, number[]>();
  function link(a: string, b: string) {
    const [x, y, f] = positions.get(a)!;
    const [u, v, g] = positions.get(b)!;
    data.edges.push({ from_node: a, to_node: b, length: String(Math.hypot(x - u, y - v, (f - g) * 8)),
      accessible: '1', length_is_assumed: '1' });
  }
  for (let f = 1; f <= south.length; f++) {
    const floor = String(f);
    data.floors!.push({ floor_id: floor, name_ko: f + '층', name_ja: f + '階',
      height_m: String((f - 1) * 4), height_is_assumed: '1' });
    function node(key: string, x: number, y: number, name = '복도|廊下', type = 'corridor') {
      const id = 'KST-' + key + '-' + floor;
      const [label, label_ja] = name.split('|');
      data.nodes.push({ node_id: id, floor, node_type: type, label, label_ja, x: String(x), y: String(y) });
      positions.set(id, [x, y, f]);
      return id;
    }
    function row(key: string, y: number, names: string[]) {
      const hall: string[] = [];
      for (let i = 0; i < 6; i++) {
        const x = i * 10;
        hall.push(node(key + 'H' + i, x, y));
        if (i) link(hall[i - 1], hall[i]);
        const room = names[i];
        if (room) link(hall[i], node(key + i, x, y + (y ? 6 : -6), room,
          room.includes('교실') ? 'classroom' : 'special'));
      }
      return hall;
    }
    const main = row('S', 0, south[f - 1]);
    const mid = node('MID', 40, 11);
    const end = node('END', 40, 22);
    link(main[4], mid);
    link(mid, end);
    if (f <= north.length) link(end, row('N', 32, north[f - 1])[4]);
    if (f === 1) {
      const shop = node('PAN', 42, 11, '매점|パン販売', 'special');
      link(mid, shop);
      link(mid, node('SS', 50, 16, '사이언스 스퀘어|サイエンススクエア', 'special'));
      link(main[5], node('NURSE', 50, 6, '보건실|保健室', 'special'));
    }
    if (f === 3) {
      link(main[0], node('LOCK1', 0, 5, '사물함실|ロッカー室', 'special'));
      link(main[2], node('LOUNGE', 20, 5, '휴게실|談話室', 'special'));
      link(main[3], node('LOCK2', 30, 5, '사물함실|ロッカー室', 'special'));
      link(mid, node('COUNCIL', 34, 10, '학생회실|生徒会室', 'special'));
    }
    if (f === 5) {
      link(mid, node('BIO', 50, 11, '생물실|生物実験室', 'special'));
      link(end, node('CHEM', 50, 22, '화학실|化学実験室', 'special'));
      link(end, node('PHYS', 30, 22, '물리실|物理実験室', 'special'));
    }
    if (f === 2) link(mid, node('GYM', 70, 11, '체육관|体育館', 'special'));
    for (const [key, x, y, anchor] of [
      ['D', 10, 5, main[1]], ['E', 56, 0, main[5]], ['C', 36, 22, end]
    ] as const) {
      const stair = node(key, x, y, `${f}층 ${key} 계단|${f}階 ${key}階段`, 'stairs');
      link(anchor, stair);
      if (f > 1) link('KST-' + key + '-' + (f - 1), stair);
    }
  }
  const trips = [
    ['S0-3', 'N1-2'], ['S1-3', 'GYM-2'], ['S2-3', 'BIO-5'], ['S5-3', 'S0-2'],
    ['S0-4', 'SS-1'], ['S3-4', 'N2-3'], ['S4-4', 'CHEM-5'], ['S5-4', 'S0-6'],
    ['S1-5', 'N1-2'], ['S3-5', 'GYM-2'], ['S4-5', 'N2-1'], ['S5-5', 'S1-6']
  ];
  data.groups = trips.map(([a, b], i) => ({ group_id: 'G' + String(i + 1).padStart(2, '0'),
    origin_node: 'KST-' + a, destination_node: lunch ? shopId : 'KST-' + b, departure_time: String((i % 4) * 3),
    group_size: String(lunch ? 3 + i % 4 : 24 + i % 6), speed: '' }));
  return data;
}
