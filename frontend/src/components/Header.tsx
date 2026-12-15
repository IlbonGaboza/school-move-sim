import { useStore, type Page } from '../store';
import { useT } from '../hooks';
import { Logo } from './Icons';
import { homeText } from '../home/text';

/** 머리글 한 줄: 로고 · 화면 고르기(시뮬레이션 / 분석 리포트 / 해결책 실험) · 언어. 한 화면에는 한 기능만 보인다. */
export function Header() {
  const t = useT();
  const { lang, mode, setLang, setMode, page, setPage, result, finished } = useStore();
  const pages: [Page, string][] = mode === 'research'
    ? [['play', t.navPlay], ['report', t.navReport], ['exp', t.navExp], ['research', t.navResearch]]
    : [['play', t.navPlay], ['report', t.navReport], ['exp', t.navExp]];
  return (
    <header className="hdr">
      <div className="hdr-in">
        {/* 로고를 누르면 홈 화면 */}
        <button className="brand" onClick={() => setPage('home')} aria-label={homeText[lang].home} aria-current={page === 'home' ? 'page' : undefined}>
          <Logo />
          <h1 title={t.sub}>{t.title}</h1>
        </button>
        {result && (
          <nav className="nav" aria-label={t.navLabel}>
            {pages.map(([k, l], i) => (
              <button key={k} aria-current={page === k ? 'page' : undefined} onClick={() => setPage(k)}
                className={k === 'report' && finished && page === 'play' ? 'ready' : ''}>
                <i>{i + 1}</i>{l}
              </button>
            ))}
          </nav>
        )}
        <div className="hdr-ctl">
          {mode === 'research' && (
            <span className="research-badge">
              {t.research}
              <button onClick={() => setMode('easy')}>{t.backToEasy}</button>
            </span>
          )}
          {/* 언어 이름은 그 언어 자체로 쓴다: 한국어 · 日本語 (어느 화면에서든 같음) */}
          <div className="seg" role="group" aria-label={t.langLabel}>
            <button lang="ko" aria-pressed={lang === 'ko'} onClick={() => setLang('ko')}>{t.langKo}</button>
            <button lang="ja" aria-pressed={lang === 'ja'} onClick={() => setLang('ja')}>{t.langJa}</button>
          </div>
        </div>
      </div>
      <div className="hills" aria-hidden="true" />
    </header>
  );
}

/** 해결책 실험 화면 맨 아래의 작은 연구자 보기 입구. 일반 학생이 눈에 띄어 눌러 보지 않도록 조용하게 둔다. */
export function Footer() {
  const t = useT();
  const { mode, setMode } = useStore();
  if (mode === 'research') return null;
  return (
    <footer className="foot">
      <span>{t.footNote}</span>
      <button className="foot-link" onClick={() => setMode('research')}>{t.researchEntry}</button>
    </footer>
  );
}
