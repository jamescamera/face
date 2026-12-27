# Face · Portrait 01

An interactive head-and-shoulders portrait reconstructed from a short phone video. The GLB contains 398,112 triangles, embedded textures and separate meshes for the face, ears, hair, moustache, neck, knitwear and zip. The shape and scale are approximate. The hair and less visible surfaces were modelled by hand.

[Download the model](./portrait.glb)

## Portrait 02 · [Yoshi Babaganoush](./yoshi/)

The Yoshi tab opens a separate WebGL 2 viewer of the whole cat, sitting. Drag to turn, pinch or scroll to zoom, tap for a slow blink and a chin lift, or try **Bubbles**. His head and eyes follow a mouse, a tap or the biggest bubble, he looks back over his shoulder when you turn him side-on, and he breathes, glances about and flicks his tail. The cat button moves in on his face. Use the arrow keys to turn, plus and minus to zoom, Space to spin and Home to reset. Reduced-motion mode keeps him still. The camera saves a transparent 2048 × 2048 PNG. The download arrow builds a neutral GLB with 230,000 separate hairs locally (about 26 MB).

He is sculpted as a signed distance field in [build_yoshi.cjs](./tools/build_yoshi.cjs), with proportions and markings measured from photographs. The script writes `yoshi/yoshi.bin`: the surface, his coat colours, the comb direction, hair length and nine spherical harmonics of light visibility per vertex. [sculpt.js](./yoshi/sculpt.js) grows about 705,000 hairs from it on load, always the same way. The viewer draws fewer hairs on phones and reduces the count again if the display cannot keep up. The eyelids carry the fur as they close. Separate shadows follow the paws, seat and moving tail. Physical scale, the underside and unseen surfaces are estimates. The original photographs are not included.

Without WebGL 2, the viewer uses 16 rendered angles with drag, zoom and download controls. Serve the repository root and visit `/yoshi/` to run it locally. After changing the sculpt, run `node tools/build_yoshi.cjs` (add `--draft` for a quick look), then `node tools/check_yoshi.cjs turn` to rebuild the 16 angles and `node tools/check_yoshi.cjs` to test the page. The check needs Playwright.

### [Roam with Yoshi](./yoshi/roam.html)

Open **Roam** on the portrait. Tap the floor to walk, tap Yoshi to pet him, drag to orbit and pinch or scroll to zoom. **Walk** gives him a longer route. Toss an elastic with **Hairband**, offer salmon with **Treat**, or try **Bubbles**, **Groom** and **Nap**. Tap to wake him. Arrow keys move, Space pauses and Home resets when the canvas has focus. Reduced motion starts paused. Animation runs in the browser. The portrait’s downloadable GLB remains seated.

[Roam](./yoshi/roam.js) pairs Yoshi’s sculpted head with a flexible torso, four jointed legs and a curling tail. [Stride](./yoshi/stride.js) blends nine motion tracks and keeps paw contacts in world space. [Coat](./yoshi/coat.js) draws the mesh, fur, eyes and whiskers into a depth buffer with an adaptive resolution so the scene also runs without WebGL.

Motion source [Vuena’s animal_cat.glb](https://github.com/Vuena/free-low-poly-animals-cc0/blob/5193189ee05866edf554a73e01536f533e65d24b/GLB/animal_cat.glb) ([CC0](https://github.com/Vuena/free-low-poly-animals-cc0/blob/5193189ee05866edf554a73e01536f533e65d24b/LICENSE.txt)). The build samples joint transforms at 30 Hz from idle, idle_alt, walk, run, jump, eat, sit, sleep and attack. Turning, paw placement, play, grooming and pose transitions are procedural. No external model or network service is needed at runtime.

Rebuild from the repository root with `node tools/build_yoshi.cjs --head` and `python tools/cat_tracks.py path/to/animal_cat.glb` (NumPy and SciPy). Run `node tools/check_roam.cjs` for gait and activity checks.

## View

The viewer opens the animated **GNM Head**. Use [#scan](./#scan) for the original sculpt or [#gnm](./#gnm) to return to the fitted model.

- Drag to orbit and pinch or scroll to zoom. With the canvas focused, use the arrows to orbit, plus and minus to zoom and Space to toggle rotation. Double-click the canvas or press Home to reset the camera.
- Choose **Photo**, **Clay** or **Mesh**. The orbit button spins either model independently of the recorded performance.
- Play or pause the 42-frame performance, drag the timeline to a specific frame, or cycle through 1×, 0.5×, 0.25× and 2×. Playback reverses at the ends to avoid a sudden jump. Reduced-motion mode starts paused.
- Open **Expressions** (the sliders icon on phones) during playback for a neutral starting point. Pause or scrub first to edit a captured frame. Try Grin, Wink, Shock, Doubt or Kiss, then adjust the 19 sliders. Double-click a slider to zero it. Reset clears all expressions and returns to neutral. Closing the panel keeps your pose. Press play to layer the sliders over the recording.
- Turn on **Eye contact** (the eye icon) to have the portrait look at you. The gaze holds as you orbit and follows a mouse pointer, with a small turn of the head. It leaves Talk, HD stills and exported clips alone.
- Use the camera button to save the current angle, surface and expression as a square transparent PNG up to 2048 × 2048. In GNM Photo mode the download arrow saves an animated GLB with 3D hair. Select Clay or Mesh to download the original GNM file. The Scan download is unchanged. The viewer’s eye shading, lighting, pose edits and wireframe are not baked into that file.

The viewer uses WebGL 2 and has no external dependencies. To run it locally, serve this directory with `python3 -m http.server 8000` and open [localhost](http://localhost:8000/). For GitHub Pages, deploy the root of `main`.

## Perform

Open [Perform](./#perform) or choose **Talk** on the animated head. Tap **Demo** for a four-second beat. Choose **Music** for bass-driven nods, alternating turns and brow accents, or **Voice** for speech. Import, Live and Record use the same local analysis. Recording, tracking and local exports run on your device. AI Render sends a video only when you confirm **Pay & send**.

- **Split** shows selected vertices of the animated mesh alongside the floating head. **Pose** isolates the coloured guide. **Face** keeps the standard portrait. **Movie** follows this choice. Split movies are 960 × 480. The other views produce 640 × 640. GIF and Sticker keep the original portrait framing.
- **Save WAV** exports the selected audio. To reproduce the motion in [ComfyUI](./perform/), choose four seconds and run either local SYSTMS-Pose graph. The browser guide is a separate GNM visualisation. It can also be used as a video reference for the optional HappyWan graph.
- The [starter pack](./perform/Face-ComfyUI.zip) includes the demo beat, a GNM portrait, its pose reference and three workflows. The HappyWan node is muted by default. Enabling it and running in ComfyUI sends reference media to a paid service.

## AI Render on a phone

Open [AI Render](./#render) directly, or tap **AI Render** in Talk or the finished **Copy my face** recording. The preview is free. Choose Studio, Chrome, Clay or Noir and a resolution.

- **Talk** makes a vertical close-up of the floating head, even in Split or Pose view. It pads the end to a whole second, at least three seconds.
- **Copy my face** uses the finished video. Turn **Me too** off before recording if you want to keep your own face out of the clip. Turn **Voice** off for a silent recording.
- **Choose video** and recordings use Gemini Omni 1.2 Flash through OpenRouter. Choose an MP4 or WebM, 3–15 seconds, up to 15 MB. Trim long recordings on the phone first.
- **Video link** and **Demo** use HappyWan through OpenRouter. Preview fetches the video from its host. Use a direct, publicly accessible HTTPS link to a 2–45 second video. Keep private links and credentials out of the URL.

**Connect OpenRouter** opens a sign-in tab and suggests a $2 key limit and a one-hour expiry. Check the settings there. A funded account is needed to render. Face keeps the key in memory. Disconnect clears it in this tab. [Manage keys](https://openrouter.ai/settings/keys) revokes it on OpenRouter.

**Review render** shows your choices before payment. **Pay & send** shares the selected video (including recorded sound and any camera footage) or its link with OpenRouter and the chosen provider. Estimates use published per-second rates, rounded up to the cent. Actual pricing, likeness and sound can vary.

Keep the tab open while sending. After submission, closing the panel does not cancel a charge. Reopen AI Render to check on progress. The tab keeps a job ID in session storage for recovery after refresh. Reconnect with the same account to check it. If submission is uncertain, check [account activity](https://openrouter.ai/activity) before starting another job. Save the result promptly, as provider downloads can expire.

Run `node tools/check_render.cjs` for offline request and download checks.

## Lighting and HD stills

Tap the sun to switch between **Studio**, **Golden Hour** and **Noir**. The light direction, colour, eye reflections and hair sheen change together. The key light casts live shadows from the hair, nose, chin and collar in Photo and Clay, including quick PNGs and clips. The live shader approximates light scattering in skin with a wider red diffuse lobe and a warm glow through thinner areas. The selected look carries through to quick PNGs, GIFs, stickers and movies.

For a transparent still with ray-traced shadows, select **GNM → Photo**, close Voice, then choose **Sun → Render HD**. This holds the current pose, angle and zoom until you cancel or close the preview. Select **Save PNG** for a square image up to 2048 × 2048. Both the regular camera and HD export use the same resolution limit.

[shadows.js](./shadows.js) traces parallel rays from the key light through the posed triangles in a worker on the device. WebGL filters the resulting depth map to soften shadows. The ray tracing covers direct shadows only. The live viewer and clips use a 1024 × 1024 shadow map from [occlusion.js](./occlusion.js) instead, and GLB files keep their own materials. Run `node tools/check_shadows.cjs` to test ray intersections and transforms.

On load, [occlusion.js](./occlusion.js) also measures how much open space surrounds each vertex, using depth maps from 56 directions. This darkens the scalp under the hair, the neck and the folds of the ears. It is baked in the resting pose and does not change with the expression. If the display falls below about 24 frames per second, the viewer lowers its resolution while the picture moves and returns to full size when it stops.

## Talk and export

Open **GNM Head → Talk** beside the timeline. The browser only asks for microphone access when you tap **Live** or **Record**. Use HTTPS or localhost.

- **Live** moves the mouth as you speak. The microphone is not played through the speakers or saved. Tap Stop to disconnect.
- **Record** captures up to 10 seconds. Stop early and tap **Replay** to hear your voice with the animation. **Undo** restores the previous recording or import with its trim points. The bin clears both takes. Audio stays in memory on the device until you clear it, replace it or unload the page.
- **Import** opens a local audio file supported by your browser, up to 60 seconds and 12 MB. Drag the orange handles to trim, or slide the selection to choose another section. Clips can be 0.2 to 10 seconds long. **Trim silence** shortens the selection at both ends. **Reset** restores the first 10 seconds or the full take if shorter.
- Tap **Natural** to cycle through Big, Subtle and Natural movement. Replay and export use the same cut and expression settings.
- Open **Direct** to time a **Grin**, **Wink**, **Shock**, **Glance** or **Zoom**. Press play and tap the pads, or scrub to a moment and stack several reactions. Tap the same pad at the same time to remove it. Orange diamonds mark expressions and blue diamonds mark zooms.
- **Auto** places reactions on vocal accents, or spaces them across a silent scene. **Restart** plays from the beginning. **Undo** reverses the last edit, including Auto or Clear. Trimming hides cues outside the cut and keeps the others on the same words. Widen the cut to bring hidden cues back.
- Without audio, **Direct** opens a separate three-second silent scene. For the original fitted performance, return to **Voice** with no audio or silent cues selected. All three export options use the same scene.
- **Movie** saves the clip with sound. The default is a 640 × 640 WebM with VP8 video and Opus audio. Browsers without the required WebCodecs encoders use their native recorder if available, so the file may be MP4 or WebM.
- **GIF** saves a silent 360 × 360 loop on a light background.
- **Sticker** saves a silent 480 × 480 GIF with a transparent background. It keeps the viewing angle, recentres the portrait and softens zooms to leave room for the hair. GIF edges are either opaque or transparent. The receiving app decides how it displays the file.

After exporting, **Share** appears if the device supports sharing that file type. It opens the device share sheet. Downloads also work independently.

The face uses changes in loudness and energy across four frequency bands to approximate speech with jaw, lip and cheek shapes. Blinks and head motion are generated locally. There is no transcription or phoneme recognition. Select an expression before opening Talk to keep its brows and smile. Closing Talk restores the previous pose and playback. Closing the panel, switching model or hiding the page stops microphone access. Movie and GIF exports capture the portrait without the on-screen controls. Voice clips are separate from the GLB download.

## Read my mind

Open [the game](./#guess) or choose **Read my mind** on the animated head. Think of a real or made-up character and answer the questions. Keys Y, N and ? work too, as do 1 to 5 in the order Yes, Probably, Don’t know, Probably not, No.

[mind.js](./mind.js) keeps a probability for every character and asks the question expected to remove the most doubt. It tolerates wrong answers. When it loses, you can tell it who you were thinking of, and later rounds include that character. What it learns stays in this browser’s local storage until you choose **Forget what I’ve taught you**. Nothing is sent to a server, and the game only speaks with voices that run on the device.

Characters and questions live in [people.js](./people.js), one line per character. Run `node tools/check_mind.cjs` after editing it. The check plays every character twice, once with perfect answers and once with one answer in ten wrong or unsure.

## Body

Choose **Body**, or open [the page there](./#body), for a very lanky full-length version of the same portrait. Drag any part of him to pull him about, lift him off the floor or drop him. Pull a wrist or a boot past its normal reach and let go to feel the spring. You can stretch both arms at once. A quick tap pokes him, and dragging empty space orbits. On a phone he also leans, stumbles and flails as you tilt or shake it. iPhones ask for permission first, through **Tilt to move him**. On a computer, shaking the browser window does the same.

[body.js](./body.js) is a small spring-and-rod puppet that drives the skeleton on the graphics card. The head is the animated portrait, with its own hair, eyes and expressions. The body underneath is Google’s [GNM Body](https://google.github.io/GNM/body/) (Apache-2.0) with its limb bones lengthened. His proportions and clothes are invented, not measured. Motion readings are used on the device and never stored or sent.

Run `node tools/check_body.cjs` after changing the puppet. To rebuild the model, download the GNM Body and Head model files, install `numpy` and `scipy`, then run:

```bash
python tools/build_body.py gnm_body.npz gnm_head.npz Face-Hair.glb body.bin
```

## Mind the wall

Choose **Play**, or open [the game](./#play). Walls slide towards the lanky figure with a pose cut out of each one. Drag his hands, feet, head and hips to match before it arrives. He holds the pose you leave him in, and the rings turn green when a limb is in place. Once everything fits, let go and the wall speeds up for a time bonus. A miss sends him through the wall and costs one of three lives. Three walls in a row raise the multiplier, and five in a row win back a lost life.

[wall.js](./wall.js) holds the poses, rules and drawing. Each hole is traced from the same puppet the player moves, so every pose is reachable. The best score stays in this browser. Run `node tools/check_wall.cjs` after changing a pose or the puppet. It plays every pose and its mirror image, then 40 walls in a row.

## Fling

Choose **Fling**, or open [the game](./#fling). Drag anywhere to pull the lanky figure back from his hook, then let go. His arms stretch like rubber and he flies to the next hook, or past it. The dots show the first part of his path and turn green when he will catch something. Goo rises underneath, faster the higher he gets.

- Skipped hooks, somersaults and stars fill the bar. A full bar launches the rocket pants.
- Blue hooks slide and yellow ones break. Pink pads bounce him, and spiky balls knock him off his hook.
- The goo spits him out once per climb. The second time ends it.

[fling.js](./fling.js) starts with the rules, which need no browser, followed by the drawing and controls. The best climb stays in this browser. Run `node tools/check_fling.cjs` after changing the rules or the puppet. Three simulated players of different skill climb as far as they can, and it checks that the dotted path matches the real flight. [kit.js](./kit.js) holds the sounds, camera and sharing for the three full-body games.

## Keeper

Open [Keeper](./#keeper) and choose **Kick off**. Tap or click the ring before the ball arrives. The nearest glove stays up for the shot. Slide to follow a curling ball, or tap both rings in a double save. Each miss costs one of your three lives.

- A centred save in the final 0.3 seconds, when the ring turns pink, scores double. Every three consecutive saves raise the multiplier, up to 5×.
- Each round has five shots. The gold ball counts double and restores one missing life. Keep a clean sheet for another 500 points.
- On a keyboard use **Q A Z** on the left and **E D C** on the right, from top to bottom. **P** or **Escape** pauses and resumes. Switching away from the browser pauses a live match.
- At full time, share or download a match card with your score, streak and best save. The high score stays in this browser. The pose is kept in memory for the current match.

[keeper.js](./keeper.js) runs the shots and drives the existing skeleton. [stadium.js](./stadium.js) draws the ground, gloves, balls and match card. [match.js](./match.js) connects the controls, HUD and sound. Run `node tools/check_keeper.cjs` to check shot timing, scoring, glove alignment and recovery on narrow and wide goals.

## Lift Off

Choose **Lift** or [go straight to Hotel Yoshi](./#lift). You've got 30 seconds to power a hotel lift by farting. Hold anywhere in the lift or hold **Space** while the cat sleeps. Keep an eye on his ears.

- When the amber **!** appears, let go for an extra floor. Wait for the next snore before you start again. Three clean escapes in a row earn a double-speed rainbow fart.
- If Yoshi catches you, he rings the bell and drops the lift two floors. Release and wait for him to nod off.
- **P** or **Escape** pauses and resumes the ride. Switching away also pauses. Sound and your best floor are remembered in this browser.
- At checkout you can share or download the hotel incident report, including your longest fart. Share the challenge link to give a friend the same sequence of catnaps and a floor to beat.

[lift.js](./lift.js) runs the clock, reactions and pose. [hotel.js](./hotel.js) draws the lift, Yoshi and the report. [bellhop.js](./bellhop.js) handles input, sound and the 3D portrait. Run `node tools/check_lift.cjs` for the timing, scoring, pose and pause checks.

## Copy my face

On the GNM Head, tap **Copy my face** and allow the camera. Relax your face for a second while it learns how you look at rest. After that he follows your head, eyes, brows, lids, jaw and mouth. **Mirror** switches between a mirror image and his own left and right. **Reset face** learns your resting face again, which helps after moving the phone.

- **Record** counts down from three and films him upright (720 × 1280) for up to a minute. **Voice** adds the microphone and **Me too** shows your camera in the top half. Turn him, change the light or switch to Mesh while it runs. The clip opens in a preview to share or save, as MP4 where the browser can make one and WebM otherwise.
- He keeps eye contact while you look at the camera or at the screen. Only a clear look up or down moves his eyes.
- The camera is processed on the device. Only **Me too** includes your camera picture in the recording. A clip stays in the page until you save, share or send it for a paid render. The camera turns off on Stop, on leaving the tab, or when the page is hidden.
- [track-worker.js](./track-worker.js) runs MediaPipe's [Face Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/face_landmarker) in a background worker. The library and model (Apache-2.0) are in [mediapipe](./mediapipe) and load only when first used, about 8 MB. The library can report usage metrics to Google, so the worker blocks every request to another site.
- [track.js](./track.js) turns MediaPipe's 51 readings into the head's OpenXR shapes, removes your resting face and smooths the result. Run `node tools/check_track.cjs` after changing it. [tape.js](./tape.js) films him, and `node tools/check_tape.cjs` checks the framing.

## GNM Head fit

The same video was fitted with Google's [GNM Head](https://github.com/google/gnm) parametric model (Apache-2.0). GNM Prediction found dense landmarks on each frame and estimated an initial head. Its optimizer then solved one shared identity plus a per-frame expression and pose across the clip. The fit covers the face, eyes, teeth, tongue and neck. The skin is textured by projecting 18 clean frames of the video back onto the fitted mesh: front views plus both sides, leaving out frames where a hand covers the face or the mouth is wide open. Each texel takes its colour mostly from the frame that saw it most directly, and only where it was visible. About 64% of the skin was seen. The rest, mainly the back of the head and under the jaw, is filled by spreading the nearest seen colours across the mesh surface. The original GNM texture includes painted hair, eyebrows and a moustache. Photo mode adds a separate 3D hairstyle over the scalp. In Photo mode the viewer shades the iris, sclera and mouth interior procedurally. The gaze sliders rotate the eye joints alongside the eyelid shapes. The colour and reflections are artistic approximations.

[Download the GNM model](./gnm.glb). It is a standard rigged glTF with 18,437 vertices, a 2048 px skin texture, four joints (neck, head and both eyes) using GNM's own skinning weights, one expression morph target per fitted frame, GNM's 68 named [OpenXR face shapes](https://developer.android.com/develop/xr/jetpack-xr-sdk/arcore/face#blendshape-table) (`jaw_drop`, `lip_corner_puller_l`, `eyes_closed_r`, ...) as sparse morph targets, and a `Performance` animation. The named shapes let Unity, Unreal, Blender or any OpenXR face-tracking rig drive the head directly. Blender, three.js and other glTF viewers play it as is.

## Photo model

Photo mode adds a small amount of depth around the moustache and rounds the chin on the GNM mesh. The fitted changes affect the resting skin surface before facial expressions and joint animation. All three GNM views use a smoothed neck and a closed base that follows the shoulders. The Photo GLB includes these repairs and the extra hair across the crown. The original GNM file remains available to download in Clay and Mesh.

During the last turn, the viewer blends the eyelids towards their positions in neighbouring frames to correct a prolonged squint. This affects playback and rendered images and clips. Manual blinks and the animation tracks in both GLBs stay unchanged.

The 2048 × 2048 [skin map](./skin-detail.jpg) combines the multi-view texture with fine detail from a registered frontal frame of the original video. It includes additional hand-directed strands on the brows, lashes and moustache. [clean_skin.py](./tools/clean_skin.py) then removes the hair that the video projection painted on the neck and jaw, rebuilds the hidden part of the neck, and adds the ribbed collar and zip. These areas are reconstructions. To rerun it, start from the uncleaned map with `git show 9fa0340:skin-detail.jpg > skin-source.jpg`. The viewer falls back to the embedded texture if the detail map is unavailable. Both the Photo download and the command-line exporter include the refined geometry, skin texture and hair.

The viewer simulates skin highlights, corneal reflections and a soft shadow under the fringe. The lashes follow the upper lid as it closes. The distance between the lids controls how much light reaches each eye. The viewer blends the recorded eye rotations towards a common gaze direction. Talk adds small glances and blinks timed to the playback clock.

Lip movement controls the light on the teeth, tongue and gums. The jaw movement distinguishes the lower teeth from the upper row. The moving lashes and lighting effects appear in the viewer, PNGs, movies and GIFs. The GLB includes the new hairline and keeps the original animation tracks. When replacing the fitted mesh with a different vertex order, update the eyelid and lip landmarks in `view.js`.

## 3D hair

The viewer draws loose hairs, the moustache and the eyebrows as ribbons that face the camera ([strands.js](./strands.js)). A hair thinner than a pixel fades instead of breaking into dots. The moustache and brow hairs are rooted in the skin where the skin map is dark, so they move with each expression. In the GLB, the loose hairs are thin tubes and the moustache and brows remain part of the skin texture.

[hair.js](./hair.js) uses hand-shaped guides to form a curved side part, an off-centre crown whorl and tapered ends. A fixed random seed keeps the fine strands in the same positions across reloads and exports. The viewer shades the overall volume and uses a filtered texture for the finer highlights. The hair moves with the head joint during playback. Clay and Mesh show the repaired bust without the added hairstyle. The exported GLB uses vertex colours and a standard material so lighting varies between viewers.

To generate the same model offline, run `node tools/add_hair.cjs Face-Hair.glb` with Node 18 or newer. Choose an unused output path. Run `node tools/check_bust.cjs Face-Hair.glb` to check the exported hair and verify that the shoulder seam stays closed throughout the recording. Omit the path to test an in-memory export. Run `node tools/check_strands.cjs` to check the loose strands.

## Rebuild the GNM fit

To rebuild it, install [GNM](https://github.com/google/gnm) (`pip install -e ".[all]"`, Python 3.12+), then run the scripts in [`tools/`](./tools):

```bash
ffmpeg -i video.mp4 -t 8.3 -vf fps=5 -an clip.mp4
python tools/fit_and_save.py --input=clip.mp4 --output=fit.mp4 --fps=5   # writes fit.npz: parameters, camera and per-frame vertex projections
python tools/bake_texture.py fit.npz clip.mp4 skin.jpg --frames 0,1,2,9,10,16,17,18,25,26,27,28,29,30,31,32,33,34
python tools/build_glb.py fit.npz gnm.glb --fps 5 --texture skin.jpg
```
