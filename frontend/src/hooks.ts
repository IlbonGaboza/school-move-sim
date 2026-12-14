import { useMemo } from 'react';
import { DICT } from './i18n';
import { makeLayout } from './lib/geometry';
import { useStore } from './store';

export const useT = () => DICT[useStore(s => s.lang)];

export function useLayout() {
  const result = useStore(s => s.result);
  return useMemo(() => (result ? makeLayout(result) : null), [result]);
}
