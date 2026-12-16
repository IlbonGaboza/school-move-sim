import { encountersOf, useStore } from '../store';
import { useT } from '../hooks';
import { Pause, Play, Restart } from './Icons';
import { fmtTime } from '../lib/geometry';

export function Timeline() {
  const t = useT();
  const s = useStore();
  const r = s.result;
  if (!r) return null;
  const D = r.time.duration || 1, encs = encountersOf(r);
  const onTrack = (ev: React.PointerEvent<HTMLDivElement>) => {
    const box = ev.currentTarget.getBoundingClientRect();
    s.seek(((ev.clientX - box.left) / box.width) * D);
  };
  return (
    <div className="tl">
      <div className="tl-ctl">
        <button className="btn pri playbtn" onClick={() => (s.playing ? s.pause() : s.play())}>{s.playing ? <Pause /> : <Play />}{s.playing ? t.pause : t.play}</button>
        <button className="btn" onClick={s.restart}><Restart />{t.restart}</button>
        <label className="inline">{t.speed}
          <select className="btn" value={s.speed} onChange={e => s.setSpeed(+e.target.value)}>
            {[1, 2, 4, 8, 16].map(v => <option key={v} value={v}>×{v}</option>)}
          </select>
        </label>
        <label className="inline chk"><input type="checkbox" checked={s.autoPause} onChange={e => s.setAutoPause(e.target.checked)} />{t.autoPause}</label>
      </div>
      <div className="track" onPointerDown={onTrack} role="slider" aria-label="time" aria-valuemin={0} aria-valuemax={D}
        aria-valuenow={Math.round(s.time)} tabIndex={0}
        onKeyDown={e => { if (e.key === 'ArrowRight') s.seek(s.time + 5); if (e.key === 'ArrowLeft') s.seek(s.time - 5); }}>
        <div className="track-fill" style={{ width: `${(s.time / D) * 100}%` }} />
        {encs.map(e => (
          <button key={e.encounter_id} className={`mark${e.time_start <= s.time ? ' past' : ''}${s.focus === e.encounter_id ? ' on' : ''}`}
            style={{ left: `${(e.time_start / D) * 100}%` }} title={`${fmtTime(e.time_start)} ${e.group_a}·${e.group_b}`}
            onPointerDown={ev => { ev.stopPropagation(); s.focusEncounter(e); }} />
        ))}
      </div>
    </div>
  );
}
