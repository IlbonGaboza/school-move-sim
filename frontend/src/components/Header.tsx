import { useStore } from '../store';
import { useT } from '../hooks';

export function Header() {
  const t = useT();
  const { lang, mode, setLang, setMode } = useStore();
  return (
    <header className="hdr">
      <div className="wrap hdr-in">
        <div>
          <h1>{t.title}</h1>
          <p>{t.sub}</p>
        </div>
        <div className="hdr-ctl">
          <div className="seg" role="group" aria-label="mode">
            <button aria-pressed={mode === 'easy'} onClick={() => setMode('easy')}>{t.easy}</button>
            <button aria-pressed={mode === 'research'} onClick={() => setMode('research')}>{t.research}</button>
          </div>
          <div className="seg" role="group" aria-label="language">
            <button aria-pressed={lang === 'ko'} onClick={() => setLang('ko')}>한국어</button>
            <button aria-pressed={lang === 'ja'} onClick={() => setLang('ja')}>日本語</button>
          </div>
        </div>
      </div>
      <div className="dots" aria-hidden="true"><i /><i /><i /></div>
    </header>
  );
}
