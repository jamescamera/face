"""Clean the projected skin map and lay in the knitwear.

  python tools/clean_skin.py skin-source.jpg skin-detail.jpg

The video projection leaves painted curls on the neck and jaw, a second ear on
the shoulder and a blurred neckline. Every texel is mapped back to its position
on the fitted mesh, so repairs are placed in millimetres on the head and stay
put if the UV layout changes. Facial features are not modified.
Needs numpy and Pillow. Run it once on an uncleaned map, not on its own output.
"""
import json
import struct
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parent.parent


def load(path):
  blob = path.read_bytes()
  end = 20 + struct.unpack('<I', blob[12:16])[0]
  doc, body = json.loads(blob[20:end]), blob[end + 8:]
  types = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
  sizes = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}

  def read(i):
    acc = doc['accessors'][i]
    view, n = doc['bufferViews'][acc['bufferView']], sizes[acc['type']]
    offset = view.get('byteOffset', 0) + acc.get('byteOffset', 0)
    return np.frombuffer(body, types[acc['componentType']], acc['count'] * n, offset).reshape(-1, n)

  skin = next(p for p in doc['meshes'][0]['primitives']
              if doc['materials'][p['material']]['name'] == 'Skin')
  attr = skin['attributes']
  return read(attr['POSITION']) * 1000, read(attr['TEXCOORD_0']), read(skin['indices']).reshape(-1, 3).astype(int)


def rasterize(uv, triangles, values, size):
  """Interpolate a vertex attribute into texture space. Empty texels are NaN."""
  out = np.full((size, size, values.shape[1]), np.nan, np.float32)
  points = uv * size - .5
  for t in triangles:
    a, b, c = points[t]
    lo = np.maximum(np.floor(np.minimum(np.minimum(a, b), c)).astype(int) - 1, 0)
    hi = np.minimum(np.ceil(np.maximum(np.maximum(a, b), c)).astype(int) + 1, size - 1)
    det = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if abs(det) < 1e-9 or (hi < lo).any():
      continue
    x, y = np.meshgrid(np.arange(lo[0], hi[0] + 1), np.arange(lo[1], hi[1] + 1))
    u = ((x - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (y - a[1])) / det
    v = ((b[0] - a[0]) * (y - a[1]) - (x - a[0]) * (b[1] - a[1])) / det
    m = (u >= -.02) & (v >= -.02) & (u + v <= 1.02)
    u, v = u[m][:, None], v[m][:, None]
    out[y[m], x[m]] = values[t[0]] * (1 - u - v) + values[t[1]] * u + values[t[2]] * v
  return out


def ramp(lo, hi, v):
  t = np.clip((v - lo) / (hi - lo), 0, 1)
  return t * t * (3 - 2 * t)


def push_pull(rgb, weight):
  """Fill texels of zero weight smoothly from their surroundings."""
  if min(weight.shape) <= 2:
    mean = (rgb * weight[..., None]).sum((0, 1)) / max(weight.sum(), 1e-6)
    return np.broadcast_to(mean, rgb.shape).copy()
  h, w = weight.shape
  down = lambda a: a.reshape(h // 2, 2, w // 2, 2, -1).sum((1, 3))
  total = down(weight)[..., 0]
  colour = down(rgb * weight[..., None]) / np.maximum(total, 1e-6)[..., None]
  coarse = push_pull(colour, np.minimum(total, 1))
  # Bilinear upsampling with clamped edges.
  for axis in (0, 1):
    pad = np.concatenate([coarse.take([0], axis), coarse, coarse.take([-1], axis)], axis)
    n = pad.shape[axis]
    left, mid, right = (pad.take(range(i, n - 2 + i), axis) for i in range(3))
    coarse = np.stack([.25 * left + .75 * mid, .75 * mid + .25 * right], axis + 1)
    shape = list(mid.shape)
    shape[axis] *= 2
    coarse = coarse.reshape(shape)
  k = weight[..., None]
  return rgb * k + coarse * (1 - k)


def blur(mask, radius):
  image = Image.fromarray(np.uint8(np.clip(mask, 0, 1) * 255))
  return np.asarray(image.filter(ImageFilter.GaussianBlur(radius))) / 255.


def neckline(angle):
  """Height of the collar by angle around the neck: 0 in front, pi at the nape."""
  # Keep in step with portraitShape in hair.js and collar() in view.js.
  return -86.75 - 23.5 * np.cos(angle) - 6.75 * np.cos(2 * angle)


def main(source, target):
  image = Image.open(source).convert('RGB')
  size = image.width
  assert size == image.height == 2048
  srgb = np.asarray(image) / 255.
  pos, uv, triangles = load(ROOT / 'gnm.glb')
  P = rasterize(uv, triangles, pos, size)
  inside = np.isfinite(P[..., 0])
  x, y, z = np.moveaxis(np.nan_to_num(P), 2, 0)
  # The oral lining shares the map. Leave its island and the border alone.
  oral = (np.arange(size) > 1700)[None] & (np.arange(size) < 330)[:, None]
  outer = inside & ~oral
  angle = np.arctan2(np.abs(x), z + 4)
  below = neckline(angle) - y
  cloth = outer & (below > 0) & (y < -62)

  # Hand-placed outlines around painted curls and projection seams.
  outline = Image.new('L', image.size)
  draw = ImageDraw.Draw(outline)
  for shape in [
      [(596, 905), (680, 900), (735, 1010), (735, 1105), (640, 1150), (560, 1120), (520, 1050)],
      [(470, 1060), (560, 1080), (640, 1190), (720, 1330), (700, 1390), (600, 1380), (500, 1300), (440, 1200), (380, 1100)],
      [(590, 1110), (720, 1150), (900, 1230), (900, 1330), (700, 1330)],
      [(1500, 1130), (1660, 1070), (1680, 1200), (1590, 1390), (1450, 1420), (1440, 1290)],
      [(900, 1270), (1000, 1250), (1110, 1265), (1120, 1330), (1080, 1440), (1060, 1590), (980, 1590), (940, 1440)]]:
    draw.polygon(shape, fill=255)
  curls = np.asarray(outline) > 0
  # Everything between the collar and the skull behind the jaw was hidden by
  # hair in the video. Rebuild it from the visible part of the neck.
  nape = outer & ~cloth & (y < -28) & (y < -28 - .55 * (z + 6)) & (np.abs(x) < 66)
  near = outer & ~cloth & (below > -13)
  repair = (curls | nape | near) & outer & ~cloth

  luma = srgb @ [.25, .65, .1]
  skin = outer & ~cloth & ~repair & (luma > .37) & (srgb[..., 0] - srgb[..., 2] > .13) & (y < 0)
  clean = push_pull(srgb, blur(skin, 1.) * skin)
  # Keep the fill from looking airbrushed. Borrow pores from the lit cheek.
  random = np.random.default_rng(7)
  grain = random.normal(size=(size, size))
  grain = blur(np.clip(.5 + grain * .22, 0, 1), 1.1) - blur(np.clip(.5 + grain * .22, 0, 1), 4)
  clean = np.clip(clean * 1.06 + grain[..., None] * [.17, .15, .13], 0, 1)
  # Under the hair at the back, the neck only ever sees reflected light.
  clean *= (1 - .52 * ramp(-4, -34, z))[..., None]
  amount = np.maximum(blur(repair, 7), .9 * blur(repair, 26))[..., None]
  out = srgb * (1 - amount) + clean * amount

  # Ribs follow the neck, then spread over the shoulders.
  around = np.arctan2(x, z + 4)
  ribs = .5 + .5 * np.cos(around * 58)
  rows = .5 + .5 * np.cos(np.hypot(y, .55 * np.hypot(x, z)) * 2 * np.pi / 1.9 + np.pi * (ribs > .5))
  fold = ramp(3.4, 1.2, below) * .35
  value = .56 + .62 * ribs ** .8 + .17 * rows * ribs + fold
  knit = np.array([.088, .088, .124]) * value[..., None]
  knit += grain[..., None] * .05
  # The zip closes the front from the collar down.
  front = z > 0
  teeth = (np.abs(x) < 1.55) & (np.mod(y + .8 * (x > 0), 1.6) < .92)
  tape = ramp(4.8, 3.6, np.abs(x))[..., None] * front[..., None]
  knit = knit * (1 - tape) + np.array([.050, .050, .064]) * tape
  metal = blur(teeth & front & (below > 1), .7)[..., None]
  knit = knit * (1 - metal) + np.array([.44, .44, .46]) * metal
  k = blur(cloth, 1.4)[..., None]
  out = out * (1 - k) + knit * k
  # Bleed past UV borders, so filtering never picks up an unpainted texel.
  known = inside.astype(float)
  out = np.where(inside[..., None], out, push_pull(out, known))
  out = np.where(oral[..., None], srgb, out)
  Image.fromarray(np.uint8(np.clip(out, 0, 1) * 255 + .5)).save(target, quality=91, subsampling=0, optimize=True)


if __name__ == '__main__':
  main(*sys.argv[1:3])
