# Mode Playbook: `stickman` (Code-Drawn Multi-Beat Stickman)

Reference batch: `batches/2026-12-04-stickman-animated-argument.json`

## Mode Rules

- Zero external APIs or GPU weights (~35s render).
- Give every scene an `animation` object with `pose`, `prop`, `action`, `setting`, and 2–3 `beats` so the character acts continuously instead of holding one frozen pose.
- Tag each scene with `delivery` (`"hook"`, `"punch"`, `"serious"`, `"warm"`, `"neutral"`) for EdgeTTS prosody shifts.
- Keep `onScreenText` <= 52 characters.

## Allowed Values (`scene.animation`)

Canonical allowlists live in `src/types/stickman-enums.json` (imported by `src/types/shorts.ts`, `scripts/automate-shorts.mjs`, and `skills/quietly-spiraling-reel/scripts/compile_blueprint.py`). Always check that file rather than guessing values:

- `poses`: `idle`, `think`, `panic`, `point`, `walk`, `run`, `shrug`, `celebrate`, `facepalm`, `explain`
- `props`: `none`, `brain`, `phone`, `clock`, `speech`, `heart`, `question`, `check`, `arrow`, `calendar`, `coffee`, `bed`, `mirror`, `money`, `social`, `loop`
- `actions`: `idle`, `argue`, `scroll`, `check_phone`, `ruminate`, `explain`, `drop`, `panic`, `celebrate`, `facepalm`, `shrug`, `pace`, `loop`
- `settings`: `none`, `bedroom`, `room`, `mind`, `street`
- `motions`: `draw`, `pop`, `slide`, `loop`
- Optional `partner`: `{ "pose": "...", "characterX": 0.72, "facing": "left", "variant": "ghost" | "solid", "label": "THEM" }`
- Optional `beats`: `[{ "at": 0, "pose": "...", "characterX": 0.38 }, { "at": 0.5, "pose": "...", "characterX": 0.44 }]`

## Golden Template

```json
{
  "shorts": [
    {
      "topicKey": "stickman-example-topic",
      "title": "Short Catchy Title",
      "description": "One-sentence description. #stickman #animation #shorts",
      "tags": ["stickman", "animation", "psychology", "shorts"],
      "niche": "psychology",
      "visualMode": "stickman",
      "hookOptions": [
        "Hook 1 (max 14 words).",
        "Hook 2 (max 14 words).",
        "Hook 3 (max 14 words)."
      ],
      "selectedHook": "Hook 1 (max 14 words).",
      "config": {
        "voice": "en-US-GuyNeural",
        "voiceSpeed": 1,
        "music": "chill",
        "musicVolume": "low",
        "captionPosition": "bottom",
        "captionBackgroundColor": "#171717",
        "orientation": "portrait",
        "paddingBack": 550,
        "visualMode": "stickman"
      },
      "scenes": [
        {
          "text": "Hook 1 (max 14 words).",
          "delivery": "hook",
          "onScreenText": "2 A.M. / NO ONE THERE",
          "animation": {
            "pose": "panic",
            "prop": "clock",
            "accent": "#e5523d",
            "characterX": 0.38,
            "motion": "draw",
            "action": "argue",
            "setting": "bedroom",
            "facing": "right",
            "partner": { "pose": "point", "characterX": 0.72, "facing": "left", "variant": "ghost", "label": "THEM" },
            "beats": [
              { "at": 0, "pose": "panic", "prop": "clock", "characterX": 0.38 },
              { "at": 0.5, "pose": "point", "prop": "speech", "characterX": 0.44 }
            ]
          }
        },
        {
          "text": "Scene 2 explanation (10-18 words).",
          "delivery": "serious",
          "onScreenText": "THE MECHANISM",
          "animation": {
            "pose": "explain",
            "prop": "brain",
            "accent": "#e6b94d",
            "characterX": 0.38,
            "motion": "draw",
            "action": "explain",
            "setting": "mind",
            "facing": "right",
            "beats": [
              { "at": 0, "pose": "explain", "characterX": 0.38 },
              { "at": 0.55, "pose": "point", "characterX": 0.44 }
            ]
          }
        },
        {
          "text": "Scene 3 payoff (10-16 words).",
          "delivery": "punch",
          "onScreenText": "DROP THE LOOP",
          "animation": {
            "pose": "explain",
            "prop": "loop",
            "accent": "#3c8b5a",
            "characterX": 0.42,
            "motion": "draw",
            "action": "drop",
            "setting": "room",
            "facing": "right",
            "beats": [
              { "at": 0, "pose": "explain", "characterX": 0.42 },
              { "at": 0.6, "pose": "celebrate", "characterX": 0.46 }
            ]
          }
        }
      ]
    }
  ]
}
```

## Researched Storytelling Upgrades

- **Dynamic camera** (`animation.camera` or per-beat `camera`): `"wide"` | `"push_in"` | `"punch_in"` | `"shake"` | `"close_up"`. Alternate scales across 3+ beats per scene.
- **Full-frame Phone/Chat UI (`phoneChat`)**: Open texting/relationship Reels with the actual message on screen within 0–2s (`contactName`, `subtitle`, `timeLabel`, `theme: "dark"|"light"`, `messages`, `typingDots: { startAt, endAt, vanishFlash }`, `draftText`/`draftAt`/`draftEraseAt`, `punchZoomAt`).
- **Timed SFX cues (`sfxCues`)**: `[{ "sfx": "typing-pop.wav"|"notif-ding.wav"|"thud.wav"|"swish-1.wav"|"pop.wav", "at": 0..1, "volume": 0.25 }]` (1–2 cues per scene max).
