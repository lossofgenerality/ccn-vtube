# Avatars for CCN VTube

*CCNV 1.0a12 · Updated 29 November 2026, 16:15*

1. **The rule.** Every avatar used with CCN VTube is original or properly licensed: the built-in CCN avatars, the user's own VRoid model, or a model whose licence allows streaming. Characters belonging to others are not used.

2. **3D: a VRM model.**

   2.1. Make one in **VRoid Studio** (free) and export it: Camera/Exporter → Export as VRM (VRM 1.0 or 0.x both work).

   2.1a. **Or find one ready-made.** Under 3D, **Find a VRM character** opens **VRoid Hub** (pixiv's site of VRM characters), **Booth** (pixiv's shop, searched for VRM) and **VRoid Studio**, each in a new tab. Download the `.vrm` file there, then load it here. Each model's page states what its author allows (for example streaming, commercial use, changes): check that streaming is permitted before using a model on a stream.

   2.2. **My characters** (from CCNV 1.0a10). In CCN VTube, under 3D, every model you add is kept on the device in a list, beside the built-in sample; press a name to use it, ✕ to remove it from the device, or switch with the keys `[` and `]`, during a stream too. Add models in any of three ways:

      2.2.1. **Add VRM models**: choose one or several `.vrm` files;

      2.2.2. **drop** `.vrm` files onto the stage;

      2.2.3. **a web address** of a `.vrm` file, in the box under the list. The address must let other sites read it (CORS): a file in a GitHub repository published on GitHub Pages works (for example `https://lossofgenerality.github.io/<repo>/model.vrm`); VRoid Hub's and most shops' download links do not, so download the file there and add it from your device.

   2.2a. **For an OBS Browser Source**, which cannot reach your files, put the model at a web address and add `&vrm=<address>` to the OBS view's address; **Copy its address** does this by itself when the chosen model came from an address. Check first that the model's licence allows it to be published at an address.

   2.3. What moves: head, neck and spine; blinks for each eye; the mouth shapes aa, ih, ou, ee and oh; gaze; and the expressions happy, angry, sad, surprised and relaxed, where the model has them.

   2.4. **Arms, hands and fingers** (from CCNV 1.0a12): tick **Track my arms and hands** under *Tracking and voice*. The camera then needs to see your elbows, so sit back a little; the view steps back to show the avatar from the waist up. An arm the camera cannot see rests at the side. It uses more power: on a phone or a slow computer, fast mode follows the arms less often.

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
