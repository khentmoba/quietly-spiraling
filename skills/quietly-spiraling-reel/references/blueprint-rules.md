# Story Blueprint Writing Rules

The contract every Swarm worker follows before running the dry-run gate.
Mechanical rules are enforced by `scripts/compile_blueprint.py`; a rule you skip
shows up as a `--dry-run` failure, not a warning.

**Blueprint writing rules (why they matter — the compiler enforces these):**
- **Voice & edge**: Write like a blunt, relatable friend calling out a real moment—not a therapist or textbook. Natural mild profanity (`shit`, `hell`, `damn`, `bullshit`, `pissed`) is welcome when it makes a beat hit harder. Never open with *"Have you ever..."*, *"Did you know..."*, *"In this video..."*, or *"Stop doing this..."*.
- **Algorithm-ready `title` (`<= 60` chars)**: Front-load the primary search keyword (e.g., `Typing Dots`, `Texting Anxiety`, `2 AM Overthinking`), use digits (`14s`, `3`, `2 AM`) instead of spelled-out numbers, and state the clear tension—never vague clickbait like *"Wait for it..."*.
- **Searchable metadata (`captionHook`, `captionBody`, `cta`, `pinnedComment`, `tags`)**:
  - `captionHook`: `<= 120` chars (survives Instagram's `... more` cutoff) and naturally includes your primary keyword.
  - `captionBody`: 1–2 plain sentences explaining the psychology using searchable phrases (IG, YouTube, and TikTok all index captions + spoken audio for search).
  - `cta`: One single **DM-share** ask (Instagram's #1 non-follower reach signal is Sends, e.g. *"Send this to the friend who..."*).
  - `pinnedComment`: One blunt question to drop & pin right after posting to trigger comment velocity on YouTube Shorts and TikTok.
  - `tags`: Exactly 3 single-word niche tags (no `#`, never `shorts`, `fyp`, `viral`, or `reels`). The compiler automatically adds `#Shorts` for YouTube only, keeps IG at 3 tags (under IG's 5-tag cap), and adds `#quietlyspiraling` for TikTok.
- **Stranger Test hook (Scene 1)**: Must be **10–14 words** and name the exact concrete situation on frame 1 so a cold viewer instantly gets it. Provide 3 distinct `hookOptions` and put the strongest in `selectedHook` (and make `scenes[0].text` identical to `selectedHook`).
- **Default pacing & scene count**:
  - `stickman`: **exactly 6 scenes, 85–110 total words** (~30–40s).
  - `lowpoly3d` / `cutout` / `paint` / `broll`: **4–6 scenes, 70–110 total words** (~24–40s).
  - `aivideo`: **4–5 scenes max, 68–95 total words** (keeps LTX-Video render time under ~3 min).
  - For a 60-second reel in any mode, set top-level `"durationTargetSec": 60`; this unlocks 6–8 scenes and 138–171 words.
  1. **Hook / Symptom** (instant tension on frame 1)
  2. **Immediate spiral** (what you do in the next 10 seconds)
  3. **Psychology mechanism** (one plain-English sentence—why your brain does it)
  4. **Escalation** (rereading / typing-and-erasing draft / over-analyzing)
  5. **Peak absurdity** (inventing fake fights / ghost audience in your head)
  6. **Reality check + punchline** (what they were actually doing + blunt takeaway)
- **Mode-specific blueprint fields**: Set `"visualMode"` and `"voice"` (default `"am_michael"` with `"voiceSpeed": 1.1`, or `"chatterbox"` if requested) at top level. For `paint`, add `imagePrompt` (8–16 words, `stickman` + 1 action + 1 prop, zero banned words: `blood`, `bloodshot`, `horror`, `screaming`, `gore`, `fire`, `explosion`, `gun`); for `aivideo`, add `videoPrompt` (12–25 words of camera motion + subject action, no text); for `broll`, add `searchTerms` (2–3 concrete filmable phrases). Consult `skills/shorts-studio/references/<mode>.md` if customizing per-scene `lowpoly` or `cutout` overrides.
- **Muted-first `onScreenText`**: **2-5 words MAX** (`<= 6` hard limit), punchy, and different in every scene (duplicates fail the compiled-batch gate). Say something the spoken line does not (`TYPING... THEN GONE`, `SILENCE = DANGER`).
- **Clean punctuation for local TTS**: plain periods and commas only. Quotation marks, slashes, em-dashes, and curly quotes in spoken `text` fail the compiled-batch gate because Kokoro/Chatterbox vocalize symbols.
- **Stickman allowlists**: `pose`, `prop`, `action`, `setting`, `facing`, `camera`, `motion`, and `variant` must come from `src/types/stickman-enums.json`. The compiler rejects any other value by name.
