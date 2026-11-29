# Avatars for CCN VTube

*CCNV 1.0a10 · Updated 29 November 2026, 15:50*

1. **The rule.** Every avatar used with CCN VTube is original or properly licensed: the built-in CCN avatars, the user's own VRoid model, or a model whose licence allows streaming. Characters belonging to others are not used.

2. **3D: a VRM model.**

   2.1. Make one in **VRoid Studio** (free) and export it: Camera/Exporter → Export as VRM (VRM 1.0 or 0.x both work).

   2.1a. **Or find one ready-made.** Under 3D, **Find a VRM character** opens **VRoid Hub** (pixiv's site of VRM characters), **Booth** (pixiv's shop, searched for VRM) and **VRoid Studio**, each in a new tab. Download the `.vrm` file there, then load it here. Each model's page states what its author allows (for example streaming, commercial use, changes): check that streaming is permitted before using a model on a stream.

   2.2. In CCN VTube: 3D → **Load my VRM model**. It is kept on that device until **Use the built-in sample** is pressed.

   2.3. What moves: head, neck and spine; blinks for each eye; the mouth shapes aa, ih, ou, ee and oh; gaze; and the expressions happy, angry, sad, surprised and relaxed, where the model has them.

   2.4. Arms rest at the sides; hand and body tracking are planned for a later release.

3. **2D: your own artwork.**

   3.1. Draw the character in any painting app, then export **transparent PNGs, all at the same canvas size**, one per layer:

      3.1.1. **Base:** body and face without eyes or mouth (required);

      3.1.2. **Eyes open** and **Eyes closed**;

      3.1.3. **Mouth closed**, **Mouth half open** and **Mouth open**.

   3.2. In CCN VTube: 2D → **My artwork**, and load each file. Missing layers are simply skipped; with only a base, the avatar still turns, tilts and bounces as you speak.

   3.3. The layers are kept on that device until **Forget my artwork** is pressed.

4. **The built-in avatars.** Both the 3D sample and the 2D character are CCN's own, drawn in code (`src/render3d.js`, `src/render2d.js`): a girl with an indigo bob and a star hair-clip, in a CCN-indigo top with a gold collar.

---
© Computational Classnotes · CC BY-NC-SA 4.0
