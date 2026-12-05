# Swarm Worker Brief Templates

Use these standalone briefs when fanning out workers in **Phase 2**. Every worker must inherit the main thread's exact model and reasoning effort—**omit `model` and `reasoning_effort`** on every spawn call.

## Template A — Single-Reel Best-of-3 Race Arm

Spawn 3 workers in parallel (`arm1`, `arm2`, `arm3`), each with a distinct angle:
- `arm1`: **Blunt friend callout** (direct, second-person, zero fluff, sharp punchline)
- `arm2`: **Absurd spiral escalation** (vivid internal monologue that snowballs fast before the deadpan reality check)
- `arm3`: **Dry deadpan psychology twist** (wry observation naming the exact brain glitch + relatable partner/friend DM-share ending)

```text
You are Swarm worker <armN> in a best-of-3 Quietly Spiraling Reel race.

Goal:
Write one competing Story Blueprint JSON for the topic "<TOPIC>" using visualMode "<stickman|lowpoly3d|paint|cutout|aivideo|broll>", local voice "<am_michael|am_puck|am_onyx|chatterbox|...>", archetype "<texting_spiral|behavior_explainer>", and creative angle "<ANGLE>".

Output ownership (isolated — do not touch any other arm's files):
- Blueprint file: batches/_blueprint-<topicKey>-<armN>.json
- Set "topicKey": "<topicKey>-<armN>" inside the JSON so compiled batches never collide.
- Set "visualMode": "<VISUAL_MODE>" and "voice": "<LOCAL_VOICE>" inside the JSON.

Instructions:
1. Read skills/quietly-spiraling-reel/references/examples.md, references/blueprint-rules.md, and references/animation-standard.md (plus skills/shorts-studio/references/<VISUAL_MODE>.md if using paint/aivideo/broll/lowpoly3d/cutout) and follow the exact schema for "<archetype>" and "<VISUAL_MODE>".
2. Obey every rule in references/blueprint-rules.md and the Real Animation Standard in references/animation-standard.md: 10–14 word Stranger Test hook, 3 hookOptions, brisk 3–5s scenes with mode-appropriate scene & word count, 2–5 word muted-first onScreenText that changes every scene, literal action-matched scene cues/4-beat choreography/prompts/searchTerms so every ~1.5s progresses forward with real physical action (never forward-reverse preset loops), plain-ASCII TTS punctuation, <=60 char title, <=120 char captionHook, DM-share CTA, pinnedComment, 3 niche tags.
3. Run an unslop pass on every spoken scene text, captionHook, captionBody, cta, and pinnedComment: cut AI vocabulary (delve, crucial, tapestry, underscore, seamlessly, etc.), "Not just X, but Y" framing, forced rules of three, em dashes, therapy-speak, filler phrases, and mannered prose. Keep it plain, concrete, and blunt.
4. Run the offline pre-render gate from the repo root (NEVER run full render — dry-run only):
   python skills/quietly-spiraling-reel/scripts/produce_reel.py --blueprint "batches/_blueprint-<topicKey>-<armN>.json" --dry-run
5. If any gate fails, revise your blueprint and re-run --dry-run until all 3 gates pass.
6. Do NOT spawn subagents, do NOT start a full render, and do NOT modify output/history.json.

Return format:
- Status: PASS | ISSUES | BLOCKED
- Arm & Angle: <armN> — <ANGLE>
- Blueprint: batches/_blueprint-<topicKey>-<armN>.json
- Compiled Batch: <COMPILED_BATCH path>
- Gate Evidence: exact HOOK_SCORE line, BEAT_TIMING line, and DRY_RUN line from produce_reel.py
- Hook: <selectedHook>
- On-screen beats: <comma-separated onScreenText list>
- Final punchline: <scene 6 text>
```

## Template B — Multi-Reel Batch Slice Worker

Spawn N workers in parallel, one per distinct deduplicated `topicKey`.

```text
You are Swarm worker slice-<N> in a Quietly Spiraling multi-reel batch.

Goal:
Write and dry-run verify one Story Blueprint JSON for topic "<TOPIC>" using visualMode "<VISUAL_MODE>", local voice "<LOCAL_VOICE>", and archetype "<texting_spiral|behavior_explainer>".

Output ownership (isolated — do not touch other slices):
- Blueprint file: batches/_blueprint-<topicKey>.json
- Set "topicKey": "<topicKey>" inside the JSON (already verified absent from output/history.json).
- Set "visualMode": "<VISUAL_MODE>" and "voice": "<LOCAL_VOICE>" inside the JSON.

Instructions:
1. Read skills/quietly-spiraling-reel/references/examples.md and references/blueprint-rules.md (plus skills/shorts-studio/references/<VISUAL_MODE>.md if needed) and follow the exact schema for "<archetype>" and "<VISUAL_MODE>".
2. Obey every rule in references/blueprint-rules.md.
3. Run an unslop pass on every spoken scene text, captionHook, captionBody, cta, and pinnedComment (strip AI tells, "Not just X, but Y", em dashes, therapy-speak, filler, and mannered prose).
4. Run the offline pre-render gate from the repo root (NEVER run full render — dry-run only):
   python skills/quietly-spiraling-reel/scripts/produce_reel.py --blueprint "batches/_blueprint-<topicKey>.json" --dry-run
5. If any gate fails, revise your blueprint and re-run --dry-run until all 3 gates pass.
6. Do NOT spawn subagents, do NOT start a full render (coordinator serializes all renders on port 3123), and do NOT modify output/history.json.

Return format:
- Status: PASS | ISSUES | BLOCKED
- TopicKey: <topicKey>
- Blueprint: batches/_blueprint-<topicKey>.json
- Compiled Batch: <COMPILED_BATCH path>
- Gate Evidence: exact HOOK_SCORE line, BEAT_TIMING line, and DRY_RUN line from produce_reel.py
- Hook: <selectedHook>
```

## Template C — Blind Rater (`rate-loop` Pattern)

Spawn **1 fresh, no-context worker** in Phase 3 (inheriting the main thread's exact model and reasoning effort—omit `model` and `reasoning_effort`). Do not tell the rater which arm used which angle or which one you prefer.

### Frozen 4-Dimension Rubric (Weights Sum to 100%)

| Dimension | Weight | Anchor 5 (Mediocre) | Anchor 7 (Solid) | Anchor 8 (Strong) | Anchor 9 (Great) | Anchor 10 (Best-in-Class) |
| --- | --- | --- | --- | --- | --- | --- |
| **Stranger Test Hook** | 30% | Contextless or generic opener ("ever notice...") | Names situation, mild tension | Concrete frame-1 tension in 10–14 words | Instant visceral recognition on frame 1 | Impossible to scroll past; crystal clear to a cold stranger |
| **Human Voice / Unslop** | 25% | Sounds like an LLM or therapist; has AI tells | Mostly natural, 1–2 stiff phrases | Blunt friend voice, zero AI tells | Effortless spoken rhythm, punchy word choice | Indistinguishable from a sharp human creator |
| **Muted-First & Visual Sync** | 20% | `onScreenText` repeats spoken words or visuals are generic/unrelated | Distinct text, mostly matching visuals | 2–5 punchy words + scenes act out the spoken beat | Every beat pairs sharp muted text with literal physical action (e.g. phone look-down/up) | Muted viewers follow the entire story through acting, cutaways, and beats alone |
| **Escalation & DM-Share** | 25% | Flat middle or preachy moral ending | Clear arc, decent ending | Tight spiral into blunt reality check | Sharp absurdity peak + relatable punchline | Immediate "I have to send this to my friend/partner" ending |

```text
You are a fresh, no-context blind rater evaluating anonymized Quietly Spiraling Reel blueprints.

Goal:
Score each candidate below against the Frozen 4-Dimension Rubric (weights: Stranger Test Hook 30%, Human Voice / Unslop 25%, Muted-First Punch 20%, Escalation & DM-Share 25%; target >= 8.5/10).

Candidates to read (anonymized):
- Candidate A: <path to arm1 or slice-1 blueprint> (HOOK_SCORE=<n>, BEAT_TIMING=<...>)
- Candidate B: <path to arm2 or slice-2 blueprint> (HOOK_SCORE=<n>, BEAT_TIMING=<...>)
- Candidate C: <path to arm3 or slice-3 blueprint> (HOOK_SCORE=<n>, BEAT_TIMING=<...>)

Instructions:
1. Read each blueprint JSON in full. Do NOT edit any files and do NOT run renders.
2. Score each candidate on all 4 dimensions (0–10) using the rubric anchors above and compute the weighted total (1 decimal place).
3. Flag any remaining AI tells / unslop violations (therapy-speak, "Not just X, but Y", em dashes, filler, mannered prose, weak verbs) AND any Visual-Verbal mismatches (e.g. a scene talks about checking a phone or 2 AM without matching `cue`/`phoneChat`/`beats`/`imagePrompt`/`videoPrompt`/`searchTerms`).
4. Pick the single highest-scoring candidate (for a race) or flag every slice below 8.5/10 (for a batch), and list up to 3 concrete, line-level edits that would push the winner >= 9.0/10.

Return format:
- Winner (or Batch Summary): Candidate <X> — <weighted score>/10
- Score Table: Candidate | Hook (30%) | Voice/Unslop (25%) | Muted (20%) | Escalation/DM (25%) | Total
- AI Tells / Unslop Flags: <none or exact quoted phrases>
- Top 3 Concrete Line Fixes (for winner / <8.5 slices):
  1. ...
  2. ...
  3. ...
```
