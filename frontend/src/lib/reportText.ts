// 분석 리포트의 그림 제목과 '자료 해석' 문장. 숫자는 결과에서 계산해 끼워 넣는다 (단정 대신 관찰 + 가능한 대책).
import { josa, type Lang } from '../i18n';
const last = (xs: string[]) => xs[xs.length - 1] || '';

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
const pct = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export interface ReportFacts {
  movers: number; groups: number; encs: number;
  peakPlace?: { name: string; n: number; time: number };
  topPlaces: [string, number][];
  meetFloor?: { floor: string; n: number };
  movingPeak: { n: number; t: number }; endTime: number; earlyEnc: number; earlyWindow: number;
  /** 엇갈림이 가장 많이 생긴 1분 (분 단위 시작, 그 1분 동안 횟수) */ encMinute?: { m: number; n: number };
  stairs: { label: string; n: number }[];
  /** walk = 그 반 학생이 실제로 걸은 시간(가장 오래 걸린 무리), dur = 첫 출발부터 마지막 도착까지 */
  travel: { id: string; route: string; dur: number; dep: number; walk?: number }[];
  pairs: { a: string; b: string; n: number; people: number }[];
}

export const reportText = {
  ko: {
    summary: (f: ReportFacts) => `${f.groups}개 반 ${f.movers}명이 이동했고 엇갈림은 ${f.encs}번 생겼어요.` +
      (f.peakPlace ? ` 가장 붐빈 순간은 ${fmt(f.peakPlace.time)}, ${f.peakPlace.name}에 ${f.peakPlace.n}명이 함께 있었어요.` : ''),
    interp: '자료 해석',
    f1: '어디가 붐볐나', f1s: '층별 평면도 위에 색으로 표시. 지표와 층을 바꿔 볼 수 있어요.',
    f2: '언제 몰렸나', f2s: '시간에 따라 이동 중인 학생 수. 빨간 점은 엇갈림이 생긴 시각이에요.',
    f3: '많이 지나간 곳 TOP 10', f3s: '그 장소를 지나간 학생 수',
    f4: '계단은 고르게 쓰였나', f4s: '계단마다 지나간 학생 수와 전체에서 차지하는 비율',
    f5: '반별 이동 시간', f5s: '막대 = 출발부터 도착까지. 빨간 점 = 그 반이 엇갈린 시각',
    f6: '어느 반끼리 엇갈렸나', f6s: '칸이 진할수록 두 반이 자주 엇갈렸어요',
    i1: (f: ReportFacts) => [
      f.topPlaces[0] ? `가장 많이 지나간 곳은 ${f.topPlaces[0][0]}(${f.topPlaces[0][1]}명)이고, ${f.topPlaces.slice(1, 3).map(p => p[0]).join(', ')}${josa(last(f.topPlaces.slice(1, 3).map(p => p[0])), '가', '이')} 뒤를 이어요.` : '',
      f.meetFloor ? `엇갈림은 ${f.meetFloor.floor}에서 ${f.meetFloor.n}번으로 가장 많아요.` : '',
      '붉은 곳은 여러 반이 같은 길을 같은 때 쓰는 곳이에요. 출발을 나누거나 다른 계단으로 돌리면 줄어드는지 ③ 해결책 실험에서 확인해 보세요.',
    ],
    i2: (f: ReportFacts) => [
      `이동 중인 학생은 ${fmt(f.movingPeak.t)}에 ${f.movingPeak.n}명으로 가장 많아요.`,
      !f.encs ? '엇갈림은 생기지 않았어요.'
        : pct(f.earlyEnc, f.encs) >= 30 ? `엇갈림 ${f.encs}번 중 ${f.earlyEnc}번(${pct(f.earlyEnc, f.encs)}%)이 처음 ${f.earlyWindow}초 안에 생겨요. 종이 치자마자가 가장 위험한 시간이에요.`
        : f.encMinute ? `엇갈림은 ${f.encMinute.m}분~${f.encMinute.m + 1}분 사이에 가장 많이 생겨요(${f.encMinute.n}번). 학생들이 나눠서 나가기 때문에 종이 치자마자보다 그때가 더 붐벼요.` : '',
      `마지막 반은 ${fmt(f.endTime)}에 도착해요.`,
    ],
    i3: (f: ReportFacts) => {
      const avg = f.topPlaces.reduce((a, p) => a + p[1], 0) / Math.max(1, f.topPlaces.length);
      return [
        f.topPlaces[0] ? `1위 ${f.topPlaces[0][0]}${josa(f.topPlaces[0][0], '는', '은')} TOP 10 평균(${Math.round(avg)}명)의 ${(f.topPlaces[0][1] / Math.max(1, avg)).toFixed(1)}배예요.` : '',
        '복도 끝·계단 입구처럼 여러 길이 모이는 곳이 위에 올라오는지 보세요. 그런 곳은 실제로도 막히기 쉬워요.',
      ];
    },
    i4: (f: ReportFacts) => {
      const tot = f.stairs.reduce((a, s) => a + s.n, 0), s = [...f.stairs].sort((a, b) => b.n - a.n), low = s.filter(x => x.n === 0);
      return [
        s[0] ? `${s[0].label}${josa(s[0].label, '가', '이')} 계단 이용의 ${pct(s[0].n, tot)}%(${s[0].n}명)를 맡아요.` : '',
        low.length ? `${low.map(x => x.label).join(', ')}${josa(last(low.map(x => x.label)), '는', '은')} 이번 이동에서 쓰이지 않았어요.` : s.length > 1 ? `가장 적게 쓰인 ${s[s.length - 1].label}${josa(s[s.length - 1].label, '는', '은')} ${s[s.length - 1].n}명이에요.` : '',
        '한 계단에 쏠릴수록 그 계단 입구에서 엇갈림이 늘어요. 쏠린 계단을 막아 보면 학생들이 어디로 옮겨 가는지 알 수 있어요.',
      ];
    },
    i5: (f: ReportFacts) => {
      const w = (x: ReportFacts['travel'][number]) => x.walk ?? x.dur;
      const s = [...f.travel].sort((a, b) => w(b) - w(a)), avg = f.travel.reduce((a, x) => a + w(x), 0) / Math.max(1, f.travel.length);
      return [
        s[0] ? `가장 오래 걷는 반은 ${s[0].id}(${s[0].route}), ${Math.round(w(s[0]))}초예요. 반마다 걷는 시간은 평균 ${Math.round(avg)}초예요.` : '',
        '이동 시간은 거리와 계단 수로 정해져요(지금 모델은 붐벼도 느려지지 않아요). 빨간 점이 많은 반은 오래 걷는 동안 다른 반과 길이 겹친 반이에요.',
      ];
    },
    i6: (f: ReportFacts) => [
      f.pairs[0] ? `가장 자주 엇갈린 짝은 ${f.pairs[0].a}–${f.pairs[0].b}예요. ${f.pairs[0].n}번 엇갈렸고 ${f.pairs[0].people}명이 관련돼요.` : '엇갈린 반이 없어요.',
      f.pairs.length ? `엇갈린 반 짝은 모두 ${f.pairs.length}쌍이에요. 같은 짝이 여러 번 나오면 두 반의 경로가 길게 겹친다는 뜻이에요.` : '',
    ],
    groupAxis: '반', timeAxis: '시간(초)', people: '명', share: '비율',
  },
  ja: {
    summary: (f: ReportFacts) => `${f.groups}クラス ${f.movers}人が移動し、すれ違いは${f.encs}回起きました。` +
      (f.peakPlace ? ` いちばん混んだのは${fmt(f.peakPlace.time)}、${f.peakPlace.name}に${f.peakPlace.n}人がいました。` : ''),
    interp: 'データの読み取り',
    f1: 'どこが混んだか', f1s: '各階の平面図に色で表示。指標と階を切り替えられます。',
    f2: 'いつ集中したか', f2s: '時間ごとの移動中の生徒数。赤い点はすれ違いが起きた時刻です。',
    f3: 'よく通った場所 TOP 10', f3s: 'その場所を通った生徒数',
    f4: '階段は均等に使われたか', f4s: '階段ごとの通った生徒数と全体に占める割合',
    f5: 'クラスごとの移動時間', f5s: '棒 = 出発から到着まで。赤い点 = そのクラスがすれ違った時刻',
    f6: 'どのクラス同士がすれ違ったか', f6s: '濃いマスほど2クラスがよくすれ違いました',
    i1: (f: ReportFacts) => [
      f.topPlaces[0] ? `いちばん多く通ったのは${f.topPlaces[0][0]}（${f.topPlaces[0][1]}人）で、${f.topPlaces.slice(1, 3).map(p => p[0]).join('、')}が続きます。` : '',
      f.meetFloor ? `すれ違いは${f.meetFloor.floor}が${f.meetFloor.n}回でいちばん多いです。` : '',
      '赤い所は複数のクラスが同じ道を同じ時に使う場所です。出発を分けたり別の階段に回したりすると減るか、③ 解決策を試すで確かめてください。',
    ],
    i2: (f: ReportFacts) => [
      `移動中の生徒は${fmt(f.movingPeak.t)}に${f.movingPeak.n}人でいちばん多くなります。`,
      !f.encs ? 'すれ違いは起きませんでした。'
        : pct(f.earlyEnc, f.encs) >= 30 ? `すれ違い${f.encs}回のうち${f.earlyEnc}回（${pct(f.earlyEnc, f.encs)}%）が最初の${f.earlyWindow}秒以内に起きます。チャイム直後がいちばん危ない時間です。`
        : f.encMinute ? `すれ違いは${f.encMinute.m}分〜${f.encMinute.m + 1}分の間にいちばん多く起きます（${f.encMinute.n}回）。生徒がばらけて出るので、チャイム直後よりその時間のほうが混みます。` : '',
      `最後のクラスは${fmt(f.endTime)}に到着します。`,
    ],
    i3: (f: ReportFacts) => {
      const avg = f.topPlaces.reduce((a, p) => a + p[1], 0) / Math.max(1, f.topPlaces.length);
      return [
        f.topPlaces[0] ? `1位の${f.topPlaces[0][0]}は TOP 10 平均（${Math.round(avg)}人）の${(f.topPlaces[0][1] / Math.max(1, avg)).toFixed(1)}倍です。` : '',
        '廊下の端や階段の入口のように道が集まる所が上位に来ているか見てください。そうした所は実際にも詰まりやすい場所です。',
      ];
    },
    i4: (f: ReportFacts) => {
      const tot = f.stairs.reduce((a, s) => a + s.n, 0), s = [...f.stairs].sort((a, b) => b.n - a.n), low = s.filter(x => x.n === 0);
      return [
        s[0] ? `${s[0].label}が階段利用の${pct(s[0].n, tot)}%（${s[0].n}人）を担っています。` : '',
        low.length ? `${low.map(x => x.label).join('、')}は今回の移動では使われませんでした。` : s.length > 1 ? `いちばん使われなかった${s[s.length - 1].label}は${s[s.length - 1].n}人です。` : '',
        '1つの階段に偏るほど、その入口ですれ違いが増えます。偏った階段を閉じると生徒がどこへ移るか分かります。',
      ];
    },
    i5: (f: ReportFacts) => {
      const w = (x: ReportFacts['travel'][number]) => x.walk ?? x.dur;
      const s = [...f.travel].sort((a, b) => w(b) - w(a)), avg = f.travel.reduce((a, x) => a + w(x), 0) / Math.max(1, f.travel.length);
      return [
        s[0] ? `いちばん長く歩くクラスは${s[0].id}（${s[0].route}）で${Math.round(w(s[0]))}秒です。クラスごとの歩く時間は平均${Math.round(avg)}秒です。` : '',
        '移動時間は距離と階段の数で決まります（今のモデルでは混んでも遅くなりません）。赤い点が多いクラスは、長く歩く間に他のクラスと道が重なったクラスです。',
      ];
    },
    i6: (f: ReportFacts) => [
      f.pairs[0] ? `いちばんよくすれ違った組は${f.pairs[0].a}と${f.pairs[0].b}で${f.pairs[0].n}回、${f.pairs[0].people}人が関わります。` : 'すれ違ったクラスはありません。',
      f.pairs.length ? `すれ違ったクラスの組は全部で${f.pairs.length}組です。同じ組が何度も出るのは、2クラスの道が長く重なっているということです。` : '',
    ],
    groupAxis: 'クラス', timeAxis: '時間（秒）', people: '人', share: '割合',
  },
} satisfies Record<Lang, unknown>;
