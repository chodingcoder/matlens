"""Writes test/fixtures/scipy-rotations.json: rotations computed by SciPy, an independent
implementation, for the tests to compare against.  Run:  python scripts/make-scipy-fixture.py
Needs numpy and scipy. The fixture is committed, so the tests themselves do not need Python."""
import json, math, os, sys
import numpy as np
import scipy
from scipy.spatial.transform import Rotation as R

rng = np.random.default_rng(20261222)
orders = ['XYZ', 'XZY', 'YXZ', 'YZX', 'ZXY', 'ZYX']
cases = []
for n in range(48):
    a = rng.uniform(-math.pi, math.pi)
    b = rng.uniform(-math.pi / 2 + 0.02, math.pi / 2 - 0.02)
    c = rng.uniform(-math.pi, math.pi)
    for order in orders:
        # upper-case letters are SciPy's "intrinsic" rotations: about the body's X, then its new Y, then its new Z
        r = R.from_euler(order, [a, b, c])
        back = r.as_euler(order)
        cases.append({
            'order': order,
            'angles': [a, b, c],
            'matrix': r.as_matrix().reshape(9).tolist(),      # row order, multiplies column vectors
            'quat': r.as_quat().tolist(),                     # x, y, z, w
            'euler_back': back.tolist(),
            'rotvec': r.as_rotvec().tolist(),                 # axis * angle
        })
out = {
    'made_with': {'scipy': scipy.__version__, 'numpy': np.__version__},
    'note': 'matrix is row order and multiplies column vectors; quat is x, y, z, w; order letters are intrinsic (R = R1 R2 R3)',
    'cases': cases,
}
path = os.path.join(os.path.dirname(__file__), '..', 'test', 'fixtures', 'scipy-rotations.json')
with open(path, 'w', encoding='utf-8', newline='\n') as f:
    json.dump(out, f, separators=(',', ':'))
print('wrote', len(cases), 'cases with scipy', scipy.__version__)
