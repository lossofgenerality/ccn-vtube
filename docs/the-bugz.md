# The Bugz

*CCN VTube (CCNV) · Opened 29 November 2026, 08:14, at the owner's request · Updated 29 November 2026, 08:35*

1. **What this document is.** The log of CCN VTube's bugs: what the owner saw, what caused it, how it was fixed, how the fix was checked, and what was learnt. Newest first. Each bug keeps its number for good.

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
