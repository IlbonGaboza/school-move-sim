import { useStore } from '../store';
import { useT } from '../hooks';
import { Logo } from './Icons';

export function Header() {
  const t = useT();
  const { lang, mode, setLang, setMode } = useStore();
  return (
    <header className="hdr">
      <div className="wrap hdr-in">
        <div className="brand">
          <Logo />
          <div><h1>{t.title}</h1><p>{t.sub}</p></div>
        </div>
        <div className="hdr-ctl">
          {mode === 'research' && (
            <span className="research-badge">
              {t.research}
              <button onClick={() => setMode('easy')}>{t.backToEasy}</button>
            </span>
          )}
          {/* 언어 이름은 지금 화면의 언어로 쓴다: 한국어 화면이면 "한국어·일본어", 일본어 화면이면 "韓国語·日本語" */}
          <div className="seg" role="group" aria-label={t.langLabel}>
            <button lang={lang} aria-pressed={lang === 'ko'} onClick={() => setLang('ko')}>{t.langKo}</button>
            <button lang={lang} aria-pressed={lang === 'ja'} onClick={() => setLang('ja')}>{t.langJa}</button>
          </div>
        </div>
      </div>
      <div className="hills" aria-hidden="true" />
    </header>
  );
}

/** 페이지 맨 아래의 작은 연구자 보기 입구. 일반 학생이 눈에 띄어 눌러 보지 않도록 조용하게 둔다. */
export function Footer() {
  const t = useT();
  const { mode, setMode } = useStore();
  if (mode === 'research') return null;
  return (
    <footer className="wrap foot">
      <span>{t.footNote}</span>
      <button className="foot-link" onClick={() => { setMode('research'); window.scrollTo({ top: 0 }); }}>{t.researchEntry}</button>
    </footer>
  );
}
