# The Bugz

*CCN VTube (CCNV) · Opened 29 November 2026, 08:14, at the owner's request · Updated 29 November 2026, 08:20*

1. **What this document is.** The log of CCN VTube's bugs: what the owner saw, what caused it, how it was fixed, how the fix was checked, and what was learnt. Newest first. Each bug keeps its number for good.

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
