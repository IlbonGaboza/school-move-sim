import { useEffect, useMemo, useState } from 'react';
import { DICT } from './i18n';
import { makeLayout } from './lib/geometry';
import { useStore } from './store';

export const useT = () => DICT[useStore(s => s.lang)];

/** 2D 지도 배치. 좁은 화면(휴대폰)에서는 층을 나란히 놓으면 너무 작아지니 위아래로 쌓는다 */
export function useLayout() {
  const result = useStore(s => s.result);
  const [narrow, setNarrow] = useState(() => window.innerWidth < 700);
  useEffect(() => { const f = () => setNarrow(window.innerWidth < 700); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return useMemo(() => (result ? makeLayout(result, narrow ? 'stack' : 'auto') : null), [result, narrow]);
}
