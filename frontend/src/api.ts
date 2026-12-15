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

export interface RunBody { data?: InputData | null; config?: Record<string, any>; scenario?: Scenario; scenario_name?: string }

let samplePromise: Promise<Sample> | null = null;

export const api = {
  // 예시 데이터는 바뀌지 않으니 한 번만 받아 같이 쓴다 (실패하면 다음에 다시 시도)
  sample: () => (samplePromise ??= call<Sample>('/api/sample').catch(e => { samplePromise = null; throw e; })),
  validate: (data: InputData) => call<{ ok: boolean; issues: Issue[] }>('/api/validate', data),
  simulate: (body: RunBody) => call<SimResult>('/api/simulate', { ...body, data: body.data ?? undefined }),
  async exportZip(body: RunBody): Promise<Blob> {
    const res = await fetch('/api/export', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, data: body.data ?? undefined }),
    });
    if (!res.ok) throw new ApiError(`HTTP ${res.status}`);
    return res.blob();
  },
};
