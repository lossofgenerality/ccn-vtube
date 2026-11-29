# CCN VTube: development notes

*CCNV 1.0a12 · Updated 29 November 2026, 16:15*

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

4. **Testing.** Live camera testing is done by the owner. Development tests run in headless Chrome with `?demo=1` (synthetic motion), a fake camera, a sample VRM model and sample PNG layers; the pose arithmetic is checked with a synthetic Face Landmarker result (a 0.3 rad turn gives yaw 0.300, and −0.300 mirrored). Since CCNV 1.0a5, jitter is checked with 40 s of a simulated noisy face (resting blink score 0.30 ± 0.06, head tremor ± 0.03 rad, resting smile 0.35 ± 0.1, blinks every 4 s, one wink): the eyes must rest open and still, a resting smile must give no Happy, every blink must shut fully and the wink must stay one-sided. Since CCNV 1.0a6 it runs 60 s on three faces (steady: resting score 0.25 ± 0.04; noisy: 0.30 ± 0.08; noisy with sudden spikes of 0.15 in 3 % of frames, resting at 0.35), counting the frames in which a resting eye shows any closure, and the trembling of the irises. Since CCNV 1.0a7, two more: **a head bent 75° down** (2° of noise on every axis, the face lost in 20 % of frames, glitch frames turning the head 40°), measuring the shaking of nod, turn and tilt through the whole app loop; and **eyes held shut for 3 s** on a face whose blink score barely rises (0.30 → 0.45) while the lids' geometry closes, with blinks, a wink and 5 s of looking down, measuring the closure held, its trembling, false closures at rest and when looking down. Synthetic results carry a full set of 478 landmarks with the six points of each eye placed for the wanted opening. Since CCNV 1.0a8, a harsher bent head as well: 70° down with 5° of noise, readings flipping by 25° for 2 to 4 frames at a time, and the face lost for 0.3 to 1.4 s at a time; measured by the largest change of the shown head between two frames, and the share of frames changing by more than 3°. Since CCNV 1.0a9, winks with the other eye half-squinting (0, 50, 80 and 100 % of the way to the wink's own reading, in geometry and blink score alike), measuring the closure shown on the open eye during each wink and on both eyes during a blink. Since CCNV 1.0a10, the character library end to end: a model kept by 1.0a9 moved into the library, models added by file, by a dropped file and by address, switched with `]`, removed, kept across a reload, followed by the OBS view, and `?vrm=` in a fresh browser (as an OBS Browser Source), with a clear message for an address that cannot be read. Since CCNV 1.0a11, the voice effects in an OfflineAudioContext: a 220 Hz sine and a 150 Hz sawtooth through the pitch shifter at ±4, ±7 and ±12 semitones, the strongest frequency found by a plain DFT and the loudness measured over 10 ms windows; the robot voice's two side tones (160 and 280 Hz for 220 Hz in); and the live chain with a fake microphone (the changed track used for recordings only while an effect is on). Since CCNV 1.0a12, arms: known directions passed to a VRM model and to the built-in sample, checked by the bones' world directions after easing (within 0.1°), finger bends (an open hand about 8°, a closed one about 100°), and the solver on a synthetic MediaPipe pose, unmirrored and mirrored. The Pose and Hand models themselves cannot be downloaded in the development sandbox, so live arm tracking is first tested by the owner. Real data from the owner's camera can be recorded with **Record tracking data** (section 8 of the controls) and replayed through `process`. Updates are tested by serving the app, letting its service worker install, changing `sw.js` and `index.html` behind it, bringing the page back to the screen, and checking that the update bar appears and that **Update now** brings the new version.

5. **Updating the vendored libraries.** `npm i three @pixiv/three-vrm @mediapipe/tasks-vision`, then copy the files listed in `NOTICE.md` into `vendor/`, and change the cache name in `sw.js`.

---
© Computational Classnotes · CC BY-NC-SA 4.0
