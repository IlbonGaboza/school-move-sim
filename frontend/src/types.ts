// FastAPI /api/simulate 응답 모양 (server/app.py 와 맞춘다)
export type MergeMode = 'overlap' | 'proximity';

export interface NodeInfo { id: string; floor: number; type: string; label: string; label_ja: string; x: number; y: number; /** 방 폭·깊이(m), 데이터에 있을 때만 */ w?: number; d?: number }
export interface EdgeInfo { id: string; a: string; b: string; length: number; n: number }
export interface StairSide { key: string; label: string; label_ja: string; node_ids: string[] }
export interface GroupInfo {
  id: string; origin: string; dest: string; dep: number; size: number; speed: number;
  path: string[]; length: number; arrival: number; tie_count: number;
  /** 같은 반 표시 (데이터의 class_id) */ cls?: string;
  /** 화면에 보이는 이름: 반 이름(cls), 없으면 그룹 id */ name: string;
}
export interface CellEvent {
  event_id: string; mode: MergeMode; cell_id: string; edge_id: string; floor: number; x: number; y: number;
  group_a: string; group_b: string; time_start: number; time_end: number; overlap_seconds: number; gap_seconds: number; people: number;
}
export interface Encounter {
  encounter_id: string; group_a: string; group_b: string; time_start: number; time_end: number;
  cell_id: string; cells: string[]; people: number;
}
export interface Issue { level: 'error' | 'warning' | 'info'; code: string; ref: string; message: string }
export type Frame = [number, string, string, number][];

export interface SimResult {
  run: { scenario: string; scenario_params: Scenario; config: Record<string, any>; model_version: string; warnings: string[]; issues: Issue[] };
  building: {
    floors: Record<string, string | number>[]; nodes: NodeInfo[]; edges: EdgeInfo[];
    cells: Record<string, [string, number, number, number, number]>; stairs: StairSide[];
  };
  groups: GroupInfo[];
  time: { dt: number; steps: number; duration: number };
  frames: Frame[];
  candidates_at: string[][];
  events: Record<MergeMode, CellEvent[]>;
  encounters: Record<MergeMode, Encounter[]>;
  cell_summary: Record<string, any>[];
  cell_peaks: Record<string, [number, number, number]>; // [최대 인원, 시각, 그때 같이 있던 반 수]
}

export interface Scenario {
  speed_factor?: number;
  departure?: 'plan' | 'same' | 'split' | 'rush' | 'last';
  size_factor?: number;
  window_seconds?: number;
  split?: { early: number; middle: number; late: number };
  break_seconds?: number;
  closed_stairs?: string[];
}

export interface InputData { nodes: Record<string, string>[]; edges: Record<string, string>[]; groups: Record<string, string>[]; floors?: Record<string, string>[] }

/** 시간표에서 계산한 쉬는 시간 하나 (예: 수 5→6교시) */
export interface BreakInfo { id: string; day: string; after: number; label: string; label_ja: string; moving: number; groups: Record<string, string | number>[] }
export interface Sample extends InputData { config: Record<string, any>; stairs: StairSide[]; model_version: string; breaks?: BreakInfo[]; break_default?: string }
