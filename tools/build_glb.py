"""Builds a rigged, animated GLB from fitted GNM Head parameters.

Rest mesh: the fitted identity with a neutral expression.
Rig: GNM's four joints (neck, head, left_eye, right_eye) with its own skinning
weights. Animation: per-frame joint rotations plus one expression morph target
per frame, so any glTF viewer replays the fitted performance.

Usage: python build_glb.py params.npz out.glb --fps 5 [--texture skin.jpg]

It also carries GNM's 68 named OpenXR expression shapes (jaw_drop,
lip_corner_puller_l, eyes_closed_r, ...) as sparse morph targets after the
per-frame ones; the animation keeps them at zero, so sliders or a game engine
can drive them.

With --texture, vertices are split along UV seams so GNM's skin UV tile maps
the baked texture (see bake_texture.py) onto the skin material.
"""
import argparse
import json
import struct

import numpy as np
from scipy.spatial.transform import Rotation as R

from gnm.shape import gnm_numpy

ap = argparse.ArgumentParser()
ap.add_argument('params')
ap.add_argument('out')
ap.add_argument('--fps', type=float, default=5.0)
ap.add_argument('--ref_frame', type=int, default=None,
                help='Frame whose head orientation becomes the front view. '
                     'Default: the average head orientation over the clip.')
ap.add_argument('--texture', default=None,
                help='JPEG or PNG for the skin, laid out in GNM UV tile 1001.')
ap.add_argument('--no_openxr', action='store_true',
                help='Leave out the 68 named OpenXR expression morph targets.')
ap.add_argument('--offset', type=float, nargs=3, default=None,
                help='Translation added to the whole model, in metres.')
args = ap.parse_args()

g = gnm_numpy.GNM.from_remote(version=gnm_numpy.GNMMajorVersion.V4,
                              variant=gnm_numpy.GNMVariant.HEAD)
p = np.load(args.params)
identity = p['identity'].reshape(-1, 253)[0]
expr = p['expression'].reshape(-1, 383)
rots = p['rotations'].reshape(-1, 4, 3).copy()
F = len(expr)

# Make the reference head orientation (neck then head joint) the front view.
head = R.from_rotvec(rots[:, 0]) * R.from_rotvec(rots[:, 1])
ref = (head[args.ref_frame] if args.ref_frame is not None else head.mean()).inv()
rots[:, 0] = (ref * R.from_rotvec(rots[:, 0])).as_rotvec()

zero_rot = np.zeros((4, 3))
base = np.asarray(g(identity=identity, expression=np.zeros(383),
                    rotations=zero_rot, translation=np.zeros(3)), np.float32)
J = np.asarray(g.joint_positions_bind_pose(identity=identity), np.float64)

# Centre the model so its ears sit where the scan's ears are.
if args.offset is not None:
  off = np.array(args.offset, np.float32)
else:
  c = base[np.asarray(g.vertex_group_indices('ears'))].mean(0)
  off = (np.array([0.0, 0.009, -0.001]) - c).astype(np.float32)
base = base + off
J = J + off

targets = []
for f in range(F):
  v = np.asarray(g(identity=identity, expression=expr[f], rotations=zero_rot,
                   translation=np.zeros(3)), np.float32) + off
  targets.append((v - base).astype(np.float32))

# Named OpenXR expression shapes: linear, identity-independent deltas on the
# same mesh, exported as sparse morph targets for sliders and game engines.
xr_names, xr_targets = [], []
if not args.no_openxr:
  gx = gnm_numpy.GNM.from_remote(version=gnm_numpy.GNMMajorVersion.V4,
                                 variant=gnm_numpy.GNMVariant.OPENXR_HEAD)
  xr_names = list(gx.expression_names)
  xr_targets = list(np.asarray(gx.expression_basis, np.float32))

tri = np.asarray(g.triangles, np.uint32)
V = len(base)


def normals(pos):
  n = np.zeros_like(pos)
  a, b, c = pos[tri[:, 0]], pos[tri[:, 1]], pos[tri[:, 2]]
  fn = np.cross(b - a, c - a)
  for k in range(3):
    np.add.at(n, tri[:, k], fn)
  return (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
          ).astype(np.float32)


nrm = normals(base)
uv = np.asarray(g.vertex_uvs, np.float32).copy()
uv[:, 1] = 1.0 - uv[:, 1]
W = np.asarray(g.skinning_weights, np.float32).T  # (V, 4)
W = W / W.sum(1, keepdims=True)
order = np.argsort(-W, axis=1)  # heaviest joint first
W = np.take_along_axis(W, order, 1)
joints = order.astype(np.uint8)
joints[W == 0] = 0  # glTF: zero-weight joint slots must index joint 0

# Split vertices along UV seams so each corner keeps its own UV.
if args.texture:
  corner_uv = np.asarray(g.triangle_uvs, np.float32).reshape(-1, 2)
  key = np.c_[tri.reshape(-1), np.round(corner_uv * 1e5)]
  _, first, inverse = np.unique(key, axis=0, return_index=True,
                                return_inverse=True)
  src = tri.reshape(-1)[first]
  uv = corner_uv[first].copy()
  uv[:, 1] = 1.0 - uv[:, 1]
  tri_out = inverse.reshape(-1, 3).astype(np.uint32)
  base, nrm, W, joints = base[src], nrm[src], W[src], joints[src]
  targets = [t[src] for t in targets]
  xr_targets = [t[src] for t in xr_targets]
  V = len(base)
else:
  tri_out = tri

# Split triangles into material groups.
groups = [
    ('Cornea', 'eye_exteriors', [1.0, 1.0, 1.0], 0.05),
    ('Pupils', 'pupils', [0.02, 0.02, 0.02], 0.15),
    ('Irises', 'irises', [0.33, 0.24, 0.14], 0.2),
    ('Eyes', 'eyes', [0.92, 0.90, 0.86], 0.15),
    ('Teeth', 'teeth', [0.93, 0.90, 0.80], 0.3),
    ('Gums', 'gums', [0.70, 0.33, 0.32], 0.5),
    ('Tongue', 'tongue', [0.75, 0.36, 0.36], 0.5),
    ('Mouth', 'mouth_sock', [0.35, 0.12, 0.12], 0.7),
    ('Skin', None, [0.86, 0.66, 0.56], 0.6),
]
assigned = np.zeros(len(tri), bool)
prims_idx = []
for name, grp, col, rough in groups:
  if grp is None:
    sel = ~assigned
  else:
    m = np.asarray(g.vertex_group_mask(grp)).astype(bool)
    sel = m[tri].all(1) & ~assigned
  assigned |= sel
  prims_idx.append(tri_out[sel].reshape(-1))

# ---- Assemble glTF ----
blob = bytearray()
views, accessors = [], []


def add(arr, comp, typ, target=None, minmax=False):
  arr = np.ascontiguousarray(arr)
  while len(blob) % 4:
    blob.append(0)
  views.append({'buffer': 0, 'byteOffset': len(blob),
                'byteLength': arr.nbytes, **({'target': target} if target else {})})
  blob.extend(arr.tobytes())
  acc = {'bufferView': len(views) - 1, 'componentType': comp,
         'count': int(arr.shape[0]), 'type': typ}
  if minmax:
    flat = arr.reshape(arr.shape[0], -1)
    acc['min'] = flat.min(0).tolist()
    acc['max'] = flat.max(0).tolist()
  accessors.append(acc)
  return len(accessors) - 1


FLOAT, U8, U32, ARRAY, ELEM = 5126, 5121, 5125, 34962, 34963
a_pos = add(base, FLOAT, 'VEC3', ARRAY, True)
a_nrm = add(nrm, FLOAT, 'VEC3', ARRAY)
a_uv = add(uv, FLOAT, 'VEC2', ARRAY)
a_j = add(joints, U8, 'VEC4', ARRAY)
a_w = add(W, FLOAT, 'VEC4', ARRAY)
a_t = [add(t, FLOAT, 'VEC3', ARRAY, True) for t in targets]


def add_view(arr):
  arr = np.ascontiguousarray(arr)
  while len(blob) % 4:
    blob.append(0)
  views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': arr.nbytes})
  blob.extend(arr.tobytes())
  return len(views) - 1


def add_sparse(t, eps=2e-5):
  """Adds a VEC3 morph target as a sparse accessor (only moving vertices)."""
  idx = np.nonzero(np.linalg.norm(t, axis=1) > eps)[0].astype(np.uint32)
  i_view, v_view = add_view(idx), add_view(t[idx].astype(np.float32))
  acc = {'componentType': FLOAT, 'count': int(len(t)), 'type': 'VEC3',
         'min': np.minimum(t[idx].min(0), 0).tolist(),
         'max': np.maximum(t[idx].max(0), 0).tolist(),
         'sparse': {'count': int(len(idx)),
                    'indices': {'bufferView': i_view, 'componentType': U32},
                    'values': {'bufferView': v_view}}}
  accessors.append(acc)
  return len(accessors) - 1


a_t += [add_sparse(t) for t in xr_targets]

materials, primitives = [], []
for (name, _, col, rough), idx in zip(groups, prims_idx):
  if not len(idx):
    continue
  clear = name == 'Cornea'
  textured = args.texture and name == 'Skin'
  materials.append({'name': name, 'pbrMetallicRoughness': {
      'baseColorFactor': ([1.0, 1.0, 1.0] if textured else col)
                         + [0.08 if clear else 1.0], 'metallicFactor': 0.0,
      'roughnessFactor': rough,
      **({'baseColorTexture': {'index': 0}} if textured else {})}, **({'alphaMode': 'BLEND'} if clear else {})})
  primitives.append({
      'attributes': {'POSITION': a_pos, 'NORMAL': a_nrm, 'TEXCOORD_0': a_uv,
                     'JOINTS_0': a_j, 'WEIGHTS_0': a_w},
      'indices': add(idx.astype(np.uint32), U32, 'SCALAR', ELEM),
      'material': len(materials) - 1,
      'targets': [{'POSITION': a} for a in a_t]})

# Joint nodes: 0 = mesh, 1..4 = joints.
par = g.joint_parent_indices
names = g.joint_names
nodes = [{'name': 'GNM Head', 'mesh': 0, 'skin': 0}]
for j in range(4):
  t = J[j] - (J[par[j]] if par[j] >= 0 else 0)
  nodes.append({'name': names[j], 'translation': t.tolist()})
for j in range(4):
  kids = [k + 1 for k in range(4) if par[k] == j]
  if kids:
    nodes[j + 1]['children'] = kids
ibm = np.stack([np.eye(4, dtype=np.float32)] * 4)
for j in range(4):
  ibm[j][:3, 3] = -J[j]
a_ibm = add(np.ascontiguousarray(ibm.transpose(0, 2, 1)).reshape(4, 16),
            FLOAT, 'MAT4')

times = (np.arange(F) / args.fps).astype(np.float32)
a_time = add(times, FLOAT, 'SCALAR', minmax=True)
samplers, channels = [], []
weights = np.concatenate([np.eye(F, dtype=np.float32),
                          np.zeros((F, len(xr_names)), np.float32)], 1).reshape(-1)
samplers.append({'input': a_time, 'output': add(weights, FLOAT, 'SCALAR'),
                 'interpolation': 'LINEAR'})
channels.append({'sampler': 0, 'target': {'node': 0, 'path': 'weights'}})
for j in range(4):
  q = R.from_rotvec(rots[:, j]).as_quat().astype(np.float32)  # xyzw
  for k in range(1, F):  # keep quaternions on one hemisphere
    if np.dot(q[k], q[k - 1]) < 0:
      q[k] = -q[k]
  samplers.append({'input': a_time, 'output': add(q, FLOAT, 'VEC4'),
                   'interpolation': 'LINEAR'})
  channels.append({'sampler': len(samplers) - 1,
                   'target': {'node': j + 1, 'path': 'rotation'}})

images = textures = []
if args.texture:
  data = open(args.texture, 'rb').read()
  while len(blob) % 4:
    blob.append(0)
  views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data)})
  blob.extend(data)
  mime = 'image/png' if args.texture.lower().endswith('.png') else 'image/jpeg'
  images = [{'name': 'Skin', 'bufferView': len(views) - 1, 'mimeType': mime}]
  textures = [{'source': 0, 'sampler': 0}]

doc = {
    'asset': {'version': '2.0',
              'generator': 'GNM Head (google/gnm) fit, build_glb.py'},
    'scene': 0,
    'scenes': [{'name': 'GNM fit', 'nodes': [0, 1]}],
    'nodes': nodes,
    'meshes': [{'name': 'GNM Head', 'primitives': primitives,
                'weights': [0.0] * (F + len(xr_names)),
                'extras': {'targetNames': [f'frame_{f:03d}' for f in range(F)]
                                          + xr_names}}],
    'skins': [{'name': 'GNM rig', 'joints': [1, 2, 3, 4],
               'skeleton': 1, 'inverseBindMatrices': a_ibm}],
    'animations': [{'name': 'Performance', 'samplers': samplers,
                    'channels': channels}],
    'materials': materials,
    **({'images': images, 'textures': textures,
        'samplers': [{'magFilter': 9729, 'minFilter': 9987}]} if images else {}),
    'accessors': accessors,
    'bufferViews': views,
    'buffers': [{'byteLength': len(blob)}],
    'extras': {'fps': args.fps, 'frames': F,
               'source': 'Fitted with GNM Prediction (Apache-2.0)'},
}
js = json.dumps(doc, separators=(',', ':')).encode()
js += b' ' * (-len(js) % 4)
while len(blob) % 4:
  blob.append(0)
out = (struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob))
       + struct.pack('<II', len(js), 0x4E4F534A) + js
       + struct.pack('<II', len(blob), 0x004E4942) + bytes(blob))
open(args.out, 'wb').write(out)
print(f'Wrote {args.out}: {len(out)/1e6:.1f} MB, {V} vertices, '
      f'{len(tri)} triangles, {F} frames, offset {off.round(4).tolist()}')
