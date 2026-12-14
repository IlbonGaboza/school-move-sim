import type { SimResult } from '../types';

export function createScene(canvas: HTMLCanvasElement, context: WebGL2RenderingContext, result: SimResult): {
  draw(seconds: number): void;
  setFloor(value: number | null | 'exterior' | 'shop' | 'square'): void;
  dispose(): void;
};
