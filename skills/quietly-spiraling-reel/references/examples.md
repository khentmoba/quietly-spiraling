# Golden Story Blueprint Examples

Copy one of these structures and set `"visualMode"` (`stickman`, `lowpoly3d`, `paint`, `cutout`, `aivideo`, or `broll`) plus `"voice"` (local Kokoro e.g. `"am_michael"` at `"voiceSpeed": 1.1`, or local Chatterbox `"chatterbox"`). `compile_blueprint.py` builds the mode-specific scene direction, optional dark-mode `PhoneChatInsert`, SFX cues, and local TTS config automatically.

## Example 1 — `texting_spiral` (Texting / Mixed Signals / Left on Read)

Use `texting_spiral` whenever the topic involves texts, read receipts, typing dots, late replies, or dry responses. Scene 1 and Scene 4 automatically render as full-frame dark-mode phone screens.

```json
{
  "topicKey": "stickman-typing-dots-vanished",
  "visualMode": "stickman",
  "voice": "am_michael",
  "voiceSpeed": 1.1,
  "archetype": "texting_spiral",
  "title": "Texting Anxiety: Why Vanishing Typing Dots Make You Spiral",
  "tags": ["overthinking", "textinganxiety", "relationshippsychology"],
  "captionHook": "They typed for 14 seconds and vanished — and your nervous system called an emergency meeting.",
  "captionBody": "Ambiguity triggers overthinking because your brain treats unfinished texting loops like threat.",
  "cta": "Send this to the friend who watches typing bubbles like a hawk.",
  "coverText": "TYPING... THEN GONE",
  "pinnedComment": "Be honest: how many times do you reread your own texts when the typing dots disappear?",
  "hookOptions": [
    "Someone types a text for 14 seconds, stops, and you immediately lose your shit.",
    "Watching someone type a text for 14 seconds and suddenly stop breaks your brain.",
    "Why does someone typing a text and stopping feel worse than being ignored?"
  ],
  "selectedHook": "Someone types a text for 14 seconds, stops, and you immediately lose your shit.",
  "phone": {
    "contactName": "Alex",
    "timeLabel": "11:42 PM",
    "timeLabelNext": "11:43 PM",
    "sentText1": "Hey, are we still good for tonight?",
    "sentText2": "No rush at all, just checking in",
    "draftText": "Wait did I piss you off?",
    "typingVanishes": true,
    "ghostLabel": "IN YOUR HEAD",
    "realityLabel": "THEM"
  },
  "scenes": [
    {
      "text": "Someone types a text for 14 seconds, stops, and you immediately lose your shit.",
      "onScreenText": "TYPING... THEN GONE"
    },
    {
      "text": "You stare at that blank chat screen wondering what the hell they just deleted before sending it.",
      "onScreenText": "WHAT DID THEY DELETE?"
    },
    {
      "text": "Your brain hates an unfinished loop, so it treats sudden silence like a damn threat.",
      "onScreenText": "SILENCE = DANGER"
    },
    {
      "text": "In ten seconds, you reread your last five texts hunting for some hidden bullshit you did not mean.",
      "onScreenText": "REREADING EVERYTHING"
    },
    {
      "text": "By minute two, you have invented three fake fights and drafted an apology you do not even owe.",
      "onScreenText": "3 FAKE ARGUMENTS"
    },
    {
      "text": "Meanwhile, they just got distracted ordering coffee. Put the damn phone down before the next text starts it again.",
      "onScreenText": "LOCK YOUR PHONE"
    }
  ]
}
```

## Example 2 — `behavior_explainer` (General Overthinking / Relationships / Human Behavior)

Use `behavior_explainer` when the topic is NOT centered on a phone screen (e.g., 2 AM fake arguments, people pulling away when you get close, replaying awkward moments).

```json
{
  "topicKey": "stickman-replaying-one-awkward-sentence",
  "visualMode": "lowpoly3d",
  "voice": "am_michael",
  "voiceSpeed": 1.1,
  "archetype": "behavior_explainer",
  "title": "2 AM Overthinking: Why You Replay 3-Year-Old Awkward Texts",
  "tags": ["overthinking", "socialanxiety", "humanbehavior"],
  "captionHook": "Nobody remembers what you said in 2023, except your brain at 2 AM.",
  "captionBody": "Your brain replays embarrassing moments to rehearse threat prevention, not because anyone actually noticed.",
  "cta": "Drop the dumbest thing your brain still replays at night.",
  "coverText": "2 AM MEMORY REPLAY",
  "pinnedComment": "What is the dumbest thing from 3 years ago your brain still brings up at 2 AM?",
  "hookOptions": [
    "It is 2 AM and your brain just pulled up one dumb sentence from three years ago.",
    "Why does your brain replay one awkward joke nobody else even remembers?",
    "One tiny awkward moment from 2023 still ruins your whole night for no reason."
  ],
  "selectedHook": "It is 2 AM and your brain just pulled up one dumb sentence from three years ago.",
  "phone": {
    "ghostLabel": "YOUR BRAIN",
    "realityLabel": "EVERYONE ELSE"
  },
  "scenes": [
    {
      "text": "It is 2 AM and your brain just pulled up one dumb sentence from three years ago.",
      "onScreenText": "2 AM MEMORY REPLAY"
    },
    {
      "text": "You cringe so hard you physically flinch in bed like it just happened five minutes ago.",
      "onScreenText": "STILL CRINGING NOW"
    },
    {
      "text": "Your nervous system treats social embarrassment like survival danger, so it keeps running the tape.",
      "onScreenText": "EMBARRASSMENT = THREAT"
    },
    {
      "text": "Meanwhile, you are arguing with a ghost audience that stopped thinking about you before they got home.",
      "onScreenText": "NOBODY IS WATCHING"
    },
    {
      "text": "Everyone else is way too busy worrying about their own damn awkward moments to remember yours.",
      "onScreenText": "THEY FORGOT ALREADY"
    },
    {
      "text": "If you cringe at your old self, it just means you grew. Tell your brain to shut up and go to sleep.",
      "onScreenText": "LET IT GO"
    }
  ]
}
```

## Mode-Specific Scene Fields (When Using `paint`, `aivideo`, or `broll`)

For `stickman`, `lowpoly3d`, and `cutout`, `compile_blueprint.py` automatically infers narrative-matched multi-beat acting from each scene's `text` (or you can set an explicit `"cue": "check_phone" | "night_clock" | "brain_loop" | "argue" | "payoff"`, a custom `phoneChat` cutaway, or custom `animation` / `lowpoly` / `cutout` with `beats`). For the other 3 modes, include one action-matched field on every non-phone scene:

- **`stickman` / `lowpoly3d` / `cutout`** (optional explicit choreography example for a phone-check beat):
  ```json
  { "text": "You check your phone four times hunting for hidden tone.", "onScreenText": "CHECKING AGAIN", "cue": "check_phone" }
  ```

- **`paint`** (8–16 words, `stickman` + 1 action + 1 prop; no banned words):
  ```json
  { "text": "...", "onScreenText": "2 AM SPIRAL", "imagePrompt": "wide awake stickman sitting up in bed staring at a glowing phone" }
  ```
- **`aivideo`** (12–25 words, camera motion + subject action, 4–5 scenes max):
  ```json
  { "text": "...", "onScreenText": "SILENCE = DANGER", "videoPrompt": "medium close-up of a cartoon person staring anxiously at a glowing phone in a dim bedroom, slow push-in" }
  ```
- **`broll`** (2–3 concrete, filmable stock queries):
  ```json
  { "text": "...", "onScreenText": "REREADING EVERYTHING", "searchTerms": ["person looking at phone night", "bedroom dark lamp"] }
  ```
