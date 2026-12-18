"""Projects video frames onto the fitted GNM Head to bake a skin texture.

Needs the .npz written by fit_and_save.py (with vertices_2d and
vertices_world) and the same clip the fit ran on. For every texel of GNM's
skin UV tile it finds the surface point, then in each chosen frame checks the
point is visible (depth buffer) and facing the camera, and samples the colour.
Views that face the point most directly dominate, which keeps detail sharp.
Texels no frame saw are filled by diffusing colour across the mesh surface,
which stays continuous over UV seams.

Usage:
  python bake_texture.py fit.npz clip.mp4 skin.jpg --frames 0,1,2,9 --size 2048
"""
import argparse

import cv2
import mediapy as media
import numba
import numpy as np

from gnm.shape import gnm_numpy

ap = argparse.ArgumentParser()
ap.add_argument('params')
ap.add_argument('video')
ap.add_argument('out')
ap.add_argument('--frames', required=True,
                help='Comma-separated frame indices to project from.')
ap.add_argument('--size', type=int, default=2048)
ap.add_argument('--power', type=float, default=6.0,
                help='Exponent on the view angle cosine; higher favours the '
                     'most frontal view of each texel more strongly.')
ap.add_argument('--debug', default=None, help='Optional coverage map path.')
args = ap.parse_args()


@numba.njit(cache=True)
def raster_uv(uv, size, tri_ids, out_tri, out_bary):
  """Rasterizes triangles in UV space: texel -> triangle id and barycentrics."""
  for t in range(uv.shape[0]):
    p = uv[t] * size - 0.5
    x0 = max(int(np.floor(min(p[0, 0], p[1, 0], p[2, 0]))), 0)
    x1 = min(int(np.ceil(max(p[0, 0], p[1, 0], p[2, 0]))), size - 1)
    y0 = max(int(np.floor(min(p[0, 1], p[1, 1], p[2, 1]))), 0)
    y1 = min(int(np.ceil(max(p[0, 1], p[1, 1], p[2, 1]))), size - 1)
    d = ((p[1, 1] - p[2, 1]) * (p[0, 0] - p[2, 0])
         + (p[2, 0] - p[1, 0]) * (p[0, 1] - p[2, 1]))
    if abs(d) < 1e-12:
      continue
    for y in range(y0, y1 + 1):
      for x in range(x0, x1 + 1):
        a = ((p[1, 1] - p[2, 1]) * (x - p[2, 0])
             + (p[2, 0] - p[1, 0]) * (y - p[2, 1])) / d
        b = ((p[2, 1] - p[0, 1]) * (x - p[2, 0])
             + (p[0, 0] - p[2, 0]) * (y - p[2, 1])) / d
        c = 1.0 - a - b
        if a >= -1e-4 and b >= -1e-4 and c >= -1e-4:
          out_tri[y, x] = tri_ids[t]
          out_bary[y, x, 0] = a
          out_bary[y, x, 1] = b
          out_bary[y, x, 2] = c


@numba.njit(cache=True)
def zbuffer(p2d, depth, tris, h, w):
  """Rasterizes the whole mesh in image space and keeps the nearest depth."""
  z = np.full((h, w), np.inf, np.float32)
  for t in range(tris.shape[0]):
    i, j, k = tris[t, 0], tris[t, 1], tris[t, 2]
    ax, ay, bx, by, cx, cy = (p2d[i, 0], p2d[i, 1], p2d[j, 0], p2d[j, 1],
                              p2d[k, 0], p2d[k, 1])
    x0 = max(int(np.floor(min(ax, bx, cx))), 0)
    x1 = min(int(np.ceil(max(ax, bx, cx))), w - 1)
    y0 = max(int(np.floor(min(ay, by, cy))), 0)
    y1 = min(int(np.ceil(max(ay, by, cy))), h - 1)
    d = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy)
    if abs(d) < 1e-9:
      continue
    for y in range(y0, y1 + 1):
      for x in range(x0, x1 + 1):
        a = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / d
        b = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / d
        c = 1.0 - a - b
        if a >= 0 and b >= 0 and c >= 0:
          zz = a * depth[i] + b * depth[j] + c * depth[k]
          if zz < z[y, x]:
            z[y, x] = zz
  return z


def bilinear(img, x, y):
  h, w = img.shape[:2]
  x = np.clip(x, 0, w - 1.001)
  y = np.clip(y, 0, h - 1.001)
  x0, y0 = x.astype(int), y.astype(int)
  fx, fy = (x - x0)[:, None], (y - y0)[:, None]
  return (img[y0, x0] * (1 - fx) * (1 - fy) + img[y0, x0 + 1] * fx * (1 - fy)
          + img[y0 + 1, x0] * (1 - fx) * fy + img[y0 + 1, x0 + 1] * fx * fy)


g = gnm_numpy.GNM.from_remote(version=gnm_numpy.GNMMajorVersion.V4,
                              variant=gnm_numpy.GNMVariant.HEAD)
tri = np.asarray(g.triangles, np.int64)
tiles = np.asarray(g.triangle_udim_tiles)
tri_uv = np.asarray(g.triangle_uvs, np.float64).copy()
tri_uv[..., 1] = 1.0 - tri_uv[..., 1]  # image rows run top to bottom
skin = np.where(tiles == 1001)[0]

S = args.size
tex_tri = np.full((S, S), -1, np.int64)
tex_bary = np.zeros((S, S, 3), np.float64)
raster_uv(tri_uv[skin], S, skin, tex_tri, tex_bary)
ys, xs = np.nonzero(tex_tri >= 0)
t_ids = tex_tri[ys, xs]
bary = tex_bary[ys, xs]
corner = tri[t_ids]  # (N, 3) vertex ids
print(f'{len(ys)} skin texels at {S}x{S}')

p = np.load(args.params)
v2d_all = p['vertices_2d'].reshape(-1, *p['vertices_2d'].shape[-2:])
v3d_all = p['vertices_world'].reshape(-1, *p['vertices_world'].shape[-2:])
cam_pos = p['camera_position'].reshape(-1, 3)
video = media.read_video(args.video)
frames = [int(f) for f in args.frames.split(',')]

acc = np.zeros((len(ys), 3))
wsum = np.zeros(len(ys))
best = np.zeros(len(ys))
for f in frames:
  img = video[f].astype(np.float32) / 255.0
  h, w = img.shape[:2]
  v2d = v2d_all[f].astype(np.float64)
  v3d = v3d_all[f].astype(np.float64)
  c = cam_pos[min(f, len(cam_pos) - 1)]
  depth = np.linalg.norm(v3d - c, axis=1)
  z = zbuffer(v2d.astype(np.float32), depth.astype(np.float32),
              tri.astype(np.int64), h, w)
  # Vertex normals of the posed mesh.
  fn = np.cross(v3d[tri[:, 1]] - v3d[tri[:, 0]], v3d[tri[:, 2]] - v3d[tri[:, 0]])
  vn = np.zeros_like(v3d)
  for k in range(3):
    np.add.at(vn, tri[:, k], fn)
  vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)

  def interp(a):
    return (a[corner] * bary[..., None]).sum(1)

  px, pts, nrm = interp(v2d), interp(v3d), interp(vn)
  nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-12)
  view = c - pts
  dist = np.linalg.norm(view, axis=1)
  cos = (nrm * view).sum(1) / dist
  inside = (px[:, 0] >= 0) & (px[:, 0] < w - 1) & (px[:, 1] >= 0) & (
      px[:, 1] < h - 1)
  zi = z[np.clip(px[:, 1].round().astype(int), 0, h - 1),
         np.clip(px[:, 0].round().astype(int), 0, w - 1)]
  visible = inside & (dist <= zi + 0.004) & (cos > 0.15)
  wgt = np.where(visible, np.clip(cos, 0, 1) ** args.power, 0.0)
  col = bilinear(img, px[:, 0], px[:, 1])
  acc += wgt[:, None] * col
  wsum += wgt
  best = np.maximum(best, wgt)
  print(f'frame {f}: {visible.mean()*100:.0f}% of skin texels visible')

tex = np.zeros((S, S, 3), np.float32)
known = np.zeros((S, S), np.uint8)
ok = wsum > 1e-6
tex[ys[ok], xs[ok]] = acc[ok] / wsum[ok, None]
known[ys[ok], xs[ok]] = 1
print(f'Coverage: {ok.mean()*100:.1f}% of skin texels seen in some frame')
if args.debug:
  cv2.imwrite(args.debug, (known * 255).astype(np.uint8))

# Fill unseen texels across the mesh surface rather than in UV space, so the
# fill is continuous over UV seams: average the seen texels onto vertices,
# diffuse those colours to unseen vertices along mesh edges, then interpolate
# them back over unseen texels.
import scipy.sparse as sp  # pylint: disable=g-import-not-at-top

nv = len(np.asarray(g.template_vertex_positions))
vsum = np.zeros((nv, 3))
vw = np.zeros(nv)
seen = ok
for k in range(3):
  np.add.at(vsum, corner[seen, k], bary[seen, k, None] * (acc[seen] / wsum[seen, None]))
  np.add.at(vw, corner[seen, k], bary[seen, k])
vcol = np.where(vw[:, None] > 0, vsum / np.maximum(vw[:, None], 1e-9), 0)
vknown = vw > 0.5
edges = np.r_[tri[:, [0, 1]], tri[:, [1, 2]], tri[:, [2, 0]]]
adj = sp.coo_matrix((np.ones(len(edges) * 2),
                     (np.r_[edges[:, 0], edges[:, 1]],
                      np.r_[edges[:, 1], edges[:, 0]])), shape=(nv, nv)).tocsr()
adj.data[:] = 1
deg = np.asarray(adj.sum(1)).ravel()
for _ in range(600):
  avg = (adj @ vcol) / np.maximum(deg[:, None], 1)
  vcol = np.where(vknown[:, None], vcol, avg)
fill = (vcol[corner] * bary[..., None]).sum(1)
seen_tex = np.zeros((S, S), np.float32)
seen_tex[ys[ok], xs[ok]] = 1
tex[ys[~ok], xs[~ok]] = fill[~ok]
# Blend softly from projected texels into the fill.
covered = np.zeros((S, S), np.float32)
covered[ys, xs] = 1
fill_img = np.zeros_like(tex)
fill_img[ys, xs] = fill
alpha = cv2.GaussianBlur(seen_tex, (0, 0), 4)[..., None]
alpha = np.where(seen_tex[..., None] > 0, np.maximum(alpha, 0.5) * 2 - 1, 0)
tex = np.where(covered[..., None] > 0, tex * alpha + fill_img * (1 - alpha), 0)


# Pad UV islands outward so mipmapping does not bleed the background in.
def pull_push(img, mask):
  if min(img.shape[:2]) <= 4:
    m = mask[..., None]
    mean = (img * m).sum((0, 1)) / max(m.sum(), 1)
    return np.where(m > 0, img, mean)
  m = mask.astype(np.float32)
  small_w = cv2.resize(m, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)
  small = cv2.resize(img * m[..., None], None, fx=.5, fy=.5,
                     interpolation=cv2.INTER_AREA)
  small = np.where(small_w[..., None] > 0,
                   small / np.maximum(small_w[..., None], 1e-6), 0)
  filled = pull_push(small, (small_w > 0).astype(np.float32))
  up = cv2.resize(filled, (img.shape[1], img.shape[0]),
                  interpolation=cv2.INTER_LINEAR)
  return np.where(mask[..., None] > 0, img, up)


tex = pull_push(tex, covered)
out = (np.clip(tex, 0, 1) * 255).round().astype(np.uint8)
cv2.imwrite(args.out, cv2.cvtColor(out, cv2.COLOR_RGB2BGR),
            [cv2.IMWRITE_JPEG_QUALITY, 90])
print('Wrote', args.out)
