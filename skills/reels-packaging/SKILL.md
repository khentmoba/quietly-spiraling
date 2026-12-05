---
name: reels-packaging
description: >-
  Package and QA finished 9:16 Reels from short-video-maker (output/*.mp4 and output/*.meta.json)
  for Instagram Reels publishing. Use after rendering a video or whenever the user says "caption
  this", "write the Instagram caption", "what hashtags should I use", "check if this mp4 is IG
  ready", "safe zone check", "make a cover brief", or "package this reel". Runs local caption.py
  (125-char cutoff, DM-share CTA, 3-5 topic hashtags, zero filler/#shorts tags) and ffmpeg QA,
  plus a Midnight Knot 3:4 grid-safe cover brief. Does not script videos (route to
  skills/reels-script) or render them (route to skills/shorts-studio).
---

# Reels Packaging & Pre-Publish QA — Quietly Spiraling

Gets finished renders in `output/` ready to upload spec-clean to Instagram Reels (without WoopSocial or third-party upload dependencies).

## Local Tool (Always Run on Every Caption)

```powershell
python skills/reels-packaging/scripts/caption.py --meta output/<video>.meta.json --keywords "overthinking,relationships,texting"
```

Or lint a draft caption directly from stdin:

```powershell
@'
Your caption draft here
'@ | python skills/reels-packaging/scripts/caption.py - --keywords "overthinking,relationships"
```

## Step 1 — Write & Lint the Instagram Caption

Follow Quietly Spiraling's grounded, wry tone (`AGENTS.md`):
1. **Line 1 (<= 125 chars — survives `... more`)**: Land one complete, concrete thought or relatable hook extension before Instagram truncates. Never open with a hashtag, `@mention`, or filler.
2. **Body (1–3 short lines)**: Add one wry observation or psychological takeaway that complements (not copy-pastes) the video. Naturally include 2–3 Instagram search phrases (`overthinking`, `mixed signals`, `relationship psychology`, `2am thoughts`).
3. **One Ask (Single CTA)**: Pick **exactly one** ask aligned with the Reel's goal:
   - **DM Sends (default)**: `"Send this to the person who does this."` / `"Tag someone who owes you an apology for a dream."`
   - **Saves**: `"Save this for the next 2 a.m. spiral."`
   - **Comments**: `"Which one are you — the overthinker or the one asleep?"`
4. **Hashtags (3 target, 5 hard cap, below the fold)**: Use 3 specific topic tags (e.g., `#overthinking #relationshippsychology #datingdynamics`). Never use dead filler tags (`#fyp`, `#viral`, `#reels`, `#explore`, `#instagood`, `#shorts`).

Run `caption.py` until `VERDICT` is `READY` (zero `FAIL`s; fix or intentionally justify any `WARN`).

## Step 2 — Technical & Safe-Zone QA (FRAME Checklist)

Run this PowerShell 5.1 check on the rendered `output/<video>.mp4` before calling it publish-ready:

```powershell
$ff = ".\node_modules\.pnpm\@ffmpeg-installer+ffmpeg@1.1.0\node_modules\@ffmpeg-installer\win32-x64\ffmpeg.exe"
$vid = "output\<video>.mp4"
& $ff -hide_banner -i $vid -af "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=summary" -f null NUL 2>&1 | Select-String -Pattern "Stream #|Duration|Input Integrated|Input True Peak"
```

Verify every gate:
- **F — Frame & Codec**: `1080x1920` (9:16), `h264`, `yuv420p`, `bt709` (TV range), `aac` audio, loudness near `-14 LUFS`, true peak `<= -1.5 dBTP`, **zero TikTok/CapCut watermarks**.
- **R — Safe Zones (3 Crop Contexts)**:
  - **Reels tab (9:16)**: Keep captions, scene titles, and faces out of the **top 250px**, **bottom 350px**, and **right 120px** UI overlays.
  - **Feed preview (4:5)** & **Profile grid (3:4, `1080x1440`)**: Keep the main subject and headline centered inside the middle `1080x1320` box so nothing gets sliced off on the profile grid.
- **A — Grid-Safe Cover Frame**: Instagram locks the cover choice after upload (or crops poorly on auto-frames). Brief a clean cover frame for Quietly Spiraling:
  - **Palette** (`AGENTS.md`): Dark slate (`#141619`–`#2a2d36`), warm paper (`#fbf8f0`), coral (`#e5523d`), amber (`#e6b94d`).
  - **Text**: 2–5 bold words (`>= 60px`), centered in the `3:4` (`1080x1440`) safe area, legible at thumbnail size on the profile grid.
- **M — Match Audio & Captions**: Burned-in Whisper captions checked via contact sheet (`skills/shorts-studio/SKILL.md` Step 3); original Edge Neural narration intact.
- **E — Native In-App Upload Checklist**: Remind the user of settings that stay native in the Instagram app:
  - Upload cover frame before hitting publish.
  - Toggle **High-Quality Uploads** on.
  - Optionally layer subtle trending audio at low volume (`5–10%`) in-app if testing discovery boost.
  - Decide **Share to Feed** (main grid) vs **Trial Reel** (non-follower test).

## Output Deliverable

When packaging a finished Reel, deliver:
1. The `caption.py`-verified Instagram caption (and optionally update the `.meta.json` or provide a copy-paste block).
2. The 3–5 line Cover Frame brief (headline text, focal visual, Midnight Knot colors).
3. The `ffmpeg` technical/loudness pass summary + native upload checklist.

**Worked Example (compact):**
- **Caption** (`caption.py`: `READY`, 102-char line 1, 3 tags, 1 ask):
  > They replied "okay." with a period and your nervous system called an emergency meeting.
  >
  > Ambiguous texts trigger overthinking because your brain treats silence like threat.
  >
  > Send this to the friend who rereads texts five times.
  >
  > `#overthinking #textinganxiety #relationshippsychology`
- **Cover Frame Brief (3:4 grid-safe center)**: Dark slate `#141619` background, centered phone bubble showing `"okay."` in `#fbf8f0`, bold amber `#e6b94d` headline `THE PERIOD AFTER 'OKAY.'` (>= 60px) inside the middle `1080x1320` safe box.
- **Pre-Upload Check**: `1080x1920 h264 yuv420p bt709 aac`, `-14.1 LUFS`, `<= -1.5 dBTP`, zero watermarks; set cover + High-Quality Uploads natively in-app.
