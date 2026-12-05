---
name: quietly-spiraling-reel
description: >-
  Swarm-powered, one-command Instagram Reels / YouTube Shorts / TikTok factory for Quietly
  Spiraling (relationships, texting anxiety, overthinking, human behavior) across all 6 local
  visual modes (stickman, lowpoly3d, paint, cutout, aivideo, broll) with local TTS (Kokoro CPU
  voices or Chatterbox GPU voice cloning). Prompts the user to pick a visual mode when none is
  specified, fans out parallel Swarm workers—inheriting the main thread's exact model and
  reasoning effort—to race competing Story Blueprint angles (best-of-3) or draft multi-reel
  batches in parallel, runs an unslop pass and offline pre-render gates on every candidate,
  scores anonymized arms with a fresh blind rate-loop rater against a frozen rubric, then
  serially renders and verifies the winner into a 9:16 Reel with optional dark-mode
  PhoneChatInsert, synchronized SFX, and local narration. Use whenever the user asks to "make a
  reel", "automate a reel", "create a quietly spiraling video", "make a texting/overthinking
  short", "batch reels", "swarm a reel", or "render a reel end to end".
---

# Quietly Spiraling Reel Factory (Swarm-Powered)

Produce a verified, publish-ready 9:16 Reel (or multi-reel batch) by pairing the global **Swarm** pattern (Frame → Fan out → Aggregate → Report) with the deterministic Python blueprint compiler and local renderer. You never hand-write 180-line Remotion JSON—Swarm workers draft and gate-test tiny 25-line Story Blueprints in parallel, and the coordinator renders the winner(s) serially.

## Workspace

- **Repo root**: `C:\Applications\short-video-maker`
- Run all commands from the repo root using PowerShell 5.1 (headless only—never open browser windows or GUI players).

## Swarm Rules (Read Before Spawning)

1. **Inherit Main-Thread Model & Effort (Always):** Every swarm worker must run on the **exact same model and reasoning effort as the main thread**. When spawning workers (e.g., `spawn_agent`), **omit `model` and omit `reasoning_effort`** so they inherit the parent configuration automatically. Never override workers with a hardcoded model slug (ignore the fallback model in the global `swarm` skill) and never downgrade workers to a smaller model or lower effort.
2. **Parallelize Creative + Dry-Run Gates Only:** Blueprint writing, `hookscore.py`, `beats.py`, and `produce_reel.py --dry-run` are stateless and offline, so workers run them concurrently with zero contention.
3. **Serialize Rendering (One at a Time):** Never run `produce_reel.py` (without `--dry-run`) in parallel. Local rendering binds port `3123`, uses the local GPU (Chatterbox / SDXL-Turbo / LTX-Video / Remotion), and appends to `output/history.json`—concurrent renders will collide or OOM.
4. **Clean Child Lifecycle:** Spawn all N workers in a single turn with isolated output paths. When a worker finishes, call `interrupt_agent` on it (in Codex) so it is marked done cleanly. If a worker drops out, proceed with the remaining N-1 workers and note the dropout in the final report.

## Phase 1 — Frame (Mode Prompt, Local Voice, Archetype & Swarm Shape)

### 1a. Visual Mode Gate (ALWAYS Ask Unless User Specified One)

Never default silently to `stickman`. If the user did **not** name a visual mode in their prompt, **ask them to pick one of the 6 modes** before spawning Swarm workers or drafting blueprints:

`stickman` animated stickman acting (~35s) · `lowpoly3d` 3D living-room skit (~30s) · `cutout` 2D cartoon host (~20s) · `paint` MS Paint explainer (~60s) · `aivideo` LTX-Video full motion (~3-6m) · `broll` stock/local footage (~35s)

Look, speed, required scene fields, and the per-mode animation expectations live in `references/animation-standard.md` (mode schema detail in `skills/shorts-studio/references/<mode>.md`). If the user already named a mode (e.g. "make a lowpoly3d reel"), skip asking and proceed.

Every mode renders continuous, non-looping storytelling animation where the visuals act out the exact narrated action. That standard, per mode, is in `references/animation-standard.md` and is mandatory before you write a blueprint.

### 1b. Local TTS Voices (100% Local First — Never Jump to Cloud Edge TTS)

Two local engines ship with the repo: **Kokoro** (`kokoro-js`, CPU, default `am_michael` at `voiceSpeed` 1.1-1.15) and **Chatterbox** (GPU voice cloning: `chatterbox`, `chatterbox_calm`, `chatterbox_expressive`). For a supplied voiceover, set `"audioPath"` and Whisper syncs cuts and captions.

Full voice catalog: `references/voices.md`. Rule: to swap or audition voices, use local Kokoro or Chatterbox clips, never cloud `en-US-*Neural` voices unless the user asks.

### 1c. Deduplicate, Pick Archetype & Declare Swarm Shape

1. Read `output/history.json` to see existing `topicKey` values so you never repeat one.
2. Choose fresh kebab-case `topicKey`(s) prefixed with the chosen mode (example: `lowpoly3d-left-on-read-6-hours`, `paint-2am-overthinking`, `stickman-typing-dots-vanished`).
3. Pick one of the two archetypes per reel:
   - `texting_spiral` — Use for anything involving texts, typing dots, read receipts, dry replies, or ghosting. Automatically opens full-frame on a dark-mode phone screen (Scene 1) and cuts back to live panicked draft typing/erasing (Scene 4) across modes whenever `phone` messages are supplied.
   - `behavior_explainer` — Use for non-texting relationship/overthinking/psychology topics (e.g., 2 AM fake arguments, pulling away after closeness, replaying awkward moments).
4. Declare the **Swarm shape** and **done predicate** up front:
   - **Single Reel (default) — Best-of-3 Race (`best-of`):** Fan out 3 parallel workers on the same topic with distinct creative angles (`arm1`: blunt friend callout, `arm2`: absurd spiral escalation, `arm3`: dry deadpan psychology twist). Each worker writes an isolated `batches/_blueprint-<topicKey>-arm<N>.json` with `topicKey: "<topicKey>-arm<N>"` so compiled outputs never collide.
   - **Multi-Reel Batch (N reels requested) — Partitioned Slices:** Fan out N parallel workers, one per distinct `topicKey`, each writing `batches/_blueprint-<topicKey>.json`.
   - *(Escape hatch: only skip Swarm if the user explicitly asks for a single quick draft with no swarm.)*

## Phase 2 — Fan Out Swarm Workers (Blueprint + Dry-Run Gate)

Read `references/swarm-briefs.md` for the ready-to-use worker brief templates. Every brief must point the worker at `references/examples.md`, `references/blueprint-rules.md`, and `references/animation-standard.md`. Spawn all workers in one turn (inheriting main-thread model and effort).

Each worker must:
1. Write its isolated Story Blueprint JSON following `references/blueprint-rules.md`.
2. Run an **`unslop` pass** on all spoken `text`, `captionHook`, `captionBody`, `cta`, and `pinnedComment` fields (strip AI vocabulary, *"Not just X, but Y"* framing, forced rules of three, em dashes, therapy-speak, filler, and mannered prose—plain blunt friend voice only).
3. Run `python "<path-to-this-skill>/scripts/produce_reel.py" --blueprint "<worker-blueprint-path>" --dry-run` from the repo root.
4. If any pre-render gate fails, fix its blueprint and re-run `--dry-run` until all 3 gates pass.
5. Return a concise status (`PASS`, `ISSUES`, or `BLOCKED`) with exact `HOOK_SCORE`, `BEAT_TIMING`, `selectedHook`, `onScreenText` list, punchline, and `COMPILED_BATCH` path.

**Blueprint writing rules:** the full contract (voice & edge, `title`, caption metadata, Stranger Test hook, pacing and scene counts, mode-specific fields, `onScreenText`, punctuation, stickman allowlists) is in `references/blueprint-rules.md`. Give it to every worker; the compiler enforces the mechanical half.

## Phase 3 — Blind Rate-Loop, Unslop & Promote Winner(s)

1. Collect every worker's terminal report. Discard any worker that did not report verified `--dry-run` gate output (`HOOK_SCORE`, `BEAT_TIMING`, `DRY_RUN`); respawn once if needed, or record a gap.
2. **Blind Rate-Loop (`rate-loop` pattern):** Spawn **1 fresh, no-context blind rater** (inheriting the main thread's exact model and reasoning effort—omit `model` and `reasoning_effort`) using **Template C** and the **Frozen 4-Dimension Rubric** in `references/swarm-briefs.md`.
   - Pass the passing blueprints anonymized (`Candidate A / B / C`, no author hints) along with their `HOOK_SCORE` and `BEAT_TIMING`.
   - The rater scores each candidate out of `10.0` against fixed `5 / 7 / 8 / 9 / 10` anchors (Stranger Test Hook 30%, Human Voice / Unslop 25%, Muted-First Punch 20%, Escalation & DM-Share Punchline 25%) and lists exact line-level fixes for the top candidate.
   - Call `interrupt_agent` on the rater once its report arrives.
3. **Polish Cap (`target >= 8.5/10`, max 1 polish round):**
   - **For a Best-of-3 Race:** Copy the top-rated blueprint to `batches/_blueprint-<topicKey>.json` and strip `-arm<N>` back to the clean `topicKey`. If its blind score is `< 8.5/10` (or the rater flagged any AI tell / weak line), apply the rater's concrete fixes plus one final **`unslop`** sweep, then re-run `produce_reel.py --blueprint "batches/_blueprint-<topicKey>.json" --dry-run` to confirm all 3 gates still pass (optional 1 quick re-rate if it started `< 8.0`). Delete all temporary `-arm<N>` blueprints, compiled `-arm<N>` batch JSONs, and `-arm<N>_upload_kit.md` drafts so `batches/` stays clean.
   - **For a Multi-Reel Batch:** Run the single blind rater across all passing slices in one call; apply concrete fixes + `unslop` + `--dry-run` re-check to any slice scoring `< 8.5/10`.
4. If the user only requested a `--dry-run` / script check, stop here and present the Swarm + Blind Rater comparison table, winning script, and Upload Kit preview.

## Phase 4 — Serial Render, Visual Check & Cleanup

For the winning blueprint (or each passing slice in a batch, **one at a time, never in parallel**):

### 4a. Render & Auto-Verify
Run `produce_reel.py` from the repo root:

```powershell
python "<path-to-this-skill>/scripts/produce_reel.py" --blueprint "batches/_blueprint-<topicKey>.json"
```

This single command automatically:
1. Validates your blueprint and compiles it into `batches/YYYY-MM-DD-<topicKey>.json` using the chosen `visualMode` (`stickman`, `lowpoly3d`, `paint`, `cutout`, `aivideo`, or `broll`), local TTS (`am_michael` / Kokoro or `chatterbox`), optional `PhoneChatInsert`, and timed `sfxCues`.
2. Runs pre-render gates (`hookscore.py >= 65` with 0 dealbreakers, `beats.py`, and `pnpm run automate -- --dry-run`).
3. Renders the 9:16 MP4 locally (~20–90s depending on mode, or ~3–6m for `aivideo`).
4. Runs `verify_reel.py` across all 6 quality gates (`1080x1920`, `h264/aac`, default `26–45s` or `56–64s` when `durationTargetSec` is 60, `-16..-12 LUFS`, `<= -1.0 dBTP`, port `3123` free) and generates `<video>_contact.png`.

**If a gate fails:** Read the exact error line printed by `produce_reel.py`, edit `batches/_blueprint-<topicKey>.json` to fix that one issue (e.g., shorten/sharpen `selectedHook` or trim/add 10 words across scenes), and re-run `produce_reel.py`.

### 4b. Visual Check & Cleanup (Mandatory)

1. Open the `CONTACT_SHEET` path printed by `produce_reel.py` with `view_image`.
2. Confirm:
   - Dark-mode phone screen (if `texting_spiral`) shows crisp bubbles/draft with zero overlap against bottom captions.
   - Scenes look like real narrative-matched animation—every beat visually matches what is spoken (e.g. holding/looking down at a phone when checking a text, never random unrelated props), active talking/lip-sync, camera angle changes across beats, zero frozen frames or slideshow feel, zero AI artifacts on `paint`/`aivideo`, and readable captions inside safe zones.
3. Delete both temporary files so the repo stays clean:
   ```powershell
   Remove-Item -LiteralPath "<CONTACT_SHEET>" -Force -ErrorAction SilentlyContinue
   Remove-Item -LiteralPath "batches/_blueprint-<topicKey>.json" -Force -ErrorAction SilentlyContinue
   ```

## Phase 5 — Consolidated Swarm Report & Upload Kit

ALWAYS include both the **Swarm Summary** and the complete **Upload Kit** in your final reply so the user never has to ask for them separately:
- **Swarm & Blind-Rater Report**: Compact result table (worker arm/slice, angle/topic, `HOOK_SCORE`, duration/words, blind rater score `/10`, status, winner/polish note, or dropout notes) + the selection rule (`best-of` or `partition`), `unslop` pass status, and confirmation that all workers and the blind rater inherited the main thread's model and reasoning effort.
- **Files**: clickable paths to each `.mp4`, `.meta.json`, `UPLOAD_KIT` (`.md`), and compiled batch `.json`.
- **Verification**: Hook score, duration, loudness (`LUFS` / `dBTP`), visual check result, and port `3123` status.
- **Upload Kit (paste directly from `produce_reel.py` / `_upload_kit.md`)**:
  - **YouTube Shorts**: Title (`<= 60` chars), Description (with `#Shorts` + 3 niche tags), and Pinned Comment.
  - **Instagram Reels**: Verified Caption (with DM-share CTA + 3 niche tags), 3:4 Cover Text, and in-app settings reminder.
  - **TikTok**: Search-intent Caption (with 4 niche tags, zero `#fyp`/`#viral`) and Pinned Comment.
