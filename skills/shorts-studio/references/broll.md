# Mode Playbook: `broll` (Stock or Local `.mp4` B-Roll)

Reference batch: `batches/example-psychology.json`

## Mode Rules

- Requires either `PIXABAY_API_KEY` or `PEXELS_API_KEY` in `.env`, OR local `.mp4` files inside `broll/`.
- Every scene MUST have **2–3 concrete, filmable `searchTerms`** (e.g., `["person thinking night", "city street rain", "writing notebook desk"]`).
- Never use abstract concepts as `searchTerms` (`"cognitive dissonance"`, `"mindset"`, `"dopamine"` return zero stock matches).

## Golden Template

```json
{
  "shorts": [
    {
      "topicKey": "broll-example-topic",
      "title": "Short Catchy Title",
      "description": "One-sentence description. #facts #psychology #shorts",
      "tags": ["facts", "psychology", "shorts"],
      "niche": "psychology",
      "visualMode": "broll",
      "hookOptions": [
        "Hook 1 (max 14 words).",
        "Hook 2 (max 14 words).",
        "Hook 3 (max 14 words)."
      ],
      "selectedHook": "Hook 1 (max 14 words).",
      "config": {
        "voice": "am_onyx",
        "voiceSpeed": 1,
        "music": "contemplative",
        "musicVolume": "low",
        "captionPosition": "center",
        "captionBackgroundColor": "#0f172a",
        "orientation": "portrait",
        "paddingBack": 1000,
        "visualMode": "broll"
      },
      "scenes": [
        {
          "text": "Hook 1 (max 14 words).",
          "onScreenText": "THE HOOK",
          "searchTerms": ["person staring window night", "city lights rain"]
        },
        {
          "text": "Scene 2 explanation (10-18 words).",
          "onScreenText": "WHY IT HAPPENS",
          "searchTerms": ["crowded city street", "walking alone night"]
        },
        {
          "text": "Scene 3 payoff (10-16 words).",
          "onScreenText": "THE SHIFT",
          "searchTerms": ["sunrise ocean horizon", "calm morning coffee"]
        }
      ]
    }
  ]
}
```
