# Streaming CCN VTube with OBS

*CCNV 1.0a12 · Updated 29 November 2026, 16:15*

1. **The OBS view.** The page with `?view=obs` shows the avatar alone, without controls. Its address is made by **Open the OBS view** or **Copy its address**, and carries the avatar kind and background, for example `…/ccn-vtube/?view=obs&avatar=3d&bg=transparent`. In the OBS view, double-click (or press H or Esc) to show the controls; do the same to hide them.

2. **Way one: Window Capture (the simplest, and recommended).**

   2.1. In the main CCN VTube window, choose the avatar, start the camera and, if wanted, the microphone.

   2.2. Choose the **Green screen** background, then press **Open the OBS view**. The camera moves to the new window, so it is used only once; the main window becomes its remote control (expressions, background, avatar) and shows what the OBS view shows.

   2.3. In OBS: Sources → + → **Window Capture** (on macOS, **macOS Screen Capture** → Window), and pick the CCN VTube OBS window.

   2.4. Right-click the source → Filters → + → **Chroma Key**, Key colour Green. The green disappears and the avatar sits over the stream.

   2.5. **Keep the OBS view uncovered and not minimised** (a second screen, or beside OBS, is ideal): browsers stop drawing windows that are hidden, and the capture would freeze. The main window may be covered or minimised freely.

3. **Way two: Browser Source (transparent, no chroma key).**

   3.1. OBS's own browser does not allow the camera by default. Start OBS with the launch option `--enable-media-stream` (Windows: add it to the shortcut's Target; macOS: `open -a OBS --args --enable-media-stream`).

   3.2. Sources → + → **Browser**; URL: the OBS view address with `bg=transparent`; width 1280, height 720 (or 1920 × 1080); tick **Control audio via OBS** only if the microphone is wanted through OBS.

   3.3. This source tracks the camera itself. A model is loaded into it in one of two ways: **by address** (from CCNV 1.0a10): put the `.vrm` at a web address that allows other sites to read it (for example on GitHub Pages), add it in the main window by that address, then **Copy its address**: the OBS view's address then carries `&vrm=<address>`, and the source fetches the model each time it starts; or **by hand**: right-click the source → **Interact**, double-click the stage to show the controls, and add the file; it is remembered by that source afterwards. 2D artwork is loaded by hand in the same way.

   3.4. On Windows, a camera can usually be used by one program at a time: close the camera in the main CCN VTube window first.

4. **Keys** (also in the OBS view): 1 Neutral, 2 Happy, 3 Angry, 4 Sad, 5 Surprised, 6 Relaxed; P star sparkles; B next background; R start or stop recording.

5. **Good results.**

   5.1. Light the face from the front; avoid a bright window behind.

   5.2. Keep the camera at eye height, about an arm's length away.

   5.3. If the avatar moves opposite to what is expected, untick **Mirror**.

   5.4. If the frame rate drops, fast mode switches on; it can be forced in the Performance section.

   5.6. If something still misbehaves, press **Record tracking data** (section 8), repeat the movement for 15 seconds, and send the file it saves: numbers only, never a picture.

   5.5. If the avatar trembles, raise **Steadiness**; if it lags behind you, lower it. The eyes calibrate themselves to your face in the first few seconds: look at the camera with your eyes open, head level, and blink once or twice.

6. **A voice effect on a stream** (from CCNV 1.0a11). OBS normally takes your voice straight from the microphone, so it would not hear the effect. To stream the changed voice:

   6.1. choose the effect, switch the microphone on, and tick **Play my changed voice**; wear headphones;

   6.2. in OBS, mute or remove your usual microphone source, and capture the page's sound instead: with a **Browser Source** (way two, section 3), tick **Control audio via OBS**; with **Window Capture** (way one, section 2), add **Application Audio Capture** (Windows) or **macOS Screen Capture** with audio (macOS 13 and later), and choose the browser;

   6.3. the changed voice is a few hundredths of a second behind your mouth; if the lips look early, add the same delay to the video in OBS (Advanced Audio Properties, Sync Offset).

   Recorded clips (key R) always carry the changed voice when an effect is on.

---
© Computational Classnotes · CC BY-NC-SA 4.0
