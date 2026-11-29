# CCN VTube: reference of every function

*CCNV 1.0a12 · Updated 29 November 2026, 16:15*
*By Dara O Shayda and Hikari Noor Hoshino (星野ヌール) · AI System Programming Laboratory*

1. **What this document is.** Every function, method, event handler and message of CCN VTube, file by file, with what it takes, what it gives back, what it changes, and who calls it. Angles are in radians and times in seconds unless a name says `Ms`. "Pose" and "expression weights" are defined once in section 2 and used throughout.

2. **The two shared records.**

   2.1. **The pose** (made by `neutralPose`, read by both renderers). Fields:

      2.1.1. `yaw`, `pitch`, `roll`: the head's turn, nod and tilt. After mirroring, positive `yaw` turns the avatar towards the viewer's right; positive `pitch` lowers the face; positive `roll` tilts it.

      2.1.2. `blinkL`, `blinkR`: 0 open … 1 shut, for the avatar's own left and right eye after mirroring.

      2.1.3. `aa`, `ih`, `ou`, `ee`, `oh`: the five mouth shapes (VRM visemes), each 0 … 1.

      2.1.4. `smile`, `browUp`, `browDown`: 0 … 1.

      2.1.5. `gazeX`, `gazeY`: −1 … 1; positive is towards the viewer's right and upwards.

      2.1.6. `tracked`: true when the pose came from a face (camera, demo, or the other window), false when idle.

   2.2. **The expression weights**: an object `{ neutral, happy, angry, sad, surprised, relaxed }`, each 0 … 1, faded by the frame loop towards the chosen expression (1) and away from the others (0).

3. **`src/tracker.js`: face tracking.**

   3.1. **`MODEL_URL`** (constant): the address of Google's `face_landmarker.task` (float16). Kept by the service worker after the first download.

   3.2. **`class BlinkCalibrator`**: eye closure calibrated to each face while it is tracked (CCNV 1.0a6; the fixed thresholds of 1.0a2–1.0a4 made eyes squint and flicker, and the first calibration of 1.0a5 still let a noisy face's eyes twitch).

      3.2.1. Fields, per eye: `mu` and `v`, the running mean and variance of the open-eye score (its resting level and how much it trembles there); `ceil`, the shut level; `high`, how long the score has been held above rest.

      3.2.2. **`closure(i, v, dt)`** → 0 … 1 for eye `i` (0 left, 1 right) from its raw score `v`. A score below the resting level plus the larger of 0.12 and three spreads counts as resting and updates the mean and variance (k = 0.5, about 2 s; the spread kept between 0.02 and 0.1). Only a score held above that for over 20 s is taken as a new resting level (k = 0.2); before CCNV 1.0a7 it was 1.5 s, which turned eyes held shut into the new "open" and reopened the avatar's eyes (The Bugz, Bug 7). The shut level follows higher scores at once (k = 10) and sinks over about a minute (k = 0.017), at least 0.25 above rest. The eye starts to close at the resting level plus the larger of four spreads and 0.3 of the way to shut, and is shut at nine-tenths of the way, with a smooth step; closures under 0.12 count as none.

      3.2.3. **`update(l, r, dt)`** → `[left, right]`. When the two closures differ by less than 0.15 they are drawn to their mean (no stray half-winks); from 0.35 apart each eye keeps its own (0.25 and 0.6 before CCNV 1.0a9).

   3.3. **`class OneEuro`** (internal): the One Euro filter (Casiez, Roussel and Vogel, 2012). **`filter(v, dt, calm = 0)`** → the smoothed value: the cut-off frequency is `minCutoff` plus `beta` times the smoothed speed of change, so a still value is smoothed hard and a moving one followed quickly; `calm` (0 … 1, CCNV 1.0a8) lowers `minCutoff` by up to 65 % and `beta` by up to 85 %. **`alpha(cutoff, dt)`** (static) → the smoothing fraction for a cut-off frequency.

   3.3a. **`class EyeCloser`** (CCNV 1.0a7): the eyes' final closure, from the lids' geometry and the calibrated blink score together, with hysteresis.

      3.3a.1. Fields: `cal` (a `BlinkCalibrator`), `open` (each eye's learnt open aspect ratio), `shut` and `held` (each eye's state).

      3.3a.2. **`geo(i, ear, pitch, dt)`** → the geometric closure of eye `i`, or `null` without landmarks. The open ratio is learnt from the first reading, then follows higher readings within about a second (k = 1.5) and sinks only very slowly (k = 0.011, about a minute and a half), so a shut eye never becomes the new "open"; it is learnt only while the head is nearly level and the eye open. Bending the head down narrows the lids as the camera sees them, so the expected opening is lowered by up to 30 % with the nod (fully at 0.6 rad, about 35°). Closure: 0 at 82 % of the expected opening, 1 at 45 %.

      3.3a.3. **`update(bl, br, earL, earR, pitch, dt)`** → `[left, right]`, 0 open … 1 shut.

         - Each eye's own closure: 70 % geometry and 30 % calibrated blink score (the blink score alone without landmarks).
         - The two drawn together when they differ a little: fully under a gap of 0.15, not at all from 0.35 (1.0a5–1.0a8: 0.25 and 0.6, which pulled the open eye of a wink towards the shut one).
         - **The pair** (CCNV 1.0a9): an eye becomes shut above 0.6 and open again below 0.35. When one eye shuts while the other's own closure is below 0.5, it is a **wink**: the other eye is **held** open (shown 0, its squint hidden) until its own closure passes 0.85 (truly shut too) or the winking eye opens. A blink closes both within a frame or two, so the second eye passes 0.85 at once and joins. Most people half-squint the other eye when they wink; before 1.0a9 that squint and the tracker's noise shut both eyes (The Bugz, Bug 9).
         - Shown: 1 while shut; 0 while held; otherwise 0 below 0.3 and at most 0.6 above it (a squint). The fields `shut` and `held` keep the two eyes' states.

   3.4. **`neutralPose()`** → a new pose with every number 0 and `tracked` false. Called by `poseFromResult`, `demoPose`, the frame loop (idle), and at start-up.

   3.5. **`poseFromResult(result)`** → a raw pose, or `null` when no face was found.

      3.5.1. Takes one Face Landmarker result for video: `faceBlendshapes` (52 named scores) and `facialTransformationMatrixes` (4 × 4, column-major).

      3.5.2. Head angles: the matrix is decomposed (scale removed) into a quaternion, then into Euler angles in order XYZ, giving `pitch` (x), `yaw` (y) and `roll` (z): the order in which the renderers turn the bones. (CCNV 1.0a1–1.0a6 used the order YXZ, which is singular at a nod of 90°: with the head bent 70–85° down it magnified 2° of tracking noise into 6–17° of shaking; The Bugz, Bug 6.)

      3.5.2a. **`poseFromResult(result, aspect)`** also measures each eye's opening from the landmarks: `earL` and `earR`, by **`eyeAspect(lm, idx, aspect)`** → the eye aspect ratio (Soukupová and Čech, 2016): the mean of the two lid-to-lid distances over the corner-to-corner width, with x scaled by `aspect` (the picture's width over its height). The six landmarks of each eye: right 33, 160, 158, 133, 153, 144; left 362, 385, 387, 263, 373, 380 (the subject's own sides). About 0.25–0.35 open, under 0.1 shut. `null` when the landmarks are missing.

      3.5.3. Mouth: `aa` from `jawOpen` without funnel or pucker; `oh` from jaw with funnel; `ou` from pucker with the jaw closed; `ee` from mouth stretch and smile with the jaw closed; `ih` from jaw with smile. Each clamped to 0 … 1.

      3.5.4. Brows from `browInnerUp`, `browOuterUp*` and `browDown*`; gaze from the eight `eyeLook*` scores; the blinks are left as raw scores, for `FaceTracker` to calibrate (it needs the passing of time).

      3.5.5. The result is in the camera's own sense (not mirrored, not smoothed). Called by `FaceTracker.update`.

   3.6. **`mirrorPose(p)`** → a new pose in which `yaw`, `roll` and `gazeX` change sign and the two blinks change places, so that the avatar moves as the user's reflection would. Called by the frame loop when **Mirror** is ticked.

   3.7. **Smoothing.**

      3.7.1. **`class PoseFilter`**: one One Euro filter per channel of the pose. **`new PoseFilter(steady)`** and **`setSteadiness(steady)`**: `steady` 0 … 1 (the **Steadiness** slider, default 0.5) lowers every minimum cut-off by up to 80 %. Base settings (minimum cut-off in Hz, beta): head 1.6, 0.6; gaze 0.8, 0.3; blinks 5, 3 (still quick, since beta raises the cut-off as the eye moves); mouth, smile and brows 3.5, 2. **`apply(p, dt, calm = 0)`** → the filtered pose (the head's three angles with the given `calm`); then dead zones: mouth shapes and brows below 0.06 count as 0, and gaze within 0.12 of centre counts as looking ahead (beyond it, rescaled), so a resting face and resting eyes stay still.

      3.7.2. **`smoothPose(cur, target, dt)`** → a new pose eased from `cur` towards `target` (k = 16 for head and gaze, 28 for the face); used by the frame loop to pass gently between sources (camera, demo, the other window, idle).

      3.7.3. **`smileToHappy(smile)`** → how much a tracked smile counts as the Happy expression: 0 up to a smile score of 0.55 (a resting mouth often scores 0.2 … 0.4), rising with a smooth step to 0.6 at 0.9. Before CCNV 1.0a5, 70 to 80 % of every smile score became Happy; VRoid models close their eyes and change the whole face for Happy, so a trembling resting smile made the face squeeze and rattle.

   3.8. **`class FaceTracker`**: the camera and the Face Landmarker.

      3.8.1. **`new FaceTracker(videoEl)`**: keeps the given `<video>` element (made inline and muted) for the camera picture. Fields: `landmarker`, `stream`, `running`, `raw` (last pose), `halfRate` (set by fast mode), `eyes` (an `EyeCloser`), `filter` (a `PoseFilter`), `lostFor`, `last` and `glitches` (for the hold-over and the glitch guard).

      3.8.2. **`async start()`**: asks for the camera (640 × 480, 30 frames a second, the front camera); plays it into the video element; on first use loads the vendored MediaPipe WebAssembly and creates the Face Landmarker (VIDEO mode, one face, blendshapes and matrices on), first on the GPU, then on the CPU if the GPU is refused. If the model cannot be downloaded, it stops the camera and throws an error saying that an internet connection is needed the first time. Throws the browser's own error (for example `NotAllowedError`) when the camera is refused. Called by `startCamera` in `app.js`.

      3.8.3. **`stop()`**: stops every camera track, clears the video and the last pose, and sets `running` to false. Called by the camera button, by the OBS button, and by `start` on failure.

      3.8.3a. **`process(res, nowMs, aspect)`** → the smoothed pose, kept in `raw` (separate from `update` so that it can be tested with synthetic results).

         - **Hold-over:** when no face is found, the last pose is held for 1.0 s (0.6 s in 1.0a7) before `raw` becomes `null`.
         - **Median of recent detections** (CCNV 1.0a8): the head's three angles are each the median of the latest three detections, or five when the head is bent beyond 0.5 rad (about 29°), so single bad detections, and readings flipping between two values, never reach the avatar. (1.0a7 ignored up to two jumps of over 20° and accepted the third, so a reading flipping back and forth still shook: The Bugz, Bug 8.)
         - **Limits:** nod −0.9 … 1.1 rad, turn ±1.1, tilt ±0.8.
         - **Calm for a bent head:** `calm` = 0 up to a nod of 0.45 rad (about 26°), rising to 1 at 0.95 rad (about 54°), passed to `filter.apply`.
         - **Eyes:** `eyes.update`; gaze held still in proportion to the eyes' closure. Then `filter.apply(p, dt, calm)`.
         - While `rec` is an array, each detection is also passed to `record`, and the pose shown is added to it.

      3.8.3b. **`record(nowMs, res, p)`** (CCNV 1.0a8, diagnostics): adds one entry to `rec`: `t` (ms), `face` (found or not), and when found `matrix` (the 16 numbers of the head matrix), `scores` (the blink, squint, jaw, smile, inner-brow and gaze scores), `ear` (the two eye openings), `read` (turn, nod and tilt as read) and `out` (turn, nod, tilt and the two eye closures as shown). Numbers only, rounded to four places: never an image.

      3.8.4. **`update(nowMs)`** → the latest raw pose, or `null`. Does nothing until the camera is running and the video has a frame; in fast mode it detects on every second call only; it skips frames the camera has not yet replaced; otherwise it runs `detectForVideo` and passes the result to `process`, with the picture's aspect. A detection error is logged and the previous pose kept. Called by the frame loop.

   3.9. **`demoPose(t)`** → a pose made from sines of the time `t`: slow head movement, a blink every 3.7 s, speech in bursts, smiles, brows and gaze. Used by **Demo motion**, by `?demo=1`, and by every development test.

3a. **`src/body.js`: arms and hands** (CCNV 1.0a12).

   3a.1. **`POSE_URL`, `HAND_URL`** (constants): Google's Pose Landmarker (lite) and Hand Landmarker models (Apache 2.0), kept by the service worker after the first download. **`FINGERS`**: each finger's four hand landmarks.

   3a.2. **`toAvatar(p, mirror)`** → a MediaPipe world point (metres; x to the picture's right, y down, z away from the camera) in the avatar's space (x to the avatar's left as the viewer sees it, y up, z towards the viewer); with `mirror`, x reflected.

   3a.3. **`solveHand(world, side, mirror)`** → `{ dir, palm, curl }`: the hand's direction (wrist → base of the middle finger), the way its palm faces (index base × little-finger base, its sign by the avatar's side), and each finger's bend at its three joints (radians, at most 1.7).

   3a.4. **`solveBody(pose, hands, mirror)`** → `{ L, R }`, the avatar's sides: each `{ upper, lower, vis, hand }`: the upper arm's and forearm's directions, how far they can be trusted (the least visibility of shoulder, elbow and wrist), and the hand when found. In a mirror the subject's left arm drives the avatar's right. Each hand found is matched to the nearer pose wrist in the picture (within 12 % of it); the hand model's own left and right labels are not trusted, since they assume a mirrored picture.

   3a.5. **`class BodyTracker`**: **`load()`** creates both landmarkers (GPU, else CPU) the first time; throws if the models cannot be downloaded. **`update(video, nowMs, slow)`**: pose on even frames, hands on odd ones (every sixth frame each in fast mode). **`solve(mirror)`** → `solveBody` of the latest results.

   3a.6. **`packBody(b)`, `unpackBody(b)`**: the solution as plain arrays and back, for the BroadcastChannel.

   3a.7. **`demoBody(t)`** (in `src/tracker.js`): synthetic arms for the demo and the tests: the avatar's left arm waving, its right reaching forward, the hands opening and closing.

4. **`src/audio.js`: microphone lip-sync.**

   4.1. **`class MicLipSync`**. Fields: `level` (0 … 1, the mouth opening from the voice), `bright` (0 dark … 1 bright, the colour of the sound), `gain` (the sensitivity slider), `on`.

   4.2. **`async start()`**: asks for the microphone with echo cancellation, noise suppression and automatic gain; connects it to an analyser (1024-point FFT). Throws when refused. Called by the microphone button.

   4.3. **`stop()`**: stops the microphone, closes the audio context, sets `level` to 0. Called by the microphone button.

   4.4. **`track`** (getter) → the microphone's audio track, or `null`. Used by `toggleRecord` to put the voice into a clip.

   4.5. **`update(dt)`** → `level`.

      4.5.1. Measures the loudness (root mean square) of the latest 1024 samples; anything below 0.012 is treated as room noise and keeps the mouth shut.

      4.5.2. Opens quickly (k = 40) and closes a little more slowly (k = 14), so speech does not flicker.

      4.5.3. Computes the spectral centroid between 200 Hz and 4 kHz and maps 700 … 2500 Hz onto `bright`, smoothed. The frame loop uses `bright` to share the opening between `ou` (dark), `aa` (middle) and `ee` (bright).

      4.5.4. Returns 0 when the microphone is off. Called once per frame.

   4.6. **Voice effects** (CCNV 1.0a11).

      4.6.1. **`buildEffects()`**: on each microphone start, loads `src/pitch-worklet.js` and builds the chain microphone → pitch shifter → gain → a stream for recordings (and the speakers when asked). Lip-sync keeps reading the untouched voice. Without AudioWorklet support, effects are simply off.

      4.6.2. **`setEffect({ semitones, robot })`**: the pitch ratio 2^(semitones/12) (−12 … +12) and the robot voice (a 60 Hz ring modulator, with its loudness made up by 1.5). May be called before the microphone starts.

      4.6.3. **`setPlayback(on)`**: plays the changed voice on the device's speakers, for OBS to capture; headphones are needed, or the voice feeds back.

      4.6.4. **`effectOn`** (getter): an effect is chosen. **`track`** (getter, changed): the changed voice while an effect is on, otherwise the microphone as it is; used by recordings.

   4.7. **`src/pitch-worklet.js`: `CCNPitchShifter`** (the AudioWorklet processor `ccn-pitch-shifter`). Parameters `ratio` (0.5 … 2) and `ring` (Hz, 0 off). The voice is written into a ring buffer and read back by two heads, each moving at the ratio and faded in and out with a sin² window over a 40 ms grain, half a grain apart so that the fades always sum to one. **`restart(head, other, ratio)`**: when a head ends its grain, it starts again where the next 6 ms of the voice best match what the other head is about to play (a search over 12 ms), so the two stay in phase (a simple form of WSOLA). Before this matching, the two heads partly cancelled: in the test, with a pure tone, the loudness fell by 3 dB and wobbled by about 40 %, and the pitch read 2–5 % off; with it, pitch is exact (220 Hz → 277, 330, 175, 147, 440, 110 Hz for +4, +7, −4, −7, +12, −12 semitones) and the wobble about 2 %. **`at(delay)`**: the buffer, `delay` samples behind the writer, interpolated. **`process`**: one block of 128 samples, then the ring modulator.

5. **`src/render3d.js`: the 3D avatar.**

   5.1. **`toonGradient()`** (internal) → a three-step greyscale texture (nearest filtering) that gives the built-in avatar its cel-shaded look.

   5.2. **`buildSampleAvatar()`** (internal) → `{ root, body, neck, head, eyes, mouth, smileLine, cheeks, headY }`.

      5.2.1. Builds the original CCN 3D avatar from simple shapes: an indigo top with a gold collar and badge, arms at the sides, a neck pivot, and a head with an indigo bob (a cap, two side locks, a five-lock fringe), a gold star hair-clip, two eyes (white, blue iris, pupil, highlight, lash line), brows, a mouth, a closed-mouth smile line and two cheeks.

      5.2.2. `eyes` is a list of `{ g, iris, lash, brow, side }`; `side` −1 is the avatar's right eye (on the viewer's left). `headY` (1.36 m) is the height the camera aims at.

   5.3. **`class Renderer3D`**. Fields: `canvas` (its own, not on the page), `renderer`, `scene`, `camera` (28° field of view), `sample`, `vrm` (the loaded model or `null`), `headY`, `zoom`, `height`.

   5.4. **`new Renderer3D()`**: creates a transparent WebGL renderer (sRGB output), a hemisphere light and a key light, the built-in avatar, and a glTF loader with the VRM plug-in.

   5.5. **`setSize(w, h, pixelRatio)`**: sets the drawing size and pixel ratio, and the camera's aspect. Called by `resize`.

   5.6. **`async loadVRM(arrayBuffer)`** → the VRM.

      5.6.1. Parses the file; throws "This file holds no VRM avatar." if it is plain glTF.

      5.6.2. Removes unused vertices, combines skeletons, turns VRM 0.x models to face the camera, and switches off frustum culling (so nothing vanishes at the edges).

      5.6.3. Replaces any earlier model, hides the built-in avatar, measures the head bone's height into `headY`, and switches off the model's own look-at updating (gaze is set by `updateVRM`). Called by `showVRM`, `addVRM` and `restoreFiles` in `app.js`.

   5.7. **`unloadVRM()`**: removes and disposes of the model, shows the built-in avatar again, restores `headY`. Called by `loadVRM`, and when the built-in sample is chosen (`showVRM(null)`).

   5.8. **`frame()`**: places the camera 1.15 m ÷ `zoom` in front, at the head's height less 5 cm, moved by `height`, looking straight ahead. Called by `update`.

   5.9. **`update(pose, expr, dt, body = null, bodyOn = false)`** (the last two from CCNV 1.0a12): advances the clock, frames the camera, computes a breathing offset, and calls `updateVRM` or `updateSample`. Called once per frame.

   5.10. **`updateVRM(p, expr, dt, breathe)`** (internal):

      5.10.1. Bones (normalised): head 60 % of the pose's angles, neck 30 %, spine 12 % of the turn with breathing, chest breathing; upper arms lowered 1.2 rad to the sides, forearms slightly bent.

      5.10.2. Expressions: `aa`, `ih`, `ou`, `ee`, `oh`; `happy` is the larger of the chosen weight and `smileToHappy(smile)`; `blinkLeft` and `blinkRight` are reduced as Happy grows (to nothing at two-thirds), because a VRoid model's Happy already closes the eyes and a blink on top squeezes them and distorts the face; `angry`, `sad`, `surprised`, `relaxed` from the weights. Names a model lacks are ignored by three-vrm.

      5.10.3. Gaze: look-at yaw `gazeX` × 14° and pitch `gazeY` × 10° (20° and 15° before CCNV 1.0a6, which magnified the irises' trembling). Then `vrm.update(dt)` (spring bones, constraints, expressions).

   5.11. **`updateSample(p, expr, breathe)`** (internal):

      5.11.1. Head 70 % of the angles, neck 25 %, body 10 % of the turn and 8 % of the tilt, breathing.

      5.11.2. Happiness is the larger of the chosen weight and `smileToHappy(smile)`. Each eye's height shrinks with the larger of its blink, happiness (55 %) and relaxation (50 %), never below 8 %; surprise widens it. Irises follow the gaze. Brows rise with `browUp` and surprise, fall with `browDown` and anger, and tilt for anger (inner ends down) and sadness (inner ends up).

      5.11.3. The mouth opens with `aa`, `oh`, `ih` and surprise, widens with `ee` and happiness, narrows with `ou` and `oh`; when shut, a smile line shows instead, turned down for sadness or anger. Cheeks redden with happiness.

   5.11a. **Arms and hands** (CCNV 1.0a12).

      5.11a.1. **`buildArmRig(vrm)`**: at load, from the model's rest pose (the T-pose of its normalised bones), learns each upper arm's and forearm's rest direction and each hand's rest direction and palm (facing down) in the bone's own frame, and, for every finger bone (thumb: metacarpal, proximal, distal; others: proximal, intermediate, distal), the axis about which it bends towards the palm (its direction × the palm).

      5.11a.2. **`aimLocal(node, restLocal, dirWorld)`** → the rotation that points a bone along a world direction, given its parent's present orientation. **`frameLocal(node, restDir, restPalm, dirWorld, palmWorld)`** → the rotation that turns a hand's rest frame into the asked-for one.

      5.11a.3. **`poseVRMArms(rig, body, k)`**: for each side, eases (slerp, fraction `k`) the upper arm, forearm, hand and every finger towards the tracked directions and bends when the arm's `vis` exceeds 0.5, otherwise back to rest (arms down at 1.2 rad, forearms slightly bent, fingers a natural 0.15 rad); the thumb bends at 70 %. Tested: bones point within 0.1° of their targets.

      5.11a.4. **The built-in sample** has a shoulder pivot (upper arm), an elbow pivot (forearm) and a hand on each side, aimed with `aimLocal` from a rest direction straight down; a closed hand is drawn a little smaller.

      5.11a.5. **Framing:** while arm tracking is on (`bodyOn`), **`frame()`** steps the camera back by up to 75 % and lowers its aim by 0.2 m, easing over about a quarter of a second, to show from the waist up.

   5.12. **`render()`**: draws the scene into its canvas. Called once per frame.

6. **`src/render2d.js`: the 2D avatar.**

   6.1. **`LAYERS`** (constant): `base`, `eyesOpen`, `eyesClosed`, `mouthClosed`, `mouthHalf`, `mouthOpen`: the names of the artwork layers, used for the inputs, the storage keys (`layer:<name>`) and drawing.

   6.2. **`class Renderer2D`**. Fields: `canvas`, `ctx`, `source` (`builtin` or `layers`), `layers` (name → image), `zoom`, `height`, `bounce` (0 … 1, the speaking hop).

   6.3. **`setSize(w, h, pixelRatio)`**: sets the canvas size in device pixels. Called by `resize`.

   6.4. **`setLayer(name, bitmap)`**: keeps an image for a layer, or removes the layer when `bitmap` is empty. Called when a file is chosen, on restore, and by **Forget my artwork**.

   6.5. **`hasLayers`** (getter) → true when a base layer is present; without it, the built-in character is drawn even if **My artwork** is chosen.

   6.6. **`update(pose, expr, dt)`**: keeps the pose and weights and eases `bounce` towards 1 while the mouth is open beyond 0.25 (k = 10). Called once per frame.

   6.6a. **Arms on the built-in 2D character** (CCNV 1.0a12): `update(pose, expr, dt, body, bodyOn)` eases each arm's two segments towards the tracked directions (their x and y, so an arm pointing at the viewer looks shorter) or to hanging; **`drawArms(S)`** draws them as thick rounded sleeves with a hand (smaller when closed), over the body and under the head, only while arm tracking is on; the character is drawn 30 % smaller and a little higher, to show the arms. The layered artwork rig has no arms.

   6.7. **`render()`**: clears the canvas and calls `drawLayers` or `drawBuiltin`. Called once per frame.

   6.8. **`drawLayers()`** (internal): fits the base into 95 % of the canvas (times `zoom`), stands it on the bottom edge, moves it with the head's turn and nod and hops it while speaking; tilts it about a point low in the figure by half the head's tilt; narrows it slightly as the head turns; breathes. Draws the base, then **eyes closed** when the larger blink (or happiness × 0.7) passes 0.5, otherwise **eyes open**; then **mouth open** above 0.45, **mouth half** above 0.15 (or the nearest present), otherwise **mouth closed**. A missing layer is skipped.

   6.9. **`drawBuiltin()`** (internal): draws the original CCN 2D character with paths, scaled to the canvas and `zoom`:

      6.9.1. the body (indigo top, gold collar and badge) moving a quarter as much as the head;

      6.9.2. the head turned, nodded and tilted, with parallax: back hair −0.15, face 0.15, features 0.35, fringe 0.45 of the turn, so it seems to have depth;

      6.9.3. cheeks, eyes (white, iris, pupil, highlight, lash), closing as in 5.11.2, drawn as a smiling arc when shut with happiness, otherwise a downward arc;

      6.9.4. brows raised, lowered and tilted as in 5.11.2 (on the canvas a positive angle turns clockwise, so the tilt has the opposite sign to 3D: the fix of 00:25);

      6.9.5. the mouth as in 5.11.3, with a tongue when open; the fringe and the gold star hair-clip on top.

7. **`src/store.js`: what is kept on the device.**

   7.1. **`DEFAULTS`** (constant): `vrmId` null (CCNV 1.0a10), `voiceFx` `'0'`, `pitch` 0, `voiceOut` false (1.0a11), `body` false (1.0a12), `mode` `3d`, `src2d` `builtin`, `bg` `transparent`, `mirror` true, `showCam` false, `demo` false, `micGain` 2.5, `steady` 0.5, `zoom` 1, `height` 0, `fast` `auto`, `sparkles` false.

   7.2. **`loadSettings()`** → the settings from localStorage (key `ccn-vtube-settings`) laid over `DEFAULTS`; the defaults alone if storage is unreadable.

   7.3. **`saveSettings(s)`**: writes the settings; silently does nothing where storage is refused (private browsing).

   7.4. **`db()`** (internal) → a promise of the IndexedDB database `ccn-vtube` (version 1, one store `files`), opened once.

   7.5. **`tx(mode, fn)`** (internal) → a promise of the result of `fn(store)` once its transaction completes.

   7.6. **`putFile(key, value)`**, **`getFile(key)`** → value or `undefined`, **`delFile(key)`**: keep, read and forget a file. Keys: `vrmList` and `vrm:<id>` (the character library, 8.11; before CCNV 1.0a10 a single model under `vrm`) and `layer:<name>` (the image file). Errors are logged, never thrown.

8. **`src/app.js`: the application.**

   8.1. **Start-up.** Reads the settings, then the address: `view=obs` (the OBS view), `bg=<background>`, `avatar=2d|3d`, `demo=1|0`, `cam=0` (the OBS view never starts its own camera), `vrm=<web address of a model>` (CCNV 1.0a10). Creates the tracker, the microphone, both renderers and the BroadcastChannel `ccn-vtube`; then `reflect`, `resize`, `restoreFiles` and the first frame. The OBS view starts its own camera after 1.5 s if no pose has arrived and neither `cam=0` nor the demo is set.

   8.2. **`$(id)`** → `document.getElementById(id)`.

   8.3. **`toast(msg, ms = 3500)`**: shows a short message at the bottom of the stage for `ms` milliseconds.

   8.4. **`persist()`**: saves the settings; in the main window also sends them to the OBS view (message `settings`).

   8.5. **`resize()`**: measures the stage; chooses the pixel ratio (fast mode: at most 1, and no more than 540 pixels high; otherwise the screen's, at most 2); sizes the stage and both renderers; sets the tracker's half rate; shows or hides the fast-mode badge. Called by a ResizeObserver, by `setFast`, and on new settings in the OBS view.

   8.6. **`setFast(on, why)`**: switches fast mode, resizes, and shows `why` as a toast. Fast mode starts on for coarse pointers (phones and tablets) when set to Automatic.

   8.7. **`drawBackground(ctx, w, h, t)`**: paints the background: nothing (transparent), flat green `#00b140` or blue `#0047bb`, the dusk or night gradient, or the studio glow; the night sky has 70 twinkling stars at fixed places.

   8.8. **`starPath(ctx, x, y, r)`**: traces a five-pointed star of outer radius `r` (inner 42 %).

   8.9. **`drawSparkles(ctx, w, h, t)`**: 16 stars (8 in fast mode), gold and white, circling the avatar and twinkling.

   8.10. **`loop(now)`**, the frame loop, once per screen refresh:

      8.10.1. measures the frame rate every half second; in Automatic, switches fast mode on after 2.5 s below 22 frames a second;

      8.10.2. chooses the pose's source, in order: the demo; this window's camera (mirrored if ticked); a pose from the other window less than 0.6 s old; otherwise idle (a slight sway and a natural blink every 2.5 to 5.5 s);

      8.10.3. adds the microphone: the mouth opens to at least the voice's level, shared between `aa`, `ee` and `ou` by its brightness;

      8.10.4. smooths the pose (`smoothPose`); when the camera runs but the face is lost for over a second, it drifts slowly towards rest (at 8 % of the usual pace, CCNV 1.0a8) instead of snapping there; sends it to the other window when it came from a camera or the demo; shows the source in the corner;

      8.10.5. fades the expression weights (k = 8);

      8.10.6. updates and draws the chosen renderer; paints the stage: background, avatar, sparkles; publishes `window.__vtube` (frame rate, source, mode, fast mode, pose, model and layers) for testing.

   8.11. **The character library** (CCNV 1.0a10). Several VRM models are kept on the device: their list under the key `vrmList` (each `{ id, name, size, added, url }`) and each model's bytes under `vrm:<id>`; the chosen one is the setting `vrmId` (`null`: the built-in sample). `library` holds the list; `vrmFromURL` the web address of the model shown, when it came from one.

      8.11.1. **`showVRM(id)`** → true when shown: opens the model from the device (or the built-in sample for `null`) and names it in the panel.

      8.11.2. **`chooseVRM(id)`**: `showVRM`, then makes it the chosen one, switches to 3D, and tells the OBS view (message `useVRM`).

      8.11.3. **`addVRM(buf, name, url = null)`**: opens a model (refusing a file that is not VRM), asks the browser to keep the site's storage (`navigator.storage.persist`), stores it under a new id, adds it to the list, chooses it, and says so. If the device has no room, it says so and keeps nothing.

      8.11.4. **`removeVRM(id)`**: forgets a model (after a confirmation: the original file or address is not touched); if it was the chosen one, the built-in sample is chosen.

      8.11.5. **`fetchVRM(url)`** → the model's bytes from a web address. The address must let other sites read it (CORS): files on GitHub Pages and on GitHub do; most download pages, VRoid Hub included, do not, and then the error says so.

      8.11.6. **`addVRMFromURL(url)`**: fetches and adds a model from the address box (kept, with its address). **`nameFromURL(url)`** → the file name in an address.

      8.11.7. **`showLibrary()`**: lists the built-in sample and every kept model (name, size, "from an address"), the chosen one marked; each with a button to choose it, and the kept ones with ✕ to remove them.

      8.11.8. **`cycleVRM(step)`**: chooses the next (`1`) or previous (`−1`) character, the built-in sample included. Keys `]` and `[`.

      8.11.9. **Drag and drop:** `.vrm` and `.glb` files dropped anywhere on the page are added with `addVRM`; the stage is outlined while a file is dragged over it.

   8.12. **`restoreFiles()`**: at start-up: loads the list and shows it at once; moves a model kept by CCNV 1.0a1–1.0a9 (the single key `vrm`) into the library; then, if the address carries `?vrm=<address>`, fetches and shows that model for this visit only, without keeping it (an OBS Browser Source fetches it each time); otherwise shows the chosen model; then the 2D artwork.

   8.13. **`showLayers()`**: lists the loaded artwork layers in the panel.

   8.14. **`reflect()`**: brings every control into line with the settings: the 2D/3D and built-in/artwork buttons, the sections shown, the boxes, sliders and lists, the camera preview, the checkerboard behind a transparent stage, and the chosen expression.

   8.15. **Control handlers.** 2D/3D: sets `mode`. Built-in/My artwork: sets `src2d`. Expression buttons: `setExpr`. Mirror, camera preview, demo, sparkles: their settings. **Voice effect** (None, Higher +4, Much higher +7, Lower −4, Much lower −7, Robot, or **Choose the pitch…** with a slider from −12 to +12 semitones) and **Play my changed voice**: the settings `voiceFx`, `pitch`, `voiceOut`, applied through **`voiceEffect()`** → `{ semitones, robot }`, `mic.setEffect` and `mic.setPlayback`. Steadiness, sensitivity, zoom, height: their settings (steadiness also sets the tracker's `PoseFilter`, sensitivity the microphone's gain). Background: `bg`. Fast mode: `fast`, then `setFast`. **Add VRM models**: `addVRM` for each file chosen; the address box and **Add**: `addVRMFromURL`. Each artwork input: decodes the image, `setLayer`, stores it, tells the OBS view. **Forget my artwork**: removes and forgets every layer.

   8.16. **`setExpr(e)`**: chooses an expression, marks its button, and sends it to the other window (message `expr`).

   8.16a. **`enableBody()`** (CCNV 1.0a12): with **Track my arms and hands** ticked and the camera running, loads the two extra models the first time (saying so), then sets `tracker.bodyOn`; explains a failure. Called when the camera starts and when the box changes. In the frame loop, the arms come from `demoBody` (with the demo), this window's `BodyTracker`, or the other window (message `pose` now also carries `body`), and are passed to the renderer.

   8.17. **`startCamera()`**: disables the button while starting; `FaceTracker.start`; switches the demo off; on failure explains it (camera refused, or the model could not be downloaded).

   8.18. **The camera button** starts or stops the camera; **the microphone button** starts or stops `MicLipSync` and marks itself on or off.

   8.19. **`obsURL()`** → this page's address with `view=obs`, the current avatar and background, and, when the 3D model shown came from a web address, `vrm=<that address>`, so that an OBS Browser Source shows the same model.

   8.20. **The OBS button**: stops this window's camera if running (the OBS view then takes it over, and this window follows) and opens the OBS view in a window of 960 × 720 named `ccn-vtube-obs`. **Copy its address**: copies `obsURL()`, or shows it to copy by hand.

   8.21. **`toggleRecord()`**: starts or stops a recording of the stage at 30 frames a second, with the microphone if on (the changed voice when a voice effect is on, from CCNV 1.0a11); the first format the browser supports among WebM (VP9 or VP8, with Opus) and MP4; 6 Mbit/s. On stopping, saves `ccn-vtube-YYYY-MM-DD-HHMMSS.webm` (or `.mp4`) to the downloads.

   8.22. **Keys** (not while typing in a text field or choosing from a list, nor with Ctrl, Cmd or Alt): 1–6 the expressions; P sparkles; B the next background; R recording; `]` and `[` the next and previous character; in the OBS view, Esc or H shows or hides the controls (as does a double-click on the stage).

   8.23. **Messages on the BroadcastChannel `ccn-vtube`:** `{ type: 'pose', pose, body }` from whichever window tracks (`body` from CCNV 1.0a12); `{ type: 'expr', e }` both ways; `{ type: 'settings', s }`, `{ type: 'useVRM', id }` (a character chosen: the OBS view opens it from the device) and `{ type: 'reload' }` (the 2D artwork changed) from the main window, acted on by the OBS view only.

   8.24. **Installation.**

      8.24.1. **`installed()`** → true when the page is running as an installed app (standalone display, or `navigator.standalone` on iPhone). The button is hidden then, and in the OBS view.

      8.24.2. **`installHelp()`** → the way to install in this browser: iPhone and iPad, Share → Add to Home Screen; Mac Safari, File → Add to Dock; Firefox on a computer, which cannot install (open it in Chrome, Edge or Safari); Android, ⋮ → Install app; otherwise the address bar's install icon.

      8.24.3. **`beforeinstallprompt`**: keeps the browser's own install offer. **`appinstalled`**: hides the button and says so.

      8.24.4. **The button, Install CCN VTube** (always at the top of the controls): opens the browser's offer when there is one, hiding itself if accepted; otherwise shows `installHelp()` for 9 s.

      8.24.5. Registers `sw.js` with `updateViaCache: 'none'` (not when opened as a file).

   8.25. **Updates** (CCNV 1.0a6). An installed app on a phone is usually resumed rather than restarted, so before 1.0a6 it could run an old release for days.

      8.25.1. **`checkForUpdate(manual)`**: asks the browser to fetch `sw.js` afresh (`registration.update()`). Every release changes `sw.js`, so a new release means a new service worker, which installs and takes over. Called whenever the app is opened or brought back to the screen (`visibilitychange`), every 30 minutes, and by **Check for updates** (section 7 of the controls), which then says either that a new version is downloading or that this is the latest, naming the version.

      8.25.2. **`controllerchange`**: when a new service worker takes over a page that already had one (not on the first visit), **`showUpdate()`** shows the bar *A new version of CCN VTube is ready* with **Update now**. Never in the OBS view, and the app never reloads by itself: that could cut a stream or a recording.

      8.25.3. **Update now**: reloads the page into the new release, unless a recording is running (then it asks to stop the recording first).

   8.26. **Diagnostics: Record tracking data (15 s)** (CCNV 1.0a8, section 8 of the controls). Needs the camera running. Sets `tracker.rec` to an empty list, counts down 15 s on the button, then saves `ccn-vtube-tracking-YYYY-MM-DD-HHMMSS.json` to the downloads: the version, the time, the browser, the camera picture's size, Mirror, Steadiness, fast mode and the frames recorded (3.8.3b). Numbers only, never images.

9. **`sw.js`: the service worker.**

   9.1. **`CACHE`**: the cache's name, changed with each release (`ccn-vtube-2026-11-29T1615`), so a new release replaces the old files. **`SHELL`**: the app's files kept for offline use.

   9.2. **`install`**: stores every file in `SHELL`, fetched past the browser's own cache, then takes over at once.

   9.3. **`activate`**: deletes the caches of earlier releases (never the face model's cache), then serves the open pages.

   9.4. **`fetch`**: the face model (`storage.googleapis.com`, `.task`): from the cache `ccn-vtube-model` first, else downloaded and kept. The app's own files: from the network first, past the browser's own cache (`cache: 'no-cache'`: GitHub Pages lets browsers keep files for 10 minutes), stored as they come; from the cache when offline. Other addresses pass by untouched.

10. **`index.html` and `src/style.css`.** The page holds the stage (the canvas, the camera preview, the message line and the corner badges) and the six-section control panel, which includes, under 3D, **Find a VRM character**: plain links to VRoid Hub, Booth (searched for VRM) and VRoid Studio, opening in new tabs, with no code of their own (CCNV 1.0a4); the import map names `three`, `three/addons/` and `@pixiv/three-vrm` in `vendor/`. The style sheet sets the dark CCN colours, the stage above the panel on screens narrower than 760 pixels, and the OBS view's transparent page with the panel hidden.

11. **Test hooks.** `?demo=1` gives motion without a camera. `window.__vtube` shows the state of the last frame. `poseFromResult`, `eyeAspect`, `mirrorPose`, `BlinkCalibrator`, `EyeCloser`, `PoseFilter` and `smileToHappy` may be imported from `src/tracker.js` in the browser's console to check the calculations; for example a turn of 0.3 rad gives `yaw` 0.300, and −0.300 mirrored.

---
© Computational Classnotes · CC BY-NC-SA 4.0
