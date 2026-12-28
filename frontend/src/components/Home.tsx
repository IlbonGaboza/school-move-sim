// 홈 화면: 프로젝트 설명 → 시작하게 된 계기 → 시뮬레이션 속 학교 → 사용법(캡처 + 화살표 애니메이션) → 시작하기
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../store';
import { homeText } from '../home/text';
import guide from '../home/guide.json';
import { Clock, Spark, Stairs } from './Icons';

type Box = [number, number, number, number];
const ORDER = ['brk', 'view', 'modes', 'cards', 'opts', 'play', 'tabs'] as const;
// 설명 말풍선을 상자에서 얼마나 떨어뜨릴지 (화면 % 기준)
const OFF: Record<string, [number, number]> = { brk: [10, 16], view: [-20, 13], modes: [-24, -16], cards: [-30, 6], opts: [-30, 10], play: [8, -20], tabs: [-14, 17] };

/** 스크롤 사용법: 왼쪽 캡처는 화면에 붙어 있고, 오른쪽 설명을 스크롤하면 그 단계의 버튼에 상자와 화살표가 그려진다 */
function Guide({ lang }: { lang: 'ko' | 'ja' }) {
  const h = homeText[lang], boxes = (guide as unknown as Record<string, Record<string, Box>>)[lang];
  const [i, setI] = useState(0);
  const list = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const io = new IntersectionObserver(es => {
      for (const e of es) if (e.isIntersecting) setI(Number((e.target as HTMLElement).dataset.i));
    }, { rootMargin: '-40% 0px -55% 0px' });
    list.current?.querySelectorAll('li').forEach(li => io.observe(li));
    return () => io.disconnect();
  }, []);
  const key = ORDER[i], [x, y, w, bh] = (boxes as Record<string, number[] | undefined>)[key] ?? [0, 0, 0, 0];   // 캡처에 없는 단계여도 홈이 멈추지 않게
  const cx = x + w / 2, cy = y + bh / 2, [dx, dy] = OFF[key];
  const lx = Math.max(6, Math.min(80, cx + dx)), ly = Math.max(6, Math.min(90, cy + dy));
  const tx = Math.max(x, Math.min(x + w, lx)), ty = Math.max(y, Math.min(y + bh, ly));
  return (
    <div className="guide">
      <div className="shot-wrap">
        <div className="shot">
          <img src={`${import.meta.env.BASE_URL}home/sim-${lang}.webp`} alt="" width={1440} height={860} loading="lazy" />
          <div className="shot-dim" style={{ clipPath: `polygon(0 0,100% 0,100% 100%,0 100%,0 0,${x}% ${y}%,${x}% ${y + bh}%,${x + w}% ${y + bh}%,${x + w}% ${y}%,${x}% ${y}%)` }} />
          <div key={key + 'b'} className="shot-box" style={{ left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${bh}%` }} />
          <svg className="shot-arrow" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            <defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 10 5 0 10z" fill="#e0524a" /></marker></defs>
            <path key={key} d={`M${lx} ${ly} Q ${(lx + tx) / 2} ${Math.min(ly, ty) - 4} ${tx} ${ty}`} pathLength={1} markerEnd="url(#ah)" />
          </svg>
          <div key={key + 'c'} className="shot-callout" style={{ left: `${lx}%`, top: `${ly}%` }}>
            <i>{i + 1}</i><b>{h.steps[key][0]}</b>
          </div>
        </div>
      </div>
      <ol className="steps" ref={list}>
        {ORDER.map((k, n) => (
          <li key={k} data-i={n} className={n === i ? 'on' : ''}>
            <i>{n + 1}</i><b>{h.steps[k][0]}</b><p>{h.steps[k][1]}</p>
          </li>
        ))}
      </ol>
    </div>
  );
}

export function Home() {
  const { lang, result, setPage, restart } = useStore();
  const h = homeText[lang];
  const guideRef = useRef<HTMLDivElement>(null);
  const start = () => { restart(); setPage('play'); };
  const st = useMemo(() => {
    if (!result) return null;
    const n = result.building.nodes;
    return {
      floors: new Set(n.map(x => x.floor)).size,
      rooms: n.filter(x => x.type !== 'corridor' && x.type !== 'stairs' && !x.id.startsWith('X')).length,   // '기타 공간'은 빼고
      stairs: result.building.stairs.length,
      groups: new Set(result.groups.map(g => g.name)).size,   // 나눠 출발하는 무리가 아니라 반 수
      people: result.groups.reduce((a, g) => a + g.size, 0),
    };
  }, [result]);
  return (
    <div className="home">
      <div className="hero"><div className="hero-in">
        <div>
          <h2 className="hero-title">{h.title.split('\n').map((l, k) => <span key={k}>{l}</span>)}</h2>
          <p className="hero-lead">{h.lead}</p>
          <div className="hero-btns">
            <button className="btn pri big" onClick={start}>{h.start}</button>
            <button className="btn big" onClick={() => guideRef.current?.scrollIntoView({ behavior: 'smooth' })}>{h.howto}</button>
          </div>
        </div>
        <figure className="hero-art">
          <img src={`${import.meta.env.BASE_URL}home/sim-${lang}.webp`} alt="" width={1440} height={860} />
          <figcaption>{h.kicker}</figcaption>
        </figure>
      </div></div>

      <div className="home-sec wrap">
        <h3>{h.whyTitle}</h3>
        <div className="why">
          {h.why.map(([a, b], k) => (
            <div key={a} className="why-item"><span className={`why-ic w${k}`}>{[<Stairs key="s" />, <Spark key="p" />, <Clock key="c" />][k]}</span><b>{a}</b><p>{b}</p></div>
          ))}
        </div>
        <p className="muted small">{h.project}</p>
      </div>

      <div className="home-sec wrap">
        <h3>{h.schoolTitle}</h3>
        <div className="school">
          <div>
            <p>{h.schoolLead}</p>
            <ul>{h.schoolParts.map(p => <li key={p}>{p}</li>)}</ul>
          </div>
          {st && (
            <ul className="plates" aria-label={h.schoolTitle}>
              {(Object.keys(h.stats) as (keyof typeof h.stats)[]).map(k => (
                <li key={k}><b>{st[k]}</b><span>{h.stats[k]}</span></li>
              ))}
            </ul>
          )}
        </div>
      </div>

      <div className="home-sec wrap" ref={guideRef}>
        <h3>{h.guideTitle}</h3>
        <Guide lang={lang} />
      </div>

      <div className="bridge wrap">
        <b>{h.ctaTitle}</b>
        <button className="btn pri big" onClick={start}>{h.start}</button>
      </div>
    </div>
  );
}
