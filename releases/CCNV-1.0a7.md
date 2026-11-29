# CCNV 1.0a7

*29 November 2026, 08:45 · made while the owner slept, at the owner's word (08:32: "You can work on these yourself")*

1. **The head no longer jitters when bent far down** (The Bugz, Bug 6): angles read in the order the renderers use (XYZ), which stays steady at any nod; the last pose held for 0.6 s when the face is lost; single glitch detections ignored; the head's angles limited.

2. **The eyes close, and stay shut without trembling** (The Bugz, Bug 7): the lids' opening measured from the face landmarks and combined with the blink score; each eye's open opening learnt and never confused with a shut one; hysteresis between open and shut; gaze held still while shut.

3. The installed app should offer **Update now** by itself (from CCNV 1.0a6).

4. Commit: the commit that adds this file.

---
© Computational Classnotes · CC BY-NC-SA 4.0
