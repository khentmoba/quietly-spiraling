# Mode Selection & Animation Standard

Referenced from `SKILL.md` §1a and the worker briefs in `swarm-briefs.md`.
Per-mode schema detail (custom `lowpoly` / `cutout` overrides) lives in
`skills/shorts-studio/references/<mode>.md`.

## Mode Selection (`visualMode`)

| Mode | Look & Best For | Speed | Extra Scene Fields Needed |
| --- | --- | --- | --- |
| `stickman` | Animated stickman acting (3-beat poses, caption-synced lip-sync, gesturing hands, camera cuts) | ~35s | None (compiler generates 3-beat acting) |
| `lowpoly3d` | Animated 3D living-room two-character skit (dolly camera cuts, lip-sync, arm/torso acting, listener reactions) | ~30s | Optional `lowpoly` (compiler auto-alternates cameras) |
| `cutout` | Animated 2D cartoon host (caption-synced lip-sync, torso squash-stretch, blinking, waving arms, props) | ~20s | Optional `cutout` (compiler auto-varies poses/accents) |
| `paint` | Animated MS Paint Explainer (SDXL-Turbo doodles + live talking hand-drawn host, lip-sync, kinetic camera punches) | ~60s | `imagePrompt` (8-16 words, `stickman` + action + prop) or `imagePath` |
| `aivideo` | Full-motion AI `.mp4` animation via local `Lightricks/LTX-Video` (seamless looping + camera push-in) | ~3-6m | `videoPrompt` (12-25 words of active character movement + camera motion; 4-5 scenes max) or `videoPath` |
| `broll` | Motion stock/local `.mp4` footage with continuous Ken Burns drift & Whisper captions | ~35s | `searchTerms` (2-3 concrete filmable action/motion phrases per scene) |

## Real Animation Standard (All 6 Modes — Never a Slideshow)

Every mode renders **continuous, non-looping storytelling animation**: text-matched mouth visemes, phrase-triggered non-repeating spring gestures, monotonic action arcs, and progressive camera movement. Never forward-reverse sine loops or static slides.

- **Visual-Verbal Sync (Mandatory across all 6 modes):** Every scene must visually act out the exact action the narration describes. If the line says *"you check your phone"* or *"you reread the text"*, the viewer must see the character **pull out and look down at a glowing phone, scroll, then snap up to react** (or cut to a full-frame `phoneChat` cutaway). Never generic arm waving or unrelated preset props.
- **Continuous 4-beat progression (every ~1.2-1.6s):** Keep scenes brisk (**3-5s**) and use per-scene `cue` (`check_phone` | `night_clock` | `brain_loop` | `argue` | `payoff`) or explicit multi-beat direction (`animation`, `lowpoly`, `cutout`, or `phoneChat` cutaways):
  - `stickman`: 4 progressive `beats` with real spatial walking travel across the stage (`characterX` moving `0.28 -> 0.48 -> 0.62`), monotonic 4-stage `check_phone` (pull phone -> stare/scroll with blue face glow -> shock snap-up -> exasperated gesture), word-driven visemes, and comic FX sparks.
  - `lowpoly3d`: 4 progressive `beats` per scene with monotonic orbital dolly arcs (zero back-and-forth camera oscillation), word-driven 3D visemes/gestures, reactive listener acting, and monotonic `phone` / `phone_lookup` with a 3D glowing smartphone.
  - `cutout`: 4 progressive `beats` per scene with word-driven visemes, non-repeating phrase gestures, comic burst lines, monotonic `phone`/`phone_lookup` arcs, and expressive props (`phone`, `clock`, `brain`, `heart`, `speech`, `trophy`).
  - `paint`: Pairs action-specific `imagePrompt` scenes (`stickman` + exact physical action + prop) with animated self-drawing red/yellow marker callouts, continuous pan/push-in, and a live word-driven talking doodle host (who pulls out a phone on texting beats). Use `phoneChat` cutaways for direct text-reading beats.
  - `aivideo`: Scales LTX-Video `numFrames` up to 121 (~5s) per scene and adjusts `playbackRate` smoothly so clips play continuously forward without hard loop resets. Always write `videoPrompt` with continuous forward physical action + camera motion.
  - `broll`: Plays action-matched moving clips (`close up person checking phone night`, `person pacing bedroom worried`, `hands typing smartphone screen`) with continuous monotonic push-in and brisk scene cuts. Never static stills.
- **Fresh `dist/` guarantee:** `produce_reel.py` automatically checks if `src/` is newer than `dist/index.js` and runs `pnpm run build` before rendering, so renderer/schema updates are always live.
