import { useEffect, useRef, useState, type MutableRefObject } from 'react';
import { useLayout, useT } from '../hooks';
import { encountersOf, useStore } from '../store';
import { placeName } from '../lib/geometry';

import { isKagaku, shopId } from '../lib/kagaku';

type Level = number | null | 'exterior' | 'shop' | 'square';

interface Props {
  draw: MutableRefObject<((seconds: number) => void) | null>;
  setView: (view: 'fallback') => void;
}

export function BuildingView({ draw, setView }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [floor, setFloor] = useState<Level>(null);
  const changeFloor = useRef<((value: Level) => void) | null>(null);
  const t = useT(), layout = useLayout();
  const { result, lang, focus, time, pause, seek } = useStore();
  const hit = encountersOf(result).find(e => e.encounter_id === focus && time >= e.time_start && time < e.time_end + 2);

  useEffect(() => {
    const el = canvas.current;
    if (!el || !result) return;
    setFloor(null);
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const mobile = matchMedia('(pointer: coarse)').matches;
    const gl = mobile && (navigator.hardwareConcurrency <= 4 || (memory && memory <= 2))
      ? null : el.getContext('webgl2', { antialias: true, alpha: true, failIfMajorPerformanceCaveat: mobile });
    if (!gl) { setView('fallback'); return; }
    let active = true;
    let scene: ReturnType<typeof import('./scene').createScene> | undefined;
    const fallback = () => { if (active) setView('fallback'); };
    el.addEventListener('webglcontextlost', fallback);
    import('./scene').then(({ createScene }) => {
      if (!active) return;
      scene = createScene(el, gl, result);
      changeFloor.current = scene.setFloor;
      draw.current = scene.draw;
    }).catch(error => { console.error(error); fallback(); });
    return () => {
      active = false;
      changeFloor.current = null;
      draw.current = null;
      el.removeEventListener('webglcontextlost', fallback);
      scene?.dispose();
    };
  }, [result, draw, setView]);

  const shop = result && isKagaku(result) && result.building.nodes.some(n => n.id === shopId);
  const visitors = shop ? result.groups.filter(g => g.dest === shopId) : [];
  const arrived = visitors.reduce((sum, g) => sum + (g.arrival <= time ? g.size : 0), 0);
  function select(level: Level) {
    if (!changeFloor.current) return;
    changeFloor.current(level);
    setFloor(level);
  }

  return <>
    {visitors.length > 0 && <div className="shop-stats">
      <span>{t.arrivals} <b>{arrived}</b> / {visitors.reduce((sum, g) => sum + g.size, 0)}</span>
      <button onClick={() => {
        pause();
        seek(Math.min(...visitors.map(g => g.arrival)) - 1.5);
        select('shop');
      }}>{t.firstArrival}</button>
    </div>}
    <div className="building">
    <canvas ref={canvas} aria-label={t.view3d} />
    <div className="levels">
      {shop && <button aria-pressed={floor === 'shop'} onClick={() => select('shop')}>{t.shop}</button>}
      {shop && <button aria-pressed={floor === 'square'} onClick={() => select('square')}>{t.square}</button>}
      {['exterior' as const, null, ...(layout?.floors ?? [])].map(f =>
        <button key={f ?? 'all'} aria-pressed={floor === f} onClick={() => select(f)}>{f === 'exterior' ? t.exterior : f === null ? t.section : t.floor(f)}</button>)}
    </div>
    <small>{t.orbit}</small>
    {floor !== 'shop' && floor !== 'square' && hit && layout && result && <strong>{t.bubble(placeName(result, layout, hit.cell_id, t, lang), hit.group_a, hit.group_b, hit.people)}</strong>}
  </div></>;
}
