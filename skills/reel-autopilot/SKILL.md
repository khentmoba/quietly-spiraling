---
name: reel-autopilot
description: >-
  End-to-end, self-verifying Instagram Reels, YouTube Shorts, and TikTok autopilot for Quietly
  Spiraling (short-video-maker). Orchestrates topic deduplication, hook scoring (reels-script),
  6-mode local Remotion rendering (shorts-studio), Instagram caption/safe-zone packaging
  (reels-packaging), and deterministic self-verification (verify_reel.py + visual contact-sheet
  inspection) in one autonomous loop. Use whenever the user asks to "make a reel end to end",
  "automate a reel", "produce a Quietly Spiraling reel", "run the full pipeline", or "make a
  quality reel and verify it", even if they let you choose the topic and visual mode.
---

# Reel Autopilot — Quietly Spiraling (Self-Verifying)

Produces a publish-ready, visually and technically verified 9:16 Reel from a topic (or from scratch) in one autonomous pass. Chains the three project skills (`skills/reels-script`, `skills/shorts-studio`, `skills/reels-packaging`) and enforces a deterministic self-verification gate (`verify_reel.py` + visual contact-sheet check) before replying.

## Stage 1 — Deduplicate & Pick Topic + Mode

1. Read `AGENTS.md` (Quietly Spiraling voice, Midnight Knot palette, relationships/human behavior/overthinking guardrails) and `output/history.json`.
2. Choose a fresh `topicKey` not already in `output/history.json`.
3. Pick the best `shorts-studio` visual mode for the concept and read **only** its playbook under `skills/shorts-studio/references/`:
   - `cutout` (~20s): snappy 2D host explainers with lip-sync, props, and Midnight Knot warm-paper (`#fbf8f0`) styling.
   - `lowpoly3d` (~30s): deadpan couple-in-bed/room comedy skits built for partner DM shares.
   - `paint` (~60s): MS Paint comedy explainers (`sdxl-turbo` local GPU).
   - `stickman` (~35s): multi-beat psychology/overthinking animations with ghost partners and settings.
   - `broll` (~35s) / `aivideo` (~3–6m): atmospheric vignettes or moving AI scenes.

## Stage 2 — Script & Pre-Render Gate (`skills/reels-script`)

1. Draft 3–5 distinct hooks from `skills/reels-script/hooks.json` and score them with `hookscore.py`. Pick a `selectedHook` scoring **`>= 65`** with **0 dealbreakers**, **10–14 words**, and **passes the Stranger Test** (names the exact situation on frame 1 so a cold viewer is never confused — never open with contextless *"those dots"* or *"stop doing this"*).
2. Write 5–6 scenes (`28–38s`, `75–115` words) with muted-first `onScreenText` (`<= 6` words, distinct from spoken lines) and a loop-back or DM-share punchline.
3. Write an Instagram-ready `description` in the batch JSON (125-char hook line 1, 1–2 search-keyword body lines, 1 DM-share/save CTA, 3 niche hashtags below the fold, zero `#shorts`/`#fyp`/`#viral` tags).
4. Save to `batches/YYYY-MM-DD-<mode>-<slug>.json` and run all three pre-render gates:
   ```powershell
   python skills/reels-script/scripts/hookscore.py --batch batches/<file>.json
   python skills/reels-script/scripts/beats.py --batch batches/<file>.json --target 28
   pnpm run automate -- --file batches/<file>.json --dry-run --force
   ```
   Fix every error or retention warning before rendering.

## Stage 3 — Render Locally (`skills/shorts-studio`)

Run headless from repo root:
```powershell
pnpm run automate -- --file batches/<file>.json --force
```
Wait for completion; confirm `output/YYYY-MM-DD_<topicKey>.mp4` and `.meta.json` are written. If it fails, inspect the tail of `data/server.log` before retrying.

## Stage 4 — Mandatory Self-Verification Gate

Run the single-command verifier (checks hook score, beat timing, IG caption lint, `1080x1920` `h264`/`aac` specs, `-16..-12 LUFS`, `<= -1.0 dBTP`, port `3123` free, `history.json` logging, and generates the 3x2 contact sheet):

```powershell
python skills/reel-autopilot/scripts/verify_reel.py `
  --batch batches/<file>.json `
  --mp4 output/<video>.mp4 `
  --meta output/<video>.meta.json `
  --keywords "<kw1>,<kw2>,<kw3>"
```

**Self-Check & Repair Loop (Never Skip):**
1. If `verify_reel.py` exits non-zero, fix the exact failing gate (`CAPTION_LINT`, `HOOK_SCORE`, `BEAT_TIMING`, `VIDEO_SPECS`, or `ENV_CLEAN`) and re-run until `VERDICT PASS`.
2. Visually inspect `output/<video>_contact.png` with `view_image`. Confirm:
   - Subject and captions stay inside Instagram's 9:16 + 4:5 + 3:4 safe zones (clear of top 250px, bottom 350px, right 120px).
   - Expressions/poses/scenes vary cleanly across beats with zero visual glitches or clipped text.
   - If framing or visuals fail, adjust the batch JSON, re-render, and re-verify.
3. Delete `output/<video>_contact.png` once visual inspection passes so `output/` stays clean.

## Stage 5 — Final Deliverable Format

Deliver a concise handoff with:
- **Files**: clickable paths to the `.mp4`, `.meta.json`, and batch `.json`.
- **Verification Scorecard**: Hook score, duration/loudness (`LUFS` / `dBTP`), caption verdict, visual inspection result, and port `3123` status.
- **Instagram Caption**: the `caption.py`-verified copy-paste block.
- **Midnight Knot 3:4 Cover Brief**: 2–5 bold words (`>= 60px`), focal visual, and brand hex colors (`#141619`, `#fbf8f0`, `#e5523d`, `#e6b94d`) plus native in-app upload reminders (cover, High-Quality Uploads, optional Trial Reel).
