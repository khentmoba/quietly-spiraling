# Channel & Content Guidelines — Quietly Spiraling

## Channel Identity

- **Channel Name:** Quietly Spiraling (YouTube Shorts, TikTok, Instagram Reels)
- **Visual Identity:** Midnight Knot (`output/pfp-mockups/pfp-neutral-2-midnight-knot.png`, `output/pfp-mockups/youtube-banner-midnight-knot.png`)
- **Brand Palette:** Dark slate (`#141619`–`#2a2d36`), warm paper/chalk white (`#fbf8f0`), ink (`#171717`), coral (`#e5523d`), amber (`#e6b94d`).

## Purpose & Content Scope

All scripts, batches, and reels created in this repo should serve **Quietly Spiraling**'s core sweet spot: **relationships, human behavior, and overthinking**.

Every video should fit into one of two cohesive formats that feel like the same world:

1. **Relatable Relationship Stories:** Short, emotionally observant vignettes about dating dynamics, texting/silence, mixed signals, attachment, and quiet overthinking (similar in feel to *Maya Will Be Fine* / *Bob*).
2. **Human Behavior & Psychology Explainers:** Stickman or simple visual breakdowns explaining *why* people do what they do in relationships, social dynamics, and everyday life.

## Guardrails (What Not to Generate)

- **Stay on-niche:** Do not generate off-topic reels (e.g., generic tech/AI news, finance/hustle tips, random history trivia, or disconnected "weird facts") unless the user explicitly asks for them.
- **Keep the tone grounded:** Honest, relatable, and slightly wry — never preachy, clinical, or corporate.
- **Design for short-form retention (9:16):** Lead with an immediate 0–2s emotional or behavioral hook, keep pacing tight, and aim for moments viewers want to save or DM to someone.

## Architecture & Pipeline Pointers

- **Reel workflow & 6 visual modes (`stickman`, `lowpoly3d`, `paint`, `cutout`, `aivideo`, `broll`):** `skills/quietly-spiraling-reel/SKILL.md`
- **Canonical schemas & stickman allowlists:** `src/types/shorts.ts` and `src/types/stickman-enums.json`
- **Batch validator, local server runner & output writer:** `scripts/automate-shorts.mjs`
- **100% local TTS backends (default here — never jump to cloud Edge TTS):** `src/short-creator/libraries/Kokoro.ts` (CPU voices) and `src/short-creator/libraries/ChatterboxTTS.ts` (GPU voice cloning)
- **Post-render media, loudness, contact-sheet & caption-diff verifier:** `skills/reel-autopilot/scripts/verify_reel.py`

## Checks

- `pnpm run check` runs every guardrail: stickman enum sync, `tsc --noEmit`, `eslint src`, `vitest run`. The pre-commit hook (`.githooks/pre-commit`, installed by `pnpm install`) runs the same command.
- Edit `src/types/stickman-enums.json`, never the generated file next to it. `pnpm run sync:enums` regenerates `src/types/stickman-enums.generated.ts`; `pnpm run check:enums` fails when they drift.
