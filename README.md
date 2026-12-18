# Face · Portrait 01

An interactive head-and-shoulders portrait reconstructed from a short phone video. The GLB contains 398,112 triangles, embedded textures and separate meshes for the face, ears, hair, moustache, neck, knitwear and zip. The shape and scale are approximate. The hair and less visible surfaces were modelled by hand.

[Download the model](./portrait.glb)

## View

Drag to orbit, pinch or scroll to zoom, or use the arrow and plus/minus keys. Play toggles auto-rotation. The reset button or Home key restores the front view. Switch between Photo, Clay and Mesh to inspect the geometry.

The viewer uses WebGL 2 and has no external dependencies. To run it locally, serve this directory with `python3 -m http.server 8000` and open [localhost](http://localhost:8000/). For GitHub Pages, deploy the root of `main`.

## GNM Head fit

Switch to **GNM** in the header, or open [`#gnm`](./#gnm), to see the same video fitted with Google's [GNM Head](https://github.com/google/gnm) parametric model (Apache-2.0). GNM Prediction found dense landmarks on each frame and estimated an initial head. Its optimizer then solved one shared identity plus a per-frame expression and pose across the clip. The fit covers the face, eyes, teeth, tongue and neck. The skin is textured by projecting 18 clean frames of the video back onto the fitted mesh: front views plus both sides, leaving out frames where a hand covers the face or the mouth is wide open. Each texel takes its colour mostly from the frame that saw it most directly, and only where it was visible. About 64% of the skin was seen. The rest, mainly the back of the head and under the jaw, is filled by spreading the nearest seen colours across the mesh surface. GNM has no separate hair geometry, so hair, eyebrows and the moustache are painted onto the skin. The face button replays the performance, and the play button still toggles auto-rotation. The sliders button opens **Expressions**: 19 controls such as jaw open, smile, pucker, blink, wink, brows, gaze and tongue. Opening it pauses playback on a neutral face; press play again to layer the sliders on top of the performance. Double-click a slider to zero it.

[Download the GNM model](./gnm.glb). It is a standard rigged glTF with 18,437 vertices, a 2048 px skin texture, four joints (neck, head and both eyes) using GNM's own skinning weights, one expression morph target per fitted frame, GNM's 68 named [OpenXR face shapes](https://developer.android.com/develop/xr/jetpack-xr-sdk/arcore/face#blendshape-table) (`jaw_drop`, `lip_corner_puller_l`, `eyes_closed_r`, ...) as sparse morph targets, and a `Performance` animation. The named shapes let Unity, Unreal, Blender or any OpenXR face-tracking rig drive the head directly. Blender, three.js and other glTF viewers play it as is.

To rebuild it, install [GNM](https://github.com/google/gnm) (`pip install -e ".[all]"`, Python 3.12+), then run the scripts in [`tools/`](./tools):

```bash
ffmpeg -i video.mp4 -t 8.3 -vf fps=5 -an clip.mp4
python tools/fit_and_save.py --input=clip.mp4 --output=fit.mp4 --fps=5   # writes fit.npz: parameters, camera and per-frame vertex projections
python tools/bake_texture.py fit.npz clip.mp4 skin.jpg --frames 0,1,2,9,10,16,17,18,25,26,27,28,29,30,31,32,33,34
python tools/build_glb.py fit.npz gnm.glb --fps 5 --texture skin.jpg
```
