# Mode Playbook: `paint` (The Paint Explainer Style)

Reference batch: `batches/2026-12-04-paint-explainer-2am-brain.json`

## Mode Rules

- Best for `"Every Stage of X"`, `"X Explained in 30 Seconds"`, or comedic breakdowns.
- Keep `onScreenText` to **2–4 uppercase words** (shown as the underlined top title).
- **`imagePrompt` rules (strict)**:
  - **8–16 words ONLY** (`generate-paint-art.py` already prepends the MS Paint style prefix; longer prompts truncate CLIP).
  - Always include `stickman` + 1 clear action + 1 concrete prop.
  - **BANNED WORDS**: never write `"blood"`, `"bloodshot"`, `"horror"`, `"screaming"`, `"gore"`, `"fire"`, `"explosion"`, or `"gun"` (causes weird SDXL-Turbo artifacts).
  - Never ask for text inside the drawing.
- Always inspect the contact sheet after rendering. If 1 scene looks weird, edit ONLY that scene's `imagePrompt` and re-run with `--force` (unchanged scenes load instantly from `data/paint-art/`).
- Optional overrides per scene: `"imagePath": "C:/path/to/art.png"` (skip GPU gen), `"sfx": "pop.wav"` (`swish-1.wav`, `swish-2.wav`, `swish-3.wav`, `pop.wav`).

## Golden Template

```json
{
  "shorts": [
    {
      "topicKey": "paint-example-topic",
      "title": "Every Stage of X Explained",
      "description": "One-sentence hook description. #paintexplainer #comedy #shorts",
      "tags": ["paint explainer", "stickman", "comedy", "shorts"],
      "niche": "comedy-explainer",
      "visualMode": "paint",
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
        "visualMode": "paint"
      },
      "scenes": [
        {
          "text": "Hook 1 (max 14 words).",
          "onScreenText": "STAGE 1: HOOK",
          "imagePrompt": "wide awake stickman sitting up in bed holding a wooden judge gavel"
        },
        {
          "text": "Scene 2 beat (10-18 words).",
          "onScreenText": "STAGE 2: PANIC",
          "imagePrompt": "shocked stickman with hands on head staring at a giant red alarm clock"
        },
        {
          "text": "Scene 3 beat (10-18 words).",
          "onScreenText": "STAGE 3: VICTORY",
          "imagePrompt": "proud smiling stickman holding up a shiny gold trophy cup"
        },
        {
          "text": "Scene 4 punchline (10-16 words).",
          "onScreenText": "REALITY CHECK",
          "imagePrompt": "sleepy stickman lying face down on a pillow with a pink cartoon brain floating above"
        }
      ]
    }
  ]
}
```
