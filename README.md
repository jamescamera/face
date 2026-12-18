# Face · Portrait 01

An interactive head-and-shoulders portrait reconstructed from a short phone video. The GLB contains 398,112 triangles, embedded textures and separate meshes for the face, ears, hair, moustache, neck, knitwear and zip. The shape and scale are approximate. The hair and less visible surfaces were modelled by hand.

[Download the model](./portrait.glb)

## View

Drag to orbit, pinch or scroll to zoom, or use the arrow and plus/minus keys. Play toggles auto-rotation. The reset button or Home key restores the front view. Switch between Photo, Clay and Mesh to inspect the geometry.

The viewer uses WebGL 2 and has no external dependencies. To run it locally, serve this directory with `python3 -m http.server 8000` and open [localhost](http://localhost:8000/). For GitHub Pages, deploy the root of `main`.

## GNM Head fit

Switch to **GNM** in the header, or open [`#gnm`](./#gnm), to see the same video fitted with Google's [GNM Head](https://github.com/google/gnm) parametric model (Apache-2.0). GNM Prediction found dense landmarks on each frame and estimated an initial head. Its optimizer then solved one shared identity plus a per-frame expression and pose across the clip. The fit covers the face, eyes, teeth, tongue and neck. It has no hair, moustache or skin texture, so it shows a clean, statistically plausible head shape beside the hand-finished scan. The face button replays the performance, and the play button still toggles auto-rotation.

[Download the GNM model](./gnm.glb). It is a standard rigged glTF with 17,821 vertices, four joints (neck, head and both eyes) using GNM's own skinning weights, one expression morph target per fitted frame, and a `Performance` animation. Blender, three.js and other glTF viewers play it as is.

To rebuild it, install [GNM](https://github.com/google/gnm) (`pip install -e ".[all]"`, Python 3.12+), then run the scripts in [`tools/`](./tools):

```bash
ffmpeg -i video.mp4 -t 8.3 -vf fps=5 -an clip.mp4
python tools/fit_and_save.py --input=clip.mp4 --output=fit.mp4 --fps=5   # writes fit.npz and an overlay video
python tools/build_glb.py fit.npz gnm.glb --fps 5
```
