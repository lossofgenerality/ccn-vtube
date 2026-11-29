# CCNV 1.0a5

*29 November 2026, 08:30*

1. After the owner's report (08:09) that the face squeezed both eyes, and that all its parts rattled and jittered:

   1.1. **The cause.** The fixed blink thresholds of CCNV 1.0a2 (0.22 open, 0.5 shut) were too low and too steep for faces whose eyes rest at a score near 0.3: the eyes sat about a quarter closed and flickered with the score's natural trembling. And 70 to 80 % of every tracked smile score was fed into Happy, which in VRoid models closes the eyes and changes the whole face; a resting mouth scores 0.2 to 0.4, so the face squeezed and rattled. Reproduced in simulation: at rest, the eyes 25 % closed with a spread of 0.156, and Happy 0.24 to 0.36.

   1.2. **The fix.** Blinks calibrated to each face as it is tracked (`BlinkCalibrator`); the two eyes drawn together unless one truly winks; every channel smoothed with One Euro filters (`PoseFilter`), with a **Steadiness** slider; small mouth and brow values held at zero; Happy only from a broad smile (`smileToHappy`); on VRM models, blinks eased off as Happy grows. In the same simulation: eyes at rest 0.5 % closed with a spread of 0.02, Happy 0, blinks still fully shut, the wink one-sided, head tremble down about 40 %.

2. Commit: the commit that adds this file.

---
© Computational Classnotes · CC BY-NC-SA 4.0
