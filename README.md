# CCN VTube

*CCNV 1.0a12 · Updated 29 November 2026, 16:15 · By Dara O Shayda and Hikari Noor Hoshino (星野ヌール)*
*AI System Programming Laboratory*

1. **How it is delivered.** CCN VTube is one installable web app, served from GitHub Pages: it installs on Windows, macOS, Linux, ChromeOS, iPhone, iPad and Android with its own icon and window, works offline after the first visit, and updates itself at its next start. No store build is made unless the owner says so (`common/app-delivery.md` in GitHub ccn-hoshino-and-colleagues). How to install it, and how it is used on a phone, is in **[docs/mobile.md](docs/mobile.md)**.

2. **What it does.** An avatar follows your face from the webcam, and speaks with your voice from the microphone, for streaming through OBS, for video calls and for recorded clips.

   2.1. **3D:** your own VRM models (the standard VRoid Studio export), kept in a library of **My characters** on the device, added from files, by dropping them on the stage, or from a web address; or the built-in CCN sample avatar.

   2.2. **2D:** the built-in CCN drawn character, or a layered rig from your own artwork (a base, eyes open and closed, three mouths).

   2.3. **Tracking:** head turn, nod and tilt, blinks (each eye), eyebrows, gaze and mouth shapes, from MediaPipe Face Landmarker running in the browser; and, when chosen, **arms, hands and fingers** (MediaPipe Pose and Hand Landmarkers).

   2.4. **Voice:** microphone lip-sync; the mouth opens with the voice, shaped by the brightness of the sound; **voice effects** (higher, lower, any pitch from −12 to +12 semitones, or a robot voice), heard in recorded clips and, when chosen, played for OBS to capture.

   2.5. **Extras:** six expressions on keys 1–6, star sparkles (P), backgrounds (B), clip recording (R).

   2.6. **Streaming:** the OBS view shows the avatar alone, on a transparent, green or blue ground. The guide is **[docs/obs.md](docs/obs.md)**.

   2.7. **Fast mode** for phones and slower machines: a lower resolution and half-rate tracking, switched on automatically when the frame rate drops.

3. **Privacy.** Everything runs on the device. No camera image, sound or model leaves it; the user's model and artwork are kept in the browser's own storage on that device. The only download beyond the app is Google's face model, fetched once and then kept.

4. **Documents.**

   4.1. [docs/mobile.md](docs/mobile.md): installing, and using it on phones and tablets.

   4.2. [docs/obs.md](docs/obs.md): streaming with OBS.

   4.3. [docs/avatars.md](docs/avatars.md): preparing a VRM model or 2D artwork.

   4.4. [docs/development.md](docs/development.md): how the code is arranged, and how it is tested.

   4.5. **[docs/reference.md](docs/reference.md)** ([PDF](docs/reference.pdf)): every function, method, handler and message, file by file.

   4.5a. **[docs/the-bugz.md](docs/the-bugz.md)** ([PDF](docs/the-bugz.pdf)): **The Bugz**, the log of every bug: what was seen, its cause, its fix, how the fix was checked, and the lesson.

   4.6. Each document is also kept as a PDF beside it in `docs/`.

   4.7. [branding/README.md](branding/README.md): the CCNV logo, wordmark and icons.

5. **Version.** The release carries one version string, **CCNV 1.0a12** (CCN VTube, release 1.0, alpha 12), shown at the foot of the controls. The commits behind each version are listed in `releases/`.

6. **Running it locally.** Any static web server will do, for example `python3 -m http.server 8000` in this folder, then `http://localhost:8000/`. The camera and microphone work only on `https://` addresses and on `localhost`. Adding `?demo=1` moves the avatar without a camera.

7. **Third-party code** in `vendor/`, unchanged: three.js (MIT), three-vrm by pixiv (MIT) and MediaPipe Tasks Vision by Google (Apache 2.0). See [NOTICE.md](NOTICE.md).

8. **Credits.** Principal Investigator Lucval; Editors Dara, Lucia; Software FreeFormer; Agent Kirari-chan (キラリちゃん).

---
© Computational Classnotes · CC BY-NC-SA 4.0
