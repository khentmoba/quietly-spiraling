---
name: reels-script
description: >-
  Write, hook-score, and time Instagram Reels (plus Shorts/TikTok) scripts for Quietly Spiraling
  (relationships, human behavior, and overthinking). Use whenever the user asks to script a Reel,
  write or rate hooks, fix early drop-off, tighten pacing, check a beat sheet, brainstorm a Trial
  Reel angle, optimize for DM shares or saves, or says "what should I say in this reel", "make a
  reel script about X", or "rewrite the first 3 seconds". Runs local hookscore.py and beats.py
  and outputs scenes ready for skills/shorts-studio. Does not render video (route to
  skills/shorts-studio) or lint upload captions/covers (route to skills/reels-packaging).
---

# Reels Script & Hook Strategy — Quietly Spiraling

Writes and validates Instagram-first 9:16 scripts tailored to **Quietly Spiraling** (`AGENTS.md`), ready to drop directly into `skills/shorts-studio/SKILL.md` batch JSON.

## Local Tools (Always Run Before Rendering)

Two zero-dependency Python scripts live in `skills/reels-script/scripts/`. Never eyeball hook strength or pacing:

```powershell
python skills/reels-script/scripts/hookscore.py --hook "Your hook line here"
python skills/reels-script/scripts/hookscore.py --batch batches/<file>.json
python skills/reels-script/scripts/beats.py --batch batches/<file>.json --target 30
```

## Step 0 — Brand & Guardrail Check

Read `AGENTS.md` and `output/history.json` (avoid repeating an existing `topicKey`).
- **Niche**: Relationships, human behavior, and overthinking only. No generic tech/AI news, hustle tips, or off-topic trivia unless explicitly requested.
- **Voice**: Honest, observant, relatable, slightly wry — never preachy, clinical, or corporate.
- **Two Cohesive Formats**:
  1. **Relatable Relationship Stories** (dating dynamics, texting/silence, mixed signals, attachment, quiet overthinking) → pairs best with `lowpoly3d`, `cutout`, or `broll`.
  2. **Human Behavior & Psychology Explainers** (why people do what they do in relationships, social dynamics, 2 a.m. spirals) → pairs best with `paint`, `stickman`, or `cutout`.

## Step 1 — Instagram Reels Discovery Mechanics

Optimize every script for the three signals that push Reels to non-followers:
1. **3-Second Layered Hook**: Fire three hooks simultaneously at `0:00`:
   - **Spoken hook**: 10–14 words (~3–4.5s), starts with zero greeting or preamble **and passes the Stranger Test** — a cold viewer scrolling onto frame 1 must immediately understand the exact situation (e.g., naming *texting*, *a dream*, *a 2 a.m. argument*) without needing Scene 2 for context. Never use contextless demonstratives like *"those dots"* or *"this habit"* before naming what they are.
   - **On-screen hook**: <= 6 blunt words, written separately from the spoken line so muted viewers get the hook in 1 second.
   - **Visual hook**: Immediate motion/conflict on frame 1 (camera cut, expressive pose, absurd scene title).
2. **DM Sends-Per-Reach (Primary Share Signal)**: Sends carry ~3–5× more discovery weight than likes. Build at least one "I have to send this to them" line or couple/friend dynamic into every script.
3. **Muted-First Structure**: Read only the `onScreenText` lines top-to-bottom. If the story doesn't make sense with sound off, rewrite the on-screen lines before touching the voiceover.

## Step 2 — Generate & Score 3–5 Hook Options

Read `skills/reels-script/hooks.json` (16 Quietly Spiraling formulas) and draft **3 to 5 distinct hooks** from different families. Score them immediately:

```powershell
@'
Hook option 1
Hook option 2
Hook option 3
'@ | python skills/reels-script/scripts/hookscore.py -
```

- **Gate**: The winning `selectedHook` must score **`>= 65`** with **zero dealbreakers** (no "Did you know", "In this video", "Hey guys", "Stop scrolling", or vague filler openers).
- If `hookscore.py` flags a weak property (`LENGTH`, `SPECIFICITY`, `STAKES`, `FRONTLOAD`, `ADDRESS`), tighten that exact property and re-run.

## Step 3 — Draft the 4–6 Scene Beat Sheet & Time It

Target **28–38 seconds** (`75–115` words total) across **5 to 6 scenes** (12–18 words per scene so visuals reset every 4–5 seconds):

| Beat | Window | Job |
| --- | --- | --- |
| **Scene 1 — Hook** | 0–3s | Drop into the conflict, absurd moment, or behavioral truth. |
| **Scene 2 — Confirmation** | 3–8s | Prove the hook is painfully real with a specific detail or escalation. |
| **Scenes 3–4 (–5) — Payoff** | 8–25s | Deliver one clear emotional recognition, twist, or psychological mechanism. One idea only. |
| **Final Scene — Loop / Punchline** | 25–33s | End on a wry punchline, subtle loop-back to Scene 1, or quiet DM-share trigger (never "Like and subscribe"). |

Run `beats.py` on the draft scenes (or directly on the saved batch JSON):

```powershell
python skills/reels-script/scripts/beats.py --batch batches/<file>.json --target 30
```

- **Gate**: Scene 1 `<= 3.0s`, no single scene dragging past `5.5s` without a visual beat change, total runtime inside `22–35s`.

## Step 4 — Trial Reels & Testing Strategy (Optional)

When testing a new hook angle or visual mode (`lowpoly3d` vs `paint` vs `stickman`) for the same topic:
- Keep Scenes 2–5 identical and swap only Scene 1's spoken + on-screen hook (score both with `hookscore.py`).
- Note in the packaging handoff if the Reel is a **Trial Reel** candidate (non-follower test before sharing to main grid).

## Handoff to Rendering & Packaging

1. **Render**: Pass the validated `hookOptions`, `selectedHook`, and 4–6 scenes (`text` + `onScreenText`) into `skills/shorts-studio/SKILL.md` to build `batches/YYYY-MM-DD-<mode>-<slug>.json`, run `--dry-run`, and render.
2. **Package**: After rendering to `output/`, run `skills/reels-packaging/SKILL.md` to lint the Instagram caption (`caption.py`), verify 9:16 codec/safe-zone specs, and write the grid-safe cover brief.

## Output Template & Worked Example

Present every finished script package in this compact shape so it drops straight into a `shorts-studio` batch JSON:

- **Format & Visual Mode**: `Relatable Relationship Story` or `Human Behavior & Psychology Explainer` + recommended mode (`lowpoly3d`, `paint`, `cutout`, `stickman`, `aivideo`, `broll`).
- **Scored Hook Options** (`hookscore.py` output): 3 options with scores + `selectedHook`.
- **Timed Scene Table** (`beats.py` output): Scene #, window, `text`, `onScreenText` (<= 6 words, muted-first), and visual cue.
- **DM-Share / Trial Reel Note**: 1 line explaining why a viewer sends this to someone.

**Example (compact):**
- **Format & Mode**: Relatable Relationship Story → `paint` (or `stickman`)
- **Selected Hook** (`hookscore.py`: `78.4 STRONG`): *"They replied 'okay.' with a period and now your brain is rewriting five texts."* (`onScreenText`: `"THE PERIOD AFTER 'OKAY.'"`)
- **Scene 1 (0–3s)**: `text`: *"They replied 'okay.' with a period and now your brain is rewriting five texts."* | `onScreenText`: `"THE PERIOD AFTER 'OKAY.'"`
- **Scene 2 (3–8s)**: `text`: *"No exclamation mark. No emoji. Just a tiny dot that feels like a breakup."* | `onScreenText`: `"ONE DOT = PANIC"`
- **Scene 3 (8–16s)**: `text`: *"Your nervous system hates ambiguity, so it fills blank space with worst-case stories."* | `onScreenText`: `"AMBIGUITY FEELS LIKE DANGER"`
- **Scene 4 (16–24s)**: `text`: *"Meanwhile, they typed it with one thumb while walking out of a grocery store."* | `onScreenText`: `"MEANWHILE: GROCERY STORE"`
- **Scene 5 (24–29s)**: `text`: *"Next time a period ruins your night, remember — they probably just hit space twice."* | `onScreenText`: `"THEY JUST HIT SPACE TWICE"`
