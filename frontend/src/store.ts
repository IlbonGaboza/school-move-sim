// 앱 상태를 한 곳에서 관리한다. 2D·3D 화면은 모두 같은 time 을 읽는다 (각자 타이머를 두지 않는다).
import { create } from 'zustand';
import { api, ApiError } from './api';
import type { Lang } from './i18n';
import type { Encounter, InputData, Issue, MergeMode, Sample, Scenario, SimResult } from './types';

export type Mode = 'easy' | 'research';
export type View = '2d' | '3d';
export type Page = 'home' | 'play' | 'report' | 'exp' | 'research';
export interface EasyChoice {
  speed: 'slow' | 'normal' | 'fast'; dep: 'plan' | 'same' | 'rush' | 'last' | 'split'; stairs: string; meet: MergeMode;
  /** 반 인원 */ size: 'less' | 'normal' | 'more'; /** 쉬는 시간 길이(분) */ brk: '5' | '10' | '15';
}
// stairs: 막을 계단 하나 ('none' = 모두 사용)
export const EASY0: EasyChoice = { speed: 'normal', dep: 'plan', stairs: 'none', meet: 'proximity', size: 'normal', brk: '10' };
/** 예전에 저장한 실험(항목이 적은 것)도 지금 기본값으로 채워 쓴다 */
export const fillChoice = (c?: Partial<EasyChoice> | null): EasyChoice => ({ ...EASY0, ...(c || {}) });
/** 답 카드를 누르면 그 장소를 3D·2D 에서 파란 불빛으로 표시한다 */
export interface Spot { cell?: string; node?: string; at: number }

const HOLD_MS = 1800;   // 만남 순간에 멈춰 있는 시간
const load = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* 저장 불가 환경 */ } };

export function easyRequest(c: EasyChoice, stairs: { key: string }[]) {
  const scenario: Scenario = {
    speed_factor: { slow: 0.75, normal: 1, fast: 1.25 }[c.speed],
    departure: c.dep,
    ...(c.dep === 'split' ? { split: { early: 0.4, middle: 0.4, late: 0.2 }, break_seconds: 600 } : {}),
    closed_stairs: c.stairs === 'none' || !stairs.some(s => s.key === c.stairs) ? [] : [c.stairs],
    ...(c.size !== 'normal' ? { size_factor: c.size === 'less' ? 0.8 : 1.2 } : {}),
    // 쉬는 시간 길이: 마지막 무리가 나서는 시각 = 쉬는 시간 - 2분 (10분이면 원래 계획 그대로)
    ...(c.brk !== '10' ? { window_seconds: Number(c.brk) * 60 - 120 } : {}),
  };
  return { scenario, config: { merge_mode: c.meet, merge_time_tolerance_seconds: 2 } };
}

interface State {
  lang: Lang; mode: Mode; view: View; setView(v: View): void;
  page: Page; prevPage: Page; setPage(p: Page): void; seen(p: Page): void;
  spot: Spot | null; showSpot(s: Omit<Spot, 'at'> | null): void;
  sample: Sample | null; data: InputData | null; config: Record<string, any>;
  easy: EasyChoice; base: SimResult | null; result: SimResult | null;
  loading: boolean; error: string | null; issues: Issue[];
  time: number; playing: boolean; speed: number; autoPause: boolean; holdUntil: number; focus: string | null; finished: boolean;
  selectedGroup: string | null;
  /** 보기 설정 (다시 계산하지 않음): 학생 색, 방 이름 */
  colorBy: 'class' | 'grade'; roomNames: 'all' | 'used' | 'off';
  setDisplay(p: Partial<{ colorBy: 'class' | 'grade'; roomNames: 'all' | 'used' | 'off' }>): void;
  setLang(l: Lang): void; setMode(m: Mode): void;
  init(): Promise<void>;
  runEasy(c: EasyChoice): Promise<void>;
  /** 시나리오: 반별 이동 계획(groups.csv 행)을 바꿔서 돌린다. null = 원래 계획 */
  plan: Record<string, string | number>[] | null; runPlan(rows: Record<string, string | number>[] | null, c?: EasyChoice): Promise<void>;
  /** 고른 쉬는 시간 (시간표가 있는 학교). 반 계획의 기준이 된다 */
  breakId: string | null; setBreak(id: string, plan?: Record<string, string | number>[] | null, c?: EasyChoice): Promise<void>;
  origGroups(): Record<string, string | number>[];
  runResearch(opts?: { data?: InputData | null; config?: Record<string, any> }): Promise<void>;
  play(): void; pause(): void; restart(): void; seek(t: number): void; setSpeed(s: number): void; setAutoPause(v: boolean): void;
  tick(ms: number, now: number): void;
  selectGroup(id: string | null): void; focusEncounter(e: Encounter): void;
}

export const encountersOf = (r: SimResult | null): Encounter[] => (r ? r.encounters[r.run.config.merge_mode as MergeMode] || [] : []);

export const useStore = create<State>((set, get) => ({
  lang: (load('sms-lang') as Lang) === 'ja' ? 'ja' : 'ko',
  mode: load('sms-mode') === 'research' ? 'research' : 'easy',
  view: (load('sms-view') as View) || 'auto' as unknown as View,
  setView(v) { save('sms-view', v); set({ view: v }); },
  // 한 페이지를 스크롤로 내려가며 본다: setPage 는 그 구역으로 스크롤, page 는 지금 보이는 구역
  // 홈은 스크롤로 읽는 설명 페이지, 시뮬레이션·리포트·실험은 버튼으로 넘어가는 옆 페이지
  page: 'home', prevPage: 'home',
  setPage(p) {
    const cur = get().page;
    // 이미 그 페이지에 있으면(예: 홈에서 로고) 맨 위로 부드럽게 올라간다
    if (cur === p) { window.scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); return; }
    set({ page: p, prevPage: cur });
    window.scrollTo({ top: 0 });
    // 시뮬레이션 페이지에 처음 들어오면 재생 시작
    if (p === 'play') { const st = get(); if (!st.playing && st.time === 0 && st.result) setTimeout(() => get().play(), 350); }
  },
  seen(p) { if (get().page !== p) set({ page: p }); },
  spot: null, showSpot(s) { set({ spot: s ? { ...s, at: performance.now() } : null }); },
  sample: null, data: null, config: {}, easy: EASY0, base: null, result: null, plan: null, breakId: null,
  loading: false, error: null, issues: [],
  time: 0, playing: false, speed: 4, autoPause: true, holdUntil: 0, focus: null, finished: false,
  selectedGroup: null,
  colorBy: load('sms-color') === 'grade' ? 'grade' : 'class',
  roomNames: (['all', 'used', 'off'] as const).find(v => v === load('sms-rooms')) ?? 'all',
  setDisplay(p) {
    if (p.colorBy) save('sms-color', p.colorBy);
    if (p.roomNames) save('sms-rooms', p.roomNames);
    set(p);
  },

  setLang(l) { save('sms-lang', l); document.documentElement.lang = l; set({ lang: l }); },
  setMode(m) { save('sms-mode', m); set({ mode: m }); setTimeout(() => get().setPage(m === 'research' ? 'research' : 'play'), 50); },

  async init() {
    if (get().loading || get().result) return;   // 이미 불러왔거나 불러오는 중이면 다시 받지 않는다
    set({ loading: true, error: null });
    try {
      const sample = await api.sample();
      set({ sample, breakId: sample.break_default ?? null });
      const base = await api.simulate(easyRequest(EASY0, sample.stairs));
      set({ base, result: base, loading: false, time: 0, finished: false });
      // 홈 화면에서는 기다렸다가 '시뮬레이션 시작하기'를 누르면 처음부터 재생
      // 자동 재생은 시뮬레이션 구역이 화면에 들어올 때 (App 의 관찰자)
    } catch (e) { set({ loading: false, error: (e as Error).message }); }
  },

  async runPlan(rows, c) { set({ plan: rows }); await get().runEasy(c ?? get().easy); },

  origGroups() {
    const { sample, breakId } = get();
    return (sample?.breaks?.find(b => b.id === breakId)?.groups ?? sample?.groups ?? []) as Record<string, string | number>[];
  },

  async setBreak(id, plan = null, c) {
    const { sample } = get();
    if (!sample) return;
    set({ breakId: id, plan, loading: true, error: null, playing: false });
    try {
      // 쉬는 시간이 바뀌면 비교 기준(처음 조건)도 그 쉬는 시간으로 다시 계산
      const data = { nodes: sample.nodes, edges: sample.edges, floors: sample.floors, groups: get().origGroups() } as unknown as InputData;
      const base = await api.simulate({ ...easyRequest(EASY0, sample.stairs), data });
      set({ base });
    } catch (e) { set({ loading: false, error: (e as Error).message }); return; }
    await get().runEasy(c ?? get().easy);
  },

  async runEasy(c0) {
    const c = fillChoice(c0);
    const { sample, plan, breakId } = get();
    // 연구자가 넣은 데이터가 우선, 아니면 학교 데이터에 고른 쉬는 시간·바뀐 반 계획을 끼워 넣는다
    const groups = plan ?? (breakId && breakId !== sample?.break_default ? get().origGroups() : null);
    const data = get().data ?? (groups && sample ? { nodes: sample.nodes, edges: sample.edges, floors: sample.floors, groups } as unknown as InputData : undefined);
    set({ easy: c, loading: true, error: null, playing: false });
    try {
      const result = await api.simulate({ ...easyRequest(c, get().result?.building.stairs || sample?.stairs || []), data });
      set({ result, loading: false, time: 0, finished: false, focus: null, holdUntil: 0 });
      setTimeout(() => get().play(), 400);
    } catch (e) { set({ loading: false, error: (e as Error).message }); }
  },

  async runResearch(opts = {}) {
    const data = opts.data !== undefined ? opts.data : get().data;
    const config = opts.config ?? get().config;
    set({ loading: true, error: null, issues: [], playing: false, data, config });
    try {
      const result = await api.simulate({ data, config, scenario_name: 'research' });
      // 데이터가 바뀌면 쉬운 보기의 비교 기준도 새 데이터로 다시 만든다
      const base = opts.data !== undefined ? await api.simulate({ ...easyRequest(EASY0, result.building.stairs), data }) : get().base;
      set({ result, base, loading: false, time: 0, finished: false, focus: null, easy: EASY0 });
    } catch (e) {
      set({ loading: false, error: (e as Error).message, issues: e instanceof ApiError ? e.issues : [] });
    }
  },

  play() { const { finished } = get(); set({ playing: true, ...(finished ? { time: 0, finished: false } : {}) }); },
  pause() { set({ playing: false, holdUntil: 0 }); },
  restart() { set({ time: 0, finished: false, focus: null, holdUntil: 0, playing: true }); },
  seek(t) { const r = get().result; if (!r) return; set({ time: Math.max(0, Math.min(r.time.duration, t)), finished: false, holdUntil: 0 }); },
  setSpeed(s) { set({ speed: s }); },
  setAutoPause(v) { set({ autoPause: v }); },

  tick(ms, now) {
    const s = get(); const r = s.result;
    if (!s.playing || !r) return;
    if (s.holdUntil > now) return;
    if (s.holdUntil) set({ holdUntil: 0 });
    const t0 = s.time, t1 = Math.min(r.time.duration, t0 + (ms / 1000) * s.speed);
    // 아무도 움직이지 않는 구간(예: 쉬는 시간 중간)은 다음 출발 직전으로 건너뛴다
    const step = Math.floor(t0 / r.time.dt + 1e-9);
    if (!(r.frames[step] || []).length) {
      const next = Math.min(...r.groups.map(g => g.dep).filter(d => d > t0 + 1));
      if (Number.isFinite(next) && next - t0 > 3) { set({ time: Math.max(t0, next - 1) }); return; }
    }
    if (s.autoPause) {
      const hit = encountersOf(r).find(e => e.time_start > t0 && e.time_start <= t1);
      if (hit) { set({ time: hit.time_start, holdUntil: now + HOLD_MS, focus: hit.encounter_id }); return; }
    }
    const last = encountersOf(r).filter(e => e.time_start <= t1).at(-1);
    const keepFocus = last && t1 - last.time_end < 2 ? last.encounter_id : null;
    if (t1 >= r.time.duration) set({ time: t1, playing: false, finished: true, focus: null });
    else set({ time: t1, focus: keepFocus });
  },

  selectGroup(id) { set({ selectedGroup: get().selectedGroup === id ? null : id }); },
  focusEncounter(e) { set({ time: e.time_start, focus: e.encounter_id, playing: false, finished: false }); },
}));
