# CCN VTube: development notes

*CCNV 1.0a4 · Updated 29 November 2026, 02:45*

1. **The arrangement.** One page, `index.html`, with ES modules and no build step.

   1.1. `src/tracker.js`: the camera and MediaPipe Face Landmarker; turns each frame into one **pose** (yaw, pitch, roll, blinks, mouth shapes aa/ih/ou/ee/oh, smile, brows, gaze), with mirroring and smoothing; also the demo motion.

   1.2. `src/audio.js`: microphone level and a rough vowel colour from the spectrum.

   1.3. `src/render3d.js`: three.js and three-vrm; the user's VRM, or the built-in sample avatar.

   1.4. `src/render2d.js`: the built-in 2D character, or the user's layered PNG rig.

   1.5. `src/app.js`: the frame loop; joins the pose, the microphone and the expressions; draws the stage (background, avatar, sparkles); the OBS view, recording, keys, fast mode and installation.

   1.6. `src/store.js`: settings in localStorage, the user's files in IndexedDB.

   1.7. `sw.js`: the service worker: the app's files network-first, the face model cache-first.

2. **The OBS view and the main window** talk through a BroadcastChannel named `ccn-vtube`. Whichever window is tracking sends the pose, and the other uses it while it is fresher than 0.6 s; expressions travel both ways; settings and files go from the main window to the OBS view. Opening the OBS view moves the camera into it (the window OBS captures must keep drawing even when the main window is hidden); an OBS view that hears no pose for 1.5 s starts its own camera, unless `cam=0`.

3. **Adding a renderer** (for example a Live2D one): give it `canvas`, `setSize(w, h, pixelRatio)`, `update(pose, expr, dt)` and `render()`, as the two present renderers have, and add it to the avatar choice in `app.js`.

4. **Testing.** Live camera testing is done by the owner. Development tests run in headless Chrome with `?demo=1` (synthetic motion), a fake camera, a sample VRM model and sample PNG layers; the pose arithmetic is checked with a synthetic Face Landmarker result (a 0.3 rad turn gives yaw 0.300, and −0.300 mirrored).

5. **Updating the vendored libraries.** `npm i three @pixiv/three-vrm @mediapipe/tasks-vision`, then copy the files listed in `NOTICE.md` into `vendor/`, and change the cache name in `sw.js`.

---
© Computational Classnotes · CC BY-NC-SA 4.0
