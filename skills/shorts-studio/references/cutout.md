# Mode Playbook: `cutout` (2D Cutout Frame-Swapping Animation)

## Mode Rules

- Consistent 2D cartoon host with 3-frame lip-sync, blinking, squash-and-stretch entrances, boiling lines, props, and cut SFX (~20s render, zero GPU downloads).
- Keep `onScreenText` to **2–4 uppercase words**.
- **Never repeat the exact same `expr` + `pose` in two consecutive scenes.**
- Shift `accentColor` on emotional turns (`#facc15` yellow -> `#ef4444` red on panic/anger -> `#22c55e` green on payoff).

## Allowed Values (`scene.cutout`)

- `expr`: `"talking"` | `"panic"` | `"shocked"` | `"angry"` | `"smug"`
- `pose`: `"explain"` | `"point"` | `"panic"` | `"crossed"`
- `prop`: `"none"` | `"clock"` | `"trophy"`
- `bgColor`: hex (default `"#ffffff"`)
- `accentColor`: hex (default `"#facc15"`)

## Golden Template

```json
{
  "shorts": [
    {
      "topicKey": "cutout-example-topic",
      "title": "Short Catchy Title",
      "description": "One-sentence description. #animation #explainer #shorts",
      "tags": ["2d animation", "cutout", "explainer", "shorts"],
      "niche": "comedy-explainer",
      "visualMode": "cutout",
      "hookOptions": [
        "Hook 1 (max 14 words).",
        "Hook 2 (max 14 words).",
        "Hook 3 (max 14 words)."
      ],
      "selectedHook": "Hook 1 (max 14 words).",
      "config": {
        "voice": "en-US-AndrewMultilingualNeural",
        "voiceSpeed": 1.05,
        "music": "funny/quirky",
        "musicVolume": "low",
        "captionPosition": "bottom",
        "orientation": "portrait",
        "paddingBack": 450,
        "visualMode": "cutout"
      },
      "scenes": [
        {
          "text": "Hook 1 (max 14 words).",
          "onScreenText": "THE HOOK",
          "cutout": { "expr": "shocked", "pose": "point", "prop": "clock", "accentColor": "#ef4444" }
        },
        {
          "text": "Scene 2 explanation (10-18 words).",
          "onScreenText": "HERE'S WHY",
          "cutout": { "expr": "talking", "pose": "explain", "prop": "none", "accentColor": "#facc15" }
        },
        {
          "text": "Scene 3 escalation (10-18 words).",
          "onScreenText": "THE TRAP",
          "cutout": { "expr": "panic", "pose": "panic", "prop": "clock", "accentColor": "#ef4444" }
        },
        {
          "text": "Scene 4 payoff punchline (10-16 words).",
          "onScreenText": "PROBLEM SOLVED",
          "cutout": { "expr": "smug", "pose": "crossed", "prop": "trophy", "accentColor": "#22c55e" }
        }
      ]
    }
  ]
}
```
