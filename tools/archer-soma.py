"""Extract named motion tracks from a finished RGB MoCap GEM-X take. Needs NumPy."""
from pathlib import Path
import hashlib
import sys
import json
import numpy as np

source = Path(sys.argv[1])
art = Path(__file__).resolve().parents[1] / 'art'
role = sys.argv[2] if len(sys.argv) > 2 else 'archer'
take = json.loads((art / 'mocap' / 'takes.json').read_text(encoding='utf8'))['takes'][role]
out = art / 'archer' / 'comparison' if role == 'archer' else art / 'mocap' / role
job = json.loads((source / 'project.json').read_text(encoding='utf8'))
if (job['fps'] != 30 or abs(job['start']-take['start']) > .001 or abs(job['end']-take['end']) > .001
        or job['camera'] != 'static'):
    raise ValueError('Unexpected trim, camera or framerate')
digest = hashlib.sha256((out / 'Flow.mp4').read_bytes()).hexdigest()
original = Path(job['source']['path'])
if original.is_file() and hashlib.sha256(original.read_bytes()).hexdigest() != digest:
    raise ValueError('Capture and source video do not match')
with np.load(source / 'soma-rig.npz', allow_pickle=False) as rig:
    names = rig['names'].tolist()
    parents = rig['parents'].tolist()
pose = np.load(source / 'soma-world.npy', allow_pickle=False)
if pose.shape != (job["frames"], 77, 4, 4) or not np.isfinite(pose).all():
    raise ValueError("Expected the Native77 take")
tracks = {key: np.round(pose[:, index, :3, 3].astype(float), 5).tolist()
          for index, key in enumerate(names)}
clip = {'sourceSHA256': digest, 'start':job['start'], 'end':job['end'],
        'model': 'RGB MoCap / GEM-X Native77', 'fps': 30, 'space': 'world Y-up metres',
        'names': names, 'parents': parents, 'tracks': tracks}
(out / 'native77.json').write_text(json.dumps(clip, separators=(',', ':')), encoding='utf8')
print(len(pose), 'frames', len(names), 'joints')
