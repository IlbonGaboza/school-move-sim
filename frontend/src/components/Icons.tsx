// 작은 선 아이콘 모음 (외부 아이콘 폰트 없이)
type P = { size?: number };
const S = ({ size = 18, children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const Bell = (p: P) => <S {...p}><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" /><path d="M10 20a2 2 0 0 0 4 0" /></S>;
export const Clock = (p: P) => <S {...p}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></S>;
export const Spark = (p: P) => <S {...p}><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18" /></S>;
export const Shoe = (p: P) => <S {...p}><path d="M3 16.5h16.5a1.5 1.5 0 0 0 0-3c-2.5 0-4-1-5.5-3l-1.5-2-3 1.5-2.5-2L3 9z" /><path d="M3 19.5h18" /></S>;
export const Door = (p: P) => <S {...p}><path d="M6 20V4h9l3 2v14" /><path d="M4 20h16M12 12h.01" /></S>;
export const Stairs = (p: P) => <S {...p}><path d="M3 20h5v-4h4v-4h4V8h5" /><path d="M3 20h18" /></S>;
export const Meet = (p: P) => <S {...p}><circle cx="8" cy="8" r="3" /><circle cx="16" cy="8" r="3" /><path d="M3 19c.5-3 2.5-5 5-5s4.5 2 5 5M11 19c.5-3 2.5-5 5-5s4.5 2 5 5" /></S>;
export const Trophy = (p: P) => <S {...p}><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M10 17h4" /></S>;
export const Play = (p: P) => <S {...p}><path d="M8 5.5v13l10-6.5z" fill="currentColor" /></S>;
export const Pause = (p: P) => <S {...p}><path d="M8 5v14M16 5v14" strokeWidth={3} /></S>;
export const Restart = (p: P) => <S {...p}><path d="M4.5 12a7.5 7.5 0 1 0 2.2-5.3" /><path d="M4 4v4h4" /></S>;

/** 로고: 종(쉬는 시간) 안에 걸어가는 작은 사람들 */
export const Logo = ({ size = 44 }: P) => (
  <svg width={size} height={size} viewBox="0 0 48 48" aria-hidden="true">
    <rect x="2" y="2" width="44" height="44" rx="9" fill="#ffc94a" />
    <path d="M14 31V23a10 10 0 0 1 20 0v8l2.5 3h-25z" fill="#fff" stroke="#23253a" strokeWidth="2" strokeLinejoin="round" />
    <path d="M21 37a3 3 0 0 0 6 0" fill="none" stroke="#23253a" strokeWidth="2" strokeLinecap="round" />
    <circle cx="19.5" cy="24.5" r="2.4" fill="#3d7bff" /><circle cx="24" cy="22.5" r="2.4" fill="#ff6f61" /><circle cx="28.5" cy="24.5" r="2.4" fill="#3cc9a6" />
    <path d="M17 29.5h14" stroke="#23253a" strokeWidth="1.6" strokeLinecap="round" opacity=".35" />
  </svg>
);
