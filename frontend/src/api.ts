import type { InputData, Issue, Sample, Scenario, SimResult } from './types';

export class ApiError extends Error {
  constructor(message: string, public issues: Issue[] = []) { super(message); }
}

async function call<T>(path: string, body?: unknown): Promise<T> {
  const res = await fetch(path, body === undefined ? undefined : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  if (!res.ok) {
    let detail: any = null;
    try { detail = (await res.json()).detail; } catch { /* 본문 없음 */ }
    if (detail && typeof detail === 'object') throw new ApiError(detail.message || String(res.status), detail.issues || []);
    throw new ApiError(typeof detail === 'string' ? detail : `HTTP ${res.status}`);
  }
  return res.json();
}

export interface WeekRow { id: string; day: string; after: number; label: string; label_ja: string; moving: number; encounters: number; people_met: number; last_arrival: number; avg_travel: number; peak_groups: number; busiest_floor: number | null }
export interface RunBody { data?: InputData | null; config?: Record<string, any>; scenario?: Scenario; scenario_name?: string }

let samplePromise: Promise<Sample> | null = null;

/** 한 반을 계산용으로 여러 무리로 나눴더라도(class_id) 화면·리포트에서는 반 이름 하나로 보인다 */
function byClass(r: SimResult): SimResult {
  const name = new Map(r.groups.map(g => [g.id, g.cls || g.id]));
  for (const g of r.groups) g.name = name.get(g.id)!;
  for (const list of [...Object.values(r.encounters), ...Object.values(r.events)] as { group_a: string; group_b: string }[][])
    for (const e of list) { e.group_a = name.get(e.group_a) ?? e.group_a; e.group_b = name.get(e.group_b) ?? e.group_b; }
  return r;
}

export const api = {
  // 예시 데이터는 바뀌지 않으니 한 번만 받아 같이 쓴다 (실패하면 다음에 다시 시도)
  sample: () => (samplePromise ??= call<Sample>('/api/sample').catch(e => { samplePromise = null; throw e; })),
  /** 모든 쉬는 시간을 같은 조건으로 돌린 요약 (시간표가 있는 학교) */
  week: (body: { scenario?: Scenario; config?: Record<string, any> }) => call<{ breaks: WeekRow[] }>('/api/week', body),
  validate: (data: InputData) => call<{ ok: boolean; issues: Issue[] }>('/api/validate', data),
  simulate: (body: RunBody) => call<SimResult>('/api/simulate', { ...body, data: body.data ?? undefined }).then(byClass),
  async exportZip(body: RunBody): Promise<Blob> {
    const res = await fetch('/api/export', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, data: body.data ?? undefined }),
    });
    if (!res.ok) throw new ApiError(`HTTP ${res.status}`);
    return res.blob();
  },
};
