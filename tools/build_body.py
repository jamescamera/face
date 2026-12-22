"""Bakes the lanky figure for the Body tab.

  python tools/build_body.py gnm_body.npz gnm_head.npz Face-Hair.glb body.bin

gnm_body.npz (v4) and gnm_head.npz (v3) are Google's GNM models (Apache-2.0),
from huggingface.co/google/gnm-v4 and gnm-v3. Make Face-Hair.glb with
tools/add_hair.cjs. The two models number the vertices of the head differently,
so the script first walks both meshes in step to pair them up. It then fits the
body to the portrait, lengthens the bones and cuts the clothes.
"""
import json, struct, sys
from collections import deque
import numpy as np
from scipy.spatial import cKDTree

body_file, head_file, face_file, out_file = sys.argv[1:5]
b, h = np.load(body_file), np.load(head_file)
ramp = lambda x: (lambda t: t * t * (3 - 2 * t))(np.clip(x, 0, 1))
unit = lambda v: v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)

# Bone lengths as a fraction of the average person, added to 1.
LANKY = {'elbow': .92, 'hand': .98, 'knee': 1.0, 'foot': 1.08, 'head': 1.10, 'neck': .10,
         'spine_1': .16, 'spine_2': .16, 'spine_3': .16, 'arm': -.18, 'finger': .38}
HEAD = 1.22  # The head stays large enough to recognise at full length.


def pair_heads():
  groups = list(b['vertex_group_names'])
  inside = b['vertex_groups'][groups.index('head')] > 0
  ids = np.where(inside)[0]
  project = np.random.default_rng(0).standard_normal((383 * 3, 24)).astype(np.float32)
  mark = lambda e: e.transpose(1, 0, 2).reshape(e.shape[1], -1)
  eh = mark(h['expression_basis'])
  far, near = cKDTree(mark(b['expression_basis'])[ids] @ project).query(eh @ project, k=2)
  size = np.linalg.norm(eh, axis=1)
  qh, qb = h['quads'], b['quads']
  qb = qb[inside[qb].all(1)]
  edges = lambda q: {(f[k], f[(k + 1) % 4]): (i, k) for i, f in enumerate(q.tolist()) for k in range(4)}
  mh, mb = edges(qh), edges(qb)
  out, done = np.full(len(eh), -1), np.zeros(len(qh), bool)
  for s in np.argsort(-size[qh].min(1)):
    if done[s] or size[qh[s]].min() < 1e-4 or (far[qh[s], 0] / (far[qh[s], 1] + 1e-12)).max() > .3:
      continue
    c = ids[near[qh[s], 0]].tolist()
    if (c[0], c[1]) not in mb:
      continue
    f, k = mb[c[0], c[1]]
    if [int(qb[f][(k + t) % 4]) for t in range(4)] != c:
      continue
    queue = deque([(s, 0, f, k)])
    while queue:
      i, ki, j, kj = queue.popleft()
      if done[i]:
        continue
      done[i] = True
      u = [int(qh[i][(ki + t) % 4]) for t in range(4)]
      v = [int(qb[j][(kj + t) % 4]) for t in range(4)]
      for x, y in zip(u, v):
        assert out[x] in (-1, y)
        out[x] = y
      for t in range(4):
        x, y = (u[(t + 1) % 4], u[t]), (v[(t + 1) % 4], v[t])
        if x in mh and y in mb and not done[mh[x][0]]:
          queue.append((*mh[x], *mb[y]))
  # Teeth and corneas never move with an expression, but keep their order.
  out[out < 0] = np.setdiff1d(ids, out)
  known = set(map(tuple, np.sort(b['triangles'], 1).tolist()))
  assert all(tuple(t) in known for t in np.sort(out[h['triangles']], 1).tolist())
  return out


pair = pair_heads()

# The portrait's vertices, with the splits along its UV seams undone.
raw = open(face_file, 'rb').read()
size = struct.unpack_from('<I', raw, 12)[0]
doc = json.loads(raw[20:20 + size])
acc = doc['accessors'][0]
view = doc['bufferViews'][acc['bufferView']]
split = np.frombuffer(raw, np.float32, acc['count'] * 3, 28 + size + view.get('byteOffset', 0) + acc.get('byteOffset', 0)).reshape(-1, 3)
key = np.c_[h['triangles'].reshape(-1), np.round(h['triangle_uvs'].reshape(-1, 2) * 1e5)]
source = h['triangles'].reshape(-1)[np.unique(key, axis=0, return_index=True)[1]]
assert len(source) == len(split)
P = np.zeros((len(pair), 3))
P[source] = split

# Alternate a rigid fit of the face with a fit of the body's shape to the neck.
names, joints = list(b['identity_names']), list(b['joint_names'])
T = b['template_vertex_positions'][pair].astype(float)
use = [i for i, n in enumerate(names) if n.startswith(('body', 'face')) or n in ('skel_head', 'skel_neck')]
basis = b['vertex_identity_basis'][use][:, pair].astype(float)
skin = b['vertex_groups'][list(b['vertex_group_names']).index('skin')] > 0
A = (basis * skin[pair][None, :, None]).reshape(len(use), -1)
top, fit = P[:, 1] > -.06, T.copy()
for _ in range(6):
  cx, cy = P[top].mean(0), fit[top].mean(0)
  u, _s, vt = np.linalg.svd((P[top] - cx).T @ (fit[top] - cy))
  rot = u @ np.diag([1, 1, np.sign(np.linalg.det(u @ vt))]) @ vt
  move = cy - cx @ rot
  Q = P @ rot + move
  y = ((Q - T) * skin[pair][:, None]).ravel()
  c = np.linalg.solve(A @ A.T + np.eye(len(use)) * 2e-4, A @ y)
  fit = T + np.tensordot(c, basis, 1)
print('Fits the portrait to %.2f mm (median).' % (1000 * np.median(np.linalg.norm(Q - fit, axis=1))))
shape = np.zeros(len(names))
shape[use] = c
tall = np.zeros(len(names))
for i, n in enumerate(names):
  if n.startswith('skel_'):
    j = n[5:]
    part = 'finger' if '_hand_' in j else j.split('_', 1)[1] if j.startswith(('left_', 'right_')) else j
    tall[i] = LANKY.get(part, 0)
grow = np.tensordot(tall, b['vertex_identity_basis'], 1)
V = b['template_vertex_positions'] + np.tensordot(shape, b['vertex_identity_basis'], 1)
low = np.full(len(V), -1.)
low[pair] = P[:, 1]
V[pair] += (Q - V[pair]) * ramp((P[:, 1] + .165) / .075)[:, None]
V += grow
J = b['template_joint_positions'] + np.tensordot(shape + tall, b['joint_identity_basis'], 1)
floor = V[:, 1].min()
V[:, 1] -= floor
J[:, 1] -= floor
at = {n: J[i] for i, n in enumerate(joints)}

# Helper joints only matter when a limb twists. Fold them into their owners.
W = np.zeros((len(V), len(joints)))
for k, owner in enumerate(b['deformation_rig/control_joint_indices']):
  W[:, owner] += b['deformation_rig/skinning_weights'][k]
# The head grows about its joint, the neck eases into it.
hw = W[:, joints.index('head')] + W[:, joints.index('left_eye')] + W[:, joints.index('right_eye')]
V = at['head'] + (V - at['head']) * (1 + (HEAD - 1) * np.where(low > -1, hw, 0))[:, None]
# A narrow chest and hips.
central = ramp((V[:, 1] - at['left_knee'][1]) / .4) * (low < -.1)
V[:, 0] *= 1 - .14 * central * np.clip(1 - 2 * sum(W[:, i] for i, n in enumerate(joints) if n.split('_', 1)[-1].startswith(('arm', 'elbow', 'hand'))), 0, 1)
print('He stands %.2f m tall.' % V[:, 1].max())

# --- Clothes ---------------------------------------------------------------
tri = b['triangles'][skin[b['triangles']].all(1)]
arm = {s: sum(W[:, i] for i, n in enumerate(joints) if n.startswith((s + '_arm', s + '_elbow', s + '_hand'))) for s in ('left', 'right')}
leg = {s: sum(W[:, i] for i, n in enumerate(joints) if n.startswith((s + '_leg', s + '_knee', s + '_foot', s + '_toe'))) for s in ('left', 'right')}


def along(p, a, m, e):
  """Distance down a two-part limb and the vector from its axis."""
  l1, l2 = np.linalg.norm(m - a), np.linalg.norm(e - m)
  d1, d2 = (m - a) / l1, (e - m) / l2
  t1, t2 = (p - a) @ d1, (p - m) @ d2
  k = ramp((t1 - l1) / .10 + .5)[:, None]
  first, second = a + np.outer(t1, d1), m + np.outer(t2, d2)
  return (t1 * (1 - k[:, 0]) + (l1 + t2) * k[:, 0]), p - (first * (1 - k) + second * k), l1 + l2, l1, unit(d1 + d2)


def smooth(p, triangles, amount, rounds):
  e = np.unique(np.sort(np.r_[triangles[:, :2], triangles[:, 1:], triangles[:, ::2]], 1), axis=0)
  n = np.bincount(e.ravel(), minlength=len(p)).clip(1)[:, None]
  for _ in range(rounds):
    s = np.zeros_like(p)
    np.add.at(s, e[:, 0], p[e[:, 1]])
    np.add.at(s, e[:, 1], p[e[:, 0]])
    p = p + (s / n - p) * amount[:, None]
  return p


def normals(p, triangles):
  n = np.zeros_like(p)
  f = np.cross(p[triangles[:, 1]] - p[triangles[:, 0]], p[triangles[:, 2]] - p[triangles[:, 0]])
  for k in range(3):
    np.add.at(n, triangles[:, k], f)
  return unit(n)


def circle(radial, axis):
  """Direction around a limb, so ribs can be drawn without a seam."""
  side = unit(np.cross(axis, [0, 0, 1.]))
  return np.c_[radial @ side, radial @ np.cross(side, axis)]


sides = {'left': 1, 'right': -1}
CUFF, HEM = .030, at['left_foot'][1] + .145
WAIST = at['hips'][1] - .075
parts = []


def cut(triangles, field, *columns):
  """Trims a mesh along the zero line of a field, keeping the positive side."""
  values = np.concatenate([np.asarray(c, float).reshape(len(field), -1) for c in columns], 1)
  extra, known, out = [], {}, []

  def edge(i, k):
    key = (min(i, k), max(i, k))
    if key not in known:
      f = field[key[0]] / (field[key[0]] - field[key[1]])
      known[key] = len(field) + len(extra)
      extra.append(values[key[0]] * (1 - f) + values[key[1]] * f)
    return known[key]

  above = field >= 0
  for tr in triangles.tolist():
    n = sum(above[i] for i in tr)
    if n == 3:
      out.append(tr)
    elif n:
      while above[tr[0]] != (n == 1) or above[tr[1]] == (n == 1) and above[tr[2]] == (n == 1) or above[tr[1]] != above[tr[2]]:
        tr = tr[1:] + tr[:1]
      a, p, q = tr
      if n == 1:
        out.append([a, edge(a, p), edge(a, q)])
      else:
        x, y = edge(a, p), edge(a, q)
        out += [[p, q, x], [q, y, x]]
  values = np.r_[values, np.array(extra).reshape(-1, values.shape[1])]
  split = np.cumsum([np.asarray(c).reshape(len(field), -1).shape[1] for c in columns])[:-1]
  return (np.array(out), *np.split(values, split, 1))


def shell(name, points, keep, cloth, rib, weights=W, triangles=tri, cuts=()):
  t = triangles[keep[triangles].all(1)]
  for k in range(len(cuts)):
    fields = np.stack(cuts, 1)
    t, points, cloth, rib, weights, fields = cut(t, fields[:, k], points, cloth, rib, weights, fields)
    cuts = list(fields.T)
  used = np.unique(t)
  index = np.full(len(points), -1)
  index[used] = np.arange(len(used))
  order = np.argsort(-weights[used], 1)[:, :4]
  w = np.take_along_axis(weights[used], order, 1)
  parts.append(dict(name=name, pos=points[used], tri=index[t], cloth=cloth[used], rib=unit(rib[used]),
                    joints=order, weights=w / w.sum(1, keepdims=True)))


# Longer bones stretch the bends too. Spread each bend over more cloth.
loose = smooth(W, tri, np.where(low > -.115, 0, .6), 14)

# Jumper: fill in the waist, hang the sleeves straight, then stand off the skin.
soft = np.where(low > -1, ramp((-.120 - low) / .03), 1.)
handed = np.zeros(len(V))
for s in sides:
  handed = np.maximum(handed, sum(W[:, i] for i, n in enumerate(joints) if n.startswith(s + '_hand')))
J1 = smooth(V, tri, .5 * soft * (1 - handed), 30)
rib = np.c_[V[:, 0], V[:, 2] - at['spine_2'][2]]
reach = np.full(len(V), -1.)
kind = np.zeros(len(V))
trunk = np.clip(1 - 1.6 * (arm['left'] + arm['right']), 0, 1)
angle = np.arctan2(J1[:, 0], J1[:, 2] - at['spine_2'][2])
radius = np.hypot(J1[:, 0], J1[:, 2] - at['spine_2'][2])
levels = np.linspace(WAIST - .03, at['left_arm'][1] - .10, 28)
bins = 40
table = np.zeros((bins, len(levels)))
torso = (trunk > .95) & (low < -.9)
for i in range(bins):
  near = np.abs(np.angle(np.exp(1j * (angle - (i / bins * 2 * np.pi - np.pi))))) < .16
  for k, y in enumerate(levels):
    pick = torso & near & (np.abs(J1[:, 1] - y) < .03)
    table[i, k] = radius[pick].mean() if pick.any() else 0
  known = table[i] > 0
  table[i] = np.interp(levels, levels[known], table[i][known])
  # The cloth spans hollows from the chest down to the hips.
  hull = [0]
  for k in range(1, len(levels)):
    while len(hull) > 1 and (table[i, hull[-1]] - table[i, hull[-2]]) * (levels[k] - levels[hull[-2]]) <= (table[i, k] - table[i, hull[-2]]) * (levels[hull[-1]] - levels[hull[-2]]):
      hull.pop()
    hull.append(k)
  table[i] = np.interp(levels, levels[hull], table[i][hull])
u = (angle + np.pi) / (2 * np.pi) * bins
v = np.clip((J1[:, 1] - levels[0]) / (levels[1] - levels[0]), 0, len(levels) - 1.001)
i0, k0 = np.floor(u).astype(int) % bins, np.floor(v).astype(int)
fu, fv = u - np.floor(u), v - k0
span = lambda i: table[i % bins, k0] * (1 - fv) + table[i % bins, k0 + 1] * fv
wide = span(i0) * (1 - fu) + span(i0 + 1) * fu
inside = trunk * ramp((levels[-1] + .06 - J1[:, 1]) / .12) * (low < -.9)
factor = 1 + inside * np.maximum(wide / radius.clip(.01) - 1, 0)
J1[:, 0] *= factor
J1[:, 2] = (J1[:, 2] - at['spine_2'][2]) * factor + at['spine_2'][2]
gather = 1 - .07 * ramp((WAIST + .055 - J1[:, 1]) / .02) * trunk
J1[:, 0] *= gather
J1[:, 2] = (J1[:, 2] - at['spine_2'][2]) * gather + at['spine_2'][2]
wave = lambda a, b2: np.sin(a * 41 + 2.1 * np.sin(b2 * 2)) * .5 + np.sin(a * 67 + b2 * 3) * .5
for s in sides:
  mine = arm[s] > .02
  t, r, total, first, axis = along(J1, at[s + '_arm'], at[s + '_elbow'], at[s + '_hand'])
  a = np.arctan2(*circle(r, axis).T)
  want = np.interp(t, [0, .12, first, total - .06, total - .045, total], [.060, .050, .040, .038, .031, .030])
  want = want * (1 + .05 * wave(t, a) * (t < total - .06))
  m = (ramp((t - .02) / .16) * ramp(arm[s] * 1.5 - .3))[:, None]
  J1 = np.where(mine[:, None], J1 + (unit(r) * want[:, None] - r) * m, J1)
  far = arm[s] > .5
  reach = np.where(far, t - (total - CUFF), reach)
  rib = np.where(far[:, None], circle(r, axis), rib)
  kind = np.where(far, 1., kind)
J1 += normals(J1, tri) * (.007 * soft + .0005)[:, None]
sheet = np.c_[reach, np.where(kind > 0, 9., J1[:, 1] - WAIST), low]
shell('jumper', J1, (reach < .035) & (sheet[:, 1] > -.06) & (low < -.110), sheet, rib,
      cuts=[-np.where(kind > 0, reach, -.1), np.where(kind > 0, .1, J1[:, 1] - WAIST), np.where(low > -1, -.128 - low, .1)], weights=loose)
shell('hands', V, reach > -.08, sheet, rib)

# Trousers: straight legs, cut short above the ankle.
T1 = smooth(V, tri, np.full(len(V), .5), 30)
T1 = smooth(T1, tri, .6 * ramp((.16 - np.abs(V[:, 1] - at['left_leg'][1] + .04)) / .06), 60)
legs, crease = np.c_[T1[:, 0], T1[:, 2] - at['hips'][2]], np.full(len(V), -.9)
for s, sign in sides.items():
  t, r, total, first, axis = along(T1, at[s + '_leg'], at[s + '_knee'], at[s + '_foot'])
  a = np.arctan2(*circle(r, axis).T)
  want = np.interp(t, [0, .25, first, total], [.084, .064, .051, .050]) * (1 + .035 * wave(t * .8, a))
  m = (ramp((t - .10) / .22) * ramp(leg[s] * 1.5 - .3) * (T1[:, 0] * sign > 0))[:, None]
  T1 = T1 + (unit(r) * want[:, None] - r) * m
  own = (leg[s] > .5) & (T1[:, 0] * sign > 0)
  legs = np.where(own[:, None] & (t > .2)[:, None], circle(r, axis), legs)
  crease = np.where(own, t - first, crease)
T1 += normals(T1, tri) * .004
# Tucked in under the jumper.
tuck = 1 - .14 * ramp((V[:, 1] - WAIST + .03) / .05)
T1[:, 0] *= tuck
T1[:, 2] = (T1[:, 2] - at['hips'][2]) * tuck + at['hips'][2]
none = (arm['left'] + arm['right'] < .02)
shell('trousers', T1, none & (T1[:, 1] > HEM - .12) & (V[:, 1] < WAIST + .07), np.c_[crease, T1[:, 1] - HEM, V[:, 0]], legs, cuts=[T1[:, 1] - HEM], weights=loose)
shell('socks', V + normals(V, tri) * .003, none & (V[:, 1] < HEM + .05) & (V[:, 1] > .075), np.c_[V[:, 1] - .075, V[:, 1] - HEM, V[:, 0]], legs)

# Shoes, lofted along the foot from heel to toe.
STATIONS, ROUND = 30, 32
for s, sign in sides.items():
  ankle, ball = at[s + '_foot'], at[s + '_toe_base']
  d = unit((ball - ankle) * [1, 0, 1])
  side = np.cross([0, 1, 0], d)
  length = 1.18 * np.linalg.norm((ball - ankle) * [1, 0, 1]) / .134 * .235
  start = np.array([ankle[0], 0, ankle[2]]) - d * .066
  pts, cloth, rnd, w = [], [], [], []
  for i in range(STATIONS):
    x = .5 - .5 * np.cos(np.pi * i / (STATIONS - 1))
    end = min(1, np.sqrt(max(0, 1 - (1 - min(1, x / .10)) ** 2))) * np.sqrt(max(0, 1 - max(0, (x - .80) / .20) ** 2.3))
    half = np.interp(x, [0, .15, .35, .55, .72, 1], [.034, .037, .034, .043, .048, .044]) * max(end, .03)
    high = np.interp(x, [0, .10, .24, .36, .55, .75, .9, 1], [.098, .104, .100, .084, .064, .054, .049, .046])
    high = .024 + (high - .024) * (end ** .5 if x > .5 else 1)
    for k in range(ROUND):
      a = 2 * np.pi * k / ROUND
      cx, cy = np.cos(a), np.sin(a)
      px = np.sign(cx) * abs(cx) ** .62 * half
      py = high * (.5 + .5 * np.sign(cy) * abs(cy) ** .8)
      narrow = 1 - .42 * ramp((py - .040) / .055) * (x < .45)
      welt = 1.055 if py < .021 else 1.
      pts.append(start + d * (x * length) + side * px * narrow * welt + np.array([0, py, 0]))
      cloth.append([py, x, px / max(half, .001)])
      rnd.append([cx, cy])
      toe = ramp((x * length - .066 - np.linalg.norm((ball - ankle) * [1, 0, 1]) + .02) / .05)
      row = np.zeros(len(joints))
      row[joints.index(s + '_foot')], row[joints.index(s + '_toe_base')] = 1 - toe, toe
      w.append(row)
  faces = []
  for i in range(STATIONS - 1):
    for k in range(ROUND):
      p, q = i * ROUND + k, i * ROUND + (k + 1) % ROUND
      faces += [[p, q, p + ROUND], [q, q + ROUND, p + ROUND]]
  shell('shoe', np.array(pts), np.ones(len(pts), bool), np.array(cloth), np.array(rnd), np.array(w), np.array(faces))

# --- The head: how the portrait's neck follows the longer skeleton ----------
place = np.eye(4)
head = joints.index('head')
place[:3, :3] = rot.T * HEAD
lift = grow[pair[np.argmax(P[:, 1])]] - [0, floor, 0]
place[:3, 3] = at['head'] + HEAD * (move + lift - at['head'])
shift = V[pair] - (P @ place[:3, :3].T + place[:3, 3])
shift[hw[pair] > .999] = 0
order = np.argsort(-W[pair], 1)[:, :4]
weight = np.take_along_axis(W[pair], order, 1)
# The eyes turn in the portrait's own rig, so here they belong to the head.
order[np.isin(order, [joints.index('left_eye'), joints.index('right_eye')])] = head
print('Neck moves up to %.0f mm, face %.2f mm.' % (1000 * np.abs(shift).max(), 1000 * np.linalg.norm(shift[P[:, 1] > .03], axis=1).max()))

# --- Pack -------------------------------------------------------------------
blocks, header = [], dict(joints=joints, parents=b['joint_parent_indices'].tolist(), rest=np.round(J, 5).tolist(),
                          place=np.round(place.T.ravel(), 6).tolist(), height=round(float(V[:, 1].max()), 4), parts=[])


def pack(a, kind):
  data = np.ascontiguousarray(a.astype(kind)).tobytes()
  start = sum(map(len, blocks))
  blocks.append(data + b'\0' * (-len(data) % 4))
  return start


def quantise(a, bits=16):
  top = float(np.abs(a).max()) or 1
  return pack(np.round(a / top * (2 ** (bits - 1) - 1)), np.int16 if bits == 16 else np.int8), top


def bytes_of(w):
  q = np.floor(w / w.sum(1, keepdims=True) * 255)
  q[:, 0] += 255 - q.sum(1)
  return pack(q, np.uint8)


for p in parts:
  cloth = np.clip(p['cloth'], -1, 1)
  pos, scale = quantise(p['pos'])
  cl, extent = quantise(cloth)
  header['parts'].append(dict(name=p['name'], count=len(p['pos']), indices=p['tri'].size, pos=pos, scale=scale, cloth=cl, extent=extent,
                              rib=quantise(np.c_[p['rib'], p['rib'] * 0], 8)[0], joints=pack(p['joints'], np.uint8),
                              weights=bytes_of(p['weights']), tri=pack(p['tri'], np.uint16)))
  print('%-9s%6d vertices %6d triangles' % (p['name'], len(p['pos']), len(p['tri'])))
sh, top = quantise(shift[source])
header['head'] = dict(count=len(source), shift=sh, scale=top, joints=pack(order[source], np.uint8), weights=bytes_of(weight[source]))
text = json.dumps(header, separators=(',', ':')).encode()
text += b' ' * (-(len(text) + 4) % 4)
with open(out_file, 'wb') as f:
  f.write(struct.pack('<I', len(text)) + text + b''.join(blocks))
print('Wrote %s, %.0f KB.' % (out_file, sum(map(len, blocks)) / 1024 + len(text) / 1024))
