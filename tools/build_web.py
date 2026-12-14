"""web/index.src.html 에 엔진과 예시 데이터를 넣어 web/index.html 을 만든다."""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
d = root / 'python/school_move_sim/data'
raw = {k: (d / f'{k}.csv').read_text(encoding='utf-8') for k in ('nodes', 'edges', 'groups')}
cfg = json.loads((d / 'config.json').read_text(encoding='utf-8'))
sample = json.dumps({'config': cfg, 'raw': raw}, ensure_ascii=False).replace('<', '\\u003c')
sample_js = f"const SAMPLE = {sample};\nfor (const k of ['nodes','edges','groups']) SAMPLE[k] = SchoolSim.parseCSV(SAMPLE.raw[k]);"
src = (root / 'web/index.src.html').read_text(encoding='utf-8')
eng = (root / 'web/sim-engine.js').read_text(encoding='utf-8')
(root / 'web/index.html').write_text(src.replace('/*ENGINE*/', eng).replace('/*SAMPLE*/', sample_js), encoding='utf-8')
print('built web/index.html')
