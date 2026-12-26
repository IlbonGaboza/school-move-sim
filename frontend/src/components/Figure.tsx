// 리포트 그림 틀: 번호·제목·설명 → 그림 → '자료 해석'
import type { ReactNode } from 'react';

// 행렬 칸: 칠판 초록 한 가지 색의 진하기 (적음 → 많음)
export const greens = (v: number) => `rgb(${Math.round(232 - 201 * v)},${Math.round(242 - 165 * v)},${Math.round(236 - 173 * v)})`;


export function Figure({ n, title, sub, children, interp, label, tools }: { n: number; title: string; sub: string; children: ReactNode; interp: string[]; label: string; tools?: ReactNode }) {
  return (
    <figure className="fig">
      <div className="fig-head">
        <div><h3><i>{n}</i>{title}</h3><p>{sub}</p></div>
        {tools}
      </div>
      <div className="fig-body">{children}</div>
      <figcaption className="fig-interp">
        <b>{label}</b>
        <ul>{interp.filter(Boolean).map(s => <li key={s}>{s}</li>)}</ul>
      </figcaption>
    </figure>
  );
}
