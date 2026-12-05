# Mode Playbook: `lowpoly3d` (Original 3D Low-Poly Living Room Skit)

Reference batch: `batches/2026-12-04-lowpoly3d-movie-scroll.json`

## Mode Rules

- Original living-room couch set (sage wall, framed poster, charcoal sofa, mustard pillows, wooden coffee table with popcorn bowl & remote) with two distinct characters:
  - **left**: spiky dark hair, round glasses, mint-green hoodie
  - **right**: crimson beanie, cobalt sweater
- Captions automatically render in the lower third as bold italic uppercase with an amber-gold (`#f59e0b`) active-word pill.
- Write in **deadpan 2nd person** (`"Your food is hot..."`, `"You scroll past..."`). Escalate an everyday relatable situation into a dry punchline.
- Keep each scene to **1 short sentence (5-14 words, ~1.8-3s)** so camera cuts land snappily on every beat.
- **Never repeat the same `camera` two scenes in a row.** Alternate: `wide` -> `close_right` -> `close_left` -> `close_right` -> `wide` -> `close_left` -> `close_right`.
- Set `talking: true` only on the character speaking/reacting in that beat (mouth syncs automatically to Whisper word timestamps).
- Use `en-US-AndrewNeural` at `voiceSpeed: 1` with `music: "chill"` and `musicVolume: "low"` so pauses stay warm instead of dead silence.

## Allowed Values (`scene.lowpoly`)

- `camera`: `"wide"` | `"mid_wide"` | `"close_right"` (beanie character) | `"close_left"` (glasses character)
- `left` / `right`:
  - `expr`: `"angry"` | `"annoyed"` | `"worried"` | `"confused"` | `"smug"` | `"shocked"` | `"sleeping"` | `"neutral"`
  - `pose`: `"crossed"` | `"gesture"` | `"rest"` | `"shrug"` | `"hands_up"` | `"sleeping"`
  - `lookAt`: `"left"` | `"right"` | `"camera"` | `"down"` | `"up"`
  - `talking`: `true` | `false`

## Golden Template

```json
{
  "shorts": [
    {
      "topicKey": "lowpoly3d-example-skit",
      "title": "Catchy Relatable Title",
      "description": "One-sentence description. #3danimation #comedy #shorts",
      "tags": ["3d animation", "low poly", "comedy", "relatable", "shorts"],
      "niche": "comedy-skit",
      "visualMode": "lowpoly3d",
      "hookOptions": [
        "Hook 1 (max 14 words).",
        "Hook 2 (max 14 words).",
        "Hook 3 (max 14 words)."
      ],
      "selectedHook": "Hook 1 (max 14 words).",
      "config": {
        "voice": "en-US-AndrewNeural",
        "voiceSpeed": 1,
        "music": "chill",
        "musicVolume": "low",
        "captionPosition": "bottom",
        "orientation": "portrait",
        "paddingBack": 450,
        "visualMode": "lowpoly3d"
      },
      "scenes": [
        {
          "text": "Hook 1 (max 14 words).",
          "onScreenText": "SETUP",
          "lowpoly": {
            "camera": "wide",
            "left": { "expr": "neutral", "pose": "rest", "lookAt": "camera", "talking": false },
            "right": { "expr": "smug", "pose": "gesture", "lookAt": "camera", "talking": true }
          }
        },
        {
          "text": "Scene 2 beat (5-14 words).",
          "onScreenText": "BEAT 2",
          "lowpoly": {
            "camera": "close_right",
            "left": { "expr": "neutral", "pose": "rest", "lookAt": "camera", "talking": false },
            "right": { "expr": "worried", "pose": "gesture", "lookAt": "left", "talking": true }
          }
        },
        {
          "text": "Scene 3 reaction (5-14 words).",
          "onScreenText": "BEAT 3",
          "lowpoly": {
            "camera": "close_left",
            "left": { "expr": "annoyed", "pose": "crossed", "lookAt": "right", "talking": true },
            "right": { "expr": "neutral", "pose": "rest", "lookAt": "camera", "talking": false }
          }
        },
        {
          "text": "Scene 4 escalation (8-14 words).",
          "onScreenText": "ESCALATION",
          "lowpoly": {
            "camera": "wide",
            "left": { "expr": "shocked", "pose": "hands_up", "lookAt": "right", "talking": false },
            "right": { "expr": "worried", "pose": "rest", "lookAt": "down", "talking": false }
          }
        },
        {
          "text": "Scene 5 punchline ending (6-14 words).",
          "onScreenText": "PUNCHLINE",
          "lowpoly": {
            "camera": "close_right",
            "left": { "expr": "smug", "pose": "crossed", "lookAt": "right", "talking": false },
            "right": { "expr": "shocked", "pose": "shrug", "lookAt": "camera", "talking": true }
          }
        }
      ]
    }
  ]
}
```
