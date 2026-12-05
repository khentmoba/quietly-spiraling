---
name: shorts-studio
description: End-to-end YouTube Shorts, TikTok, and Reels studio wrapping the local short-video-maker 6-mode engine (lowpoly3d, paint, cutout, aivideo, stickman, broll) plus the installed directing-stickman-videos SFX library. Use whenever the user asks to create, script, batch-produce, or render a Short in any style (3D low-poly skit, Paint Explainer, 2D cutout animation, local AI video, stickman animation, or B-roll), even if they only describe a topic or reference style.
---

# Shorts Studio (6-Mode Local Engine)

Repo root (run every command here):
`C:\Applications\short-video-maker`

All 6 modes are already built, tested, and free/local. Never write new renderers or edit `src/` when the user only asks to make a Short.

## Companion Project Skills (Full Reels Pipeline)

- **Before Step 2 (Scripting & Hooks)**: Use `skills/reels-script/SKILL.md` (`hookscore.py`, `beats.py`, `hooks.json`) to score 3–5 Quietly Spiraling hook options, verify DM-share/muted-first structure, and time the 4–6 scenes.
- **After Step 3 (IG Reels Packaging & QA)**: Use `skills/reels-packaging/SKILL.md` (`caption.py` + FRAME safe-zone/cover checklist) to lint the Instagram caption, verify 9:16/4:5/3:4 safe zones, and brief the Midnight Knot grid cover.

## Step 1: Pick the Mode and Read ONLY Its Playbook

If the user did **not** specify a visual mode, ask them which of the 6 modes below they want before writing the batch JSON (never silently default to `stickman`).

All 6 modes render **continuous, non-looping storytelling animation** (text-matched mouth visemes and phrase-triggered spring gestures via `actingMotion.ts`; 4-beat spatial travel and monotonic `check_phone`/`phone_lookup` arcs; animated marker callouts in `paint`; monotonic orbital camera dollies in `lowpoly3d`; and scaled LTX-Video frame counts + smooth playback rate in `aivideo` so clips never hard-loop). Always match each scene's physical action, props, and camera view to what the narration literally says, and ensure `dist/` is built (`pnpm run build`) after any `src/` edit.

| Mode (`visualMode`) | Look & Best For | Speed | Playbook (read before writing JSON) |
| --- | --- | --- | --- |
| `lowpoly3d` | Viral 3D flat-shaded couple-in-bed comedy skits, camera cuts, blinking, lip-sync, red-highlighted italic captions | ~30s | [`references/lowpoly3d.md`](references/lowpoly3d.md) |
| `paint` | *The Paint Explainer*-style MS Paint doodles via local RTX 4070 (`sdxl-turbo`), boiling lines, yellow captions, cut SFX | ~60s | [`references/paint.md`](references/paint.md) |
| `cutout` | Consistent 2D cartoon host with 3-frame lip-sync, blinking, squash-and-stretch, props, cut SFX | ~20s | [`references/cutout.md`](references/cutout.md) |
| `aivideo` | Real moving AI-generated `.mp4` clips per scene via local `Lightricks/LTX-Video` on RTX 4070 | ~3-6m | [`references/aivideo.md`](references/aivideo.md) |
| `stickman` | Code-drawn multi-beat stick-figure animation (poses, props, ghost partners, room settings) | ~35s | [`references/stickman.md`](references/stickman.md) |
| `broll` | Stock (Pixabay/Pexels) or local `broll/*.mp4` footage with Whisper captions | ~35s | [`references/broll.md`](references/broll.md) |

For advanced hand-authored 2D/whiteboard/pixel/mythology styles beyond these 6 modes, hand off to the installed `directing-stickman-videos` skill (`C:\Users\Admin\.agents\skills\directing-stickman-videos\SKILL.md`).

## Step 2: Write the Batch JSON (Strict Retention Rules)

Copy the exact Golden Template from the chosen mode's playbook into `batches/YYYY-MM-DD-<mode>-<slug>.json`, then replace only the values. Follow every rule below:

- **Scenes**: 4 to 6 scenes (`22s–35s` total, `65–105` words total).
- **Scene 1 (Hook, 0–2s)**: Max **14 words**. Drop straight into the conflict, absurd moment, or claim. Never open with `"Did you know"`, `"In today's video"`, or `"Hey guys"`.
- **Hooks metadata**: Always provide 3 distinct `hookOptions` and set `selectedHook` to Scene 1's exact `text`.
- **Pacing**: 10–18 words per scene so shots cut every 3–5 seconds.
- **Ending**: Close with a punchline, twist, or loop-back line (never `"Like and subscribe"`).
- **Voice**:
  - **Local Kokoro CPU TTS (default, fast, 100% local via `kokoro-js`)**:
    - Male: `am_michael` (natural warm male, great at `voiceSpeed: 1.1`–`1.15`), `am_puck` (energetic), `am_onyx` (deeper), `am_adam`, `am_echo`, `am_eric`, `am_fenrir`, `am_liam`, `bm_george`, `bm_lewis`.
    - Female: `af_heart`, `af_bella`, `af_sarah`, `af_nova`, `bf_emma`.
  - **Local Chatterbox RTX 4070 GPU TTS (zero-shot voice cloning, 100% local)**: `chatterbox` (balanced), `chatterbox_calm` (warm), `chatterbox_expressive` (punchy). Optional reference clip: `"voicePromptPath": "C:/abs/path/to/10s-sample.wav"` in `config` (defaults to `static/voices/male-deep-ref.wav`).
  - **Cloud Edge Neural (only if explicitly requested by the user)**: `en-US-BrianMultilingualNeural`, `en-US-AndrewMultilingualNeural`, `en-US-AvaMultilingualNeural`, `en-US-GuyNeural`. Never jump to cloud Edge TTS when local Kokoro/Chatterbox is available.
- **Own voiceover (optional)**: If the user gives a local audio file (`.wav`, `.mp3`, `.m4a`), set `"audioPath": "C:/abs/path/to/voice.wav"` in `config` (supported in `lowpoly3d`, `paint`, `cutout`, `aivideo`). Whisper auto-syncs all scene cuts and captions to it.

## Step 3: Validate, Render, and Verify (PowerShell 5.1)

Always chain commands with `;` (never `&&`). Never open visible windows.

1. **Dry-run first (mandatory)**:
   ```powershell
   pnpm run automate -- --file batches/<file>.json --dry-run --force
   ```
   Fix every error or retention warning before rendering.

2. **Render**:
   ```powershell
   pnpm run automate -- --file batches/<file>.json --force
   ```
   Outputs save to `output/YYYY-MM-DD_<topicKey>.mp4` and `.meta.json`.

3. **Verify frames, loudness, and port (mandatory before replying)**:
   ```powershell
   $ff = ".\node_modules\.pnpm\@ffmpeg-installer+ffmpeg@1.1.0\node_modules\@ffmpeg-installer\win32-x64\ffmpeg.exe"
   & $ff -hide_banner -y -i "output\<video>.mp4" -vf "fps=1/4,scale=360:-1,tile=3x2" -frames:v 1 "output\<video>_contact.png"
   & $ff -hide_banner -i "output\<video>.mp4" -af "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=summary" -f null NUL 2>&1 | Select-String -Pattern "Duration|Input Integrated|Input True Peak"
   $conn = Get-NetTCPConnection -LocalPort 3123 -State Listen -ErrorAction SilentlyContinue; if ($conn) { "Port 3123 BUSY" } else { "Port 3123 is free" }
   ```
   - Inspect `output\<video>_contact.png` (confirm clean framing, readable captions, no AI artifacts), then delete `_contact.png`.
   - Confirm loudness is near `-14 LUFS`, true peak `<= -1.5 dBTP`, and port `3123` is free.
   - If a render fails, read the tail of `data\server.log` before retrying.

## Hard Prohibitions

- Never skip `--dry-run`.
- Never commit, push, or upload to YouTube unless the user explicitly asks.
- Never modify `src/` during a normal Short creation request.
