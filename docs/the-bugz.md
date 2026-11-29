# The Bugz

*CCN VTube (CCNV) · Opened 29 November 2026, 08:14, at the owner's request · Updated 29 November 2026, 14:28*

1. **What this document is.** The log of CCN VTube's bugs: what the owner saw, what caused it, how it was fixed, how the fix was checked, and what was learnt. Newest first. Each bug keeps its number for good.

## Bug 9. A left wink closing both eyes

46. **Reported** by the owner, 29 November 2026, 14:23, on CCNV 1.0a8:

   > if I close my left eye it closes both eyes, right eye is correct. Seems the head jitter has stopped

   (Bug 8, the head, confirmed fixed by the owner in the same message.)

47. **Affected:** CCNV 1.0a5 to 1.0a8; worst from 1.0a7, whose hysteresis locked a crossing eye shut.

48. **Cause.** Most people half-squint the other eye when they wink, and many squint one side more than the other: the owner's open eye squints more on a left wink. The app drew two eyes together unless they differed by over 0.6, and shut an eye above 0.6: the open eye's squint, pulled towards the shut eye and shaken by the tracker's noise, crossed the line and was locked shut. In simulation, with the open eye squinting 80 % of the way, a wink shut both eyes (the open eye shown 0.54 to 0.71 closed on average, at times fully).

49. **Fix**, CCNV 1.0a9: the eyes are treated as a pair. When one eye shuts while the other is still clearly open, it is a wink: the open eye is held open, its squint hidden, unless it truly shuts too (above 0.85). A blink still closes both, since the second eye passes 0.85 at once. The pull between the two eyes now ends at a gap of 0.35 instead of 0.6.

50. **Checked** in simulation, the open eye squinting by 0, 50, 80 and 100 %: mean closure shown on the open eye during a wink:

| Open eye squinting | 1.0a8 (left / right wink) | 1.0a9 |
|---|---|---|
| 0 % | 0 / 0 | 0 / 0 |
| 50 % | 0.03 / 0.06 | 0 / 0 |
| 80 % | 0.54 / 0.71 | 0 / 0 |
| 100 % (as shut as the winking eye) | 1 / 1 | 0.97 / 0 |

   Blinks still close both eyes fully; eyes held shut, looking down and the bent head unchanged.

51. **Status:** fixed in CCNV 1.0a9; awaiting the owner's live test. If a left wink still closes both, a recording with **Record tracking data** (winking left, then right, then blinking) will show how far the owner's open eye squints.

## Bug 8. The head still jittering when bent far down (Bug 6, reopened)

39. **Reported** by the owner, 29 November 2026, 14:10, on CCNV 1.0a7: the head still jitters when bent far down (the other problems of the morning, the eyes, are not reported again).

40. **Affected:** CCNV 1.0a7.

41. **Causes** (beyond those fixed for Bug 6):

   41.1. **The glitch guard let flips through.** 1.0a7 ignored up to two detections jumping by over 20°, and accepted the third as real; but with the head bent far down the tracker's reading can flip back and forth between two values for a few frames, and every third flip went through: jumps of up to 26° between two frames.

   41.2. **The idle pose after a lost face.** After 0.6 s without a face, the avatar was eased quickly to its level idle pose; with the face lost for a second or so, as happens with the head bent far down, the head jumped up and back down.

   41.3. **The same smoothing at every nod**, though the tracker is less reliable the further the head bends.

42. **Fix**, CCNV 1.0a8: each head angle is the **median** of the latest three detections (five when bent beyond about 29°), which removes single bad readings and short flips; **more calm** for the head the further it bends (from about 26° to full at 54°); the last pose held 1 s when the face is lost, then a **slow drift** towards rest instead of a snap; and **Record tracking data** (section 8 of the controls), which saves the tracker's numbers (never images) for 15 s, so that a remaining fault can be studied on the owner's own data instead of a simulation.

43. **Checked** in a harsher simulation than for Bug 6 (70° down, 5° of noise, flips of 25° lasting 2 to 4 frames, the face lost for 0.3 to 1.4 s at a time), through the whole app loop:

| | 1.0a7 | 1.0a8 |
|---|---|---|
| Nod | 61° ± 9.9° | 63° ± 0.4° |
| Turn | ± 4.9° | ± 2.9° |
| Tilt | ± 1.7° | ± 1.1° |
| Largest change between two frames | 26° | 3.1° |
| Frames changing by more than 3° | 8.3 % | 0.1 % |

44. **Status:** fixed in CCNV 1.0a8; **confirmed by the owner**, 14:23 ("Seems the head jitter has stopped"). If it persists, a recording from **Record tracking data** decides the next step.

45. **Lesson:** a guard that accepts a jump once it repeats will accept a reading that flips back and forth; a median over a short window is the sound way to drop outliers. And past a point, simulations should give way to the owner's real data: hence the recorder.

## Bug 7. The eyes not closing, and trembling when shut

27. **Reported** by the owner, 29 November 2026, 08:32, on CCNV 1.0a6:

   > Eyes not only do not close but they jitter if I close my eyes.

28. **Affected:** CCNV 1.0a5 and 1.0a6 (worst in 1.0a6); 2D and 3D.

29. **Causes:**

   29.1. **A shut eye became the new "open".** In 1.0a6, a blink score held high for over 1.5 s was taken as a new resting level: eyes held shut reopened on the avatar while the owner's stayed shut, and in between the closure wavered around its threshold: the trembling.

   29.2. **The blink score alone is too weak on some faces.** On the owner's face the score may rise only a little when the eyes shut (in the simulation, from 0.30 to 0.45); the calibrated threshold then sat above it, and the eyes never closed.

30. **Fix**, CCNV 1.0a7:

   30.1. **The lids' geometry:** each eye's opening is now measured from six face landmarks (the eye aspect ratio), which closes clearly whatever the blink score does; each eye learns its own open opening, which never sinks to a shut one (it sinks over about a minute and a half), and is lowered as the head bends down, where the lids look narrower to the camera.

   30.2. **Together:** 70 % geometry and 30 % calibrated blink score.

   30.3. **Hysteresis:** an eye counts as shut above 0.6 and open again only below 0.35; while shut it shows fully shut, without trembling.

   30.4. The 1.5 s rule replaced by 20 s; gaze held still while the eyes are shut.

31. **Checked** in simulation (eyes held shut 3 s on a face whose blink score rises only from 0.30 to 0.45; blinks; a wink; looking down for 5 s):

| | 1.0a6 | 1.0a7 |
|---|---|---|
| Eyes held shut: closure shown | 0 (never closed) | 1.00, trembling 0 |
| A blink | 0 | 1.00 |
| A left wink (left / right) | 0 / 0 | 1.00 / 0 |
| Looking down: false closure | 0 | 0.06 |
| Resting eye showing any closure | 0 % | 1 % (the moments after a blink) |

32. **Status:** fixed in CCNV 1.0a7; awaiting the owner's live test.

## Bug 6. The head jittering hard when bent far down

33. **Reported** by the owner, 29 November 2026, 08:32, on CCNV 1.0a6:

   > If I bend head all the way down often the head jitters hard.

34. **Affected:** CCNV 1.0a1 to 1.0a6; 2D and 3D.

35. **Causes:**

   35.1. **The angle order.** The head's turn was read from the tracker in the order YXZ, which is singular at a nod of 90°: near it, small noise becomes large swings of turn and tilt. Measured: with 2° of tracking noise, the shaking of turn and tilt was ±2° with the head level, ±5.7° at 70° down, ±10° at 80° and ±17° at 85°. The renderers also turn the bones in the order XYZ, so the two did not agree at large nods.

   35.2. **Losing the face.** With the head bent far down the tracker often loses the face for a frame or two; each time, the app dropped at once to its idle pose (head level), then returned: the head snapped between the two.

   35.3. **Glitch frames.** A single bad detection could swing the head by tens of degrees.

36. **Fix**, CCNV 1.0a7: angles read in the order XYZ (the renderers' own; noise stays ±2° at any nod); the last pose held for 0.6 s when the face is lost; a single detection jumping more than 20° ignored (a jump that lasts three detections is real, and accepted); the nod limited to 63° down and 52° up, the turn to 63° and the tilt to 46°.

37. **Checked** in simulation through the whole app loop (head bent 75° down, 2° of noise, the face lost in 20 % of frames, 3 % glitch frames of 40°):

| | 1.0a6 | 1.0a7 |
|---|---|---|
| Nod | 57° ± 15.8° | 63° (the limit), steady |
| Turn: shaking | ± 6.3° | ± 2.1° (the tracker's own noise) |
| Tilt: shaking | ± 5.9° | ± 0.6° |

38. **Status:** fixed in CCNV 1.0a7; awaiting the owner's live test.

## Bug 5. The eyes twitching

15. **Reported** by the owner, 29 November 2026, 08:22, on CCNV 1.0a5:

   > it is better but the eyes are twitching

16. **Affected:** CCNV 1.0a5; 2D and 3D.

17. **Causes:**

   17.1. **The resting level hugged the lowest readings.** The calibration of 1.0a5 let each eye's resting level follow lower scores at once and rise only slowly, so it sat at the bottom of the trembling; the eye began to close only a fixed third of the way to shut above it, without regard to how much that face's score trembles. On a noisy face, ordinary trembling and sudden jumps of the score crossed that line, and the eyes twitched.

   17.2. **Blinks were barely smoothed** (a minimum cut-off of 8 Hz), to keep them quick.

   17.3. **The irises trembled**: gaze was lightly smoothed, and on VRM models magnified (± 20° and 15°).

18. **Fix**, CCNV 1.0a6:

   18.1. Each eye learns its resting level as the running **mean** of its open-eye scores, and **how much it trembles** there (their spread), over about 2 s; the eye starts to close only beyond four times that trembling (and at least 0.3 of the way to shut); closures under 0.12 count as none; a level held for over 1.5 s becomes the new resting level.

   18.2. Blinks smoothed a little more (5 Hz), still quick when the eye moves.

   18.3. Gaze smoothed more (0.8 Hz), with glances within an eighth of centre taken as looking ahead; VRM gaze ± 14° and 10°.

19. **Checked** on three simulated faces, 60 s each; frames in which a resting eye shows any closure:

| Simulated face | 1.0a5 | 1.0a6 |
|---|---|---|
| Steady (resting score 0.25 ± 0.04) | 0.25 % | 0.25 % |
| Noisy (0.30 ± 0.08) | 4.9 % | 0.17 % |
| Noisy, with sudden spikes (0.35 ± 0.08, spikes of 0.15) | 18.9 % | 0.08 % |

   Iris trembling fell from a spread of 0.024 to 0; blinks still shut fully (0.99), and winks stay one-sided (the other eye at most 0.07).

20. **Status:** fixed in CCNV 1.0a6; awaiting the owner's live test.

## Bug 4. The installed app on the phone not updating

21. **Reported** by the owner, 29 November 2026, 08:17, on the app installed on a phone:

   > the installed app on the phone is not updating

22. **Affected:** CCNV 1.0a1 to 1.0a5, installed.

23. **Causes:**

   23.1. An installed app on a phone is usually **resumed, not restarted**: the old page goes on running, and the app looked for a new release only when it was truly started.

   23.2. **GitHub Pages lets browsers keep files for 10 minutes**, and the service worker fetched through that cache, so even a fresh start could bring old files.

24. **Fix**, CCNV 1.0a6: the app asks for a new service worker whenever it is opened or brought back to the screen, and every half hour; files are fetched past the browser's cache; when a new release has arrived, a bar offers **Update now** (never in the OBS view, and never a reload by itself, which could cut a stream or a recording); **Check for updates** in section 7 of the controls, naming the version.

25. **Checked** by serving the app, letting it install, publishing a new release behind it, and bringing it back to the screen: the bar appeared, and **Update now** brought the new version; the OBS view showed no bar.

26. **Status:** fixed in CCNV 1.0a6. An app installed earlier cannot update itself yet: the owner reinstalls it once (owner, 08:23).

## Bug 3. The squeezed, jittering face

2. **Reported** by the owner, 29 November 2026, 08:09, on CCNV 1.0a4:

   > it is broken since the last release: the face squeezes both eyes and all components of the ace rattle and jitter

3. **Affected:** CCNV 1.0a2, 1.0a3 and 1.0a4 (29 November 2026, 00:26 to 08:30); 2D and 3D, worst on VRoid models.

4. **Causes** (two, working together):

   4.1. **Fixed blink thresholds.** The fix of Bug 2 mapped MediaPipe's blink score onto the avatar's eyes with fixed limits: 0.22 open, 0.5 shut. Faces differ: on a face whose open eyes rest near 0.3, the avatar's eyes sat about a quarter closed; and the steep mapping magnified the score's natural trembling into constant flicker.

   4.2. **Every smile became Happy.** 70 to 80 % of the tracked smile score was fed into the Happy expression (from CCNV 1.0a1). A resting mouth scores 0.2 to 0.4, so Happy was always partly on, trembling with the score. On a VRoid model, Happy closes the eyes and changes the whole face: the face squeezed and rattled. This weakness was there from the first release, and showed once the owner loaded a VRoid model.

5. **Fix**, CCNV 1.0a5 (commit `0c837f3`, 08:30):

   5.1. **Blinks calibrated to each face** as it is tracked (`BlinkCalibrator`): each eye learns its own open and shut levels; the eye begins to close a third of the way between them; the two eyes are drawn together unless one truly winks.

   5.2. **One Euro smoothing** of every channel (`PoseFilter`): steady when still, quick when moving; a new **Steadiness** slider; mouth and brow values below 0.06 held at zero.

   5.3. **Happy only from a broad smile** (`smileToHappy`: nothing below a smile score of 0.55); on VRM models, blinks eased off as Happy grows, so the eyes are not shut twice.

6. **Checked** with 40 seconds of a simulated noisy face (resting blink score 0.30 ± 0.06, head tremor ± 0.03 rad, resting smile 0.35 ± 0.1, a blink every 4 s, one wink):

| | Before (1.0a2–1.0a4) | After (1.0a5) |
|---|---|---|
| Eyes at rest: closed / flicker (spread) | 25 % / 0.156 | 0.5 % / 0.02 |
| Happy from a resting smile | 0.24 to 0.36 | 0 |
| A real blink | fully shut | fully shut |
| A wink | n/a | one eye only |
| Head tremble (spread) | 0.015 rad | 0.009 rad |

7. **Status:** fixed in CCNV 1.0a5; **awaiting the owner's live test** on a real face and a VRoid model.

8. **Lesson.** The fix of Bug 2 passed a test with clean values and failed on the owner's face. Tracking changes are now tested against a simulated noisy face, never only against clean values (`docs/development.md`, section 4).

## Bug 2. A shut eye only half closed the avatar's eye

9. **Reported** by the owner, 29 November 2026, 00:16, on CCNV 1.0a1:

   > in both 2D and 3D if I close my eye, the corrsponding eye closes partially

10. **Cause:** the raw MediaPipe blink score was used as it came; a shut eye seldom scores above about 0.6.

11. **Fix:** CCNV 1.0a2 (commit `3976907`, 00:25): the score remapped between fixed limits. **This fix caused Bug 3**, and was replaced in CCNV 1.0a5 by calibration to each face.

## Bug 1. Sad and Angry swapped in 2D

12. **Reported** by the owner, 29 November 2026, 00:16, on CCNV 1.0a1:

   > sad and angry are swapped in 2D

13. **Cause:** the 2D brows were tilted with the sign used in 3D; but on a canvas a positive angle turns clockwise, the opposite way.

14. **Fix:** CCNV 1.0a2 (commit `3976907`, 00:25): the sign reversed; Angry lowers the inner ends of the brows and Sad raises them. Checked by screenshots of both. **Status:** fixed.

---
© Computational Classnotes · CC BY-NC-SA 4.0
