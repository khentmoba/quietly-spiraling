# Mode Playbook: `aivideo` (Local AI Video Animation via LTX-Video)

## Mode Rules

- Generates real moving `.mp4` clips per scene locally on the RTX 4070 via `scripts/generate-ai-video.py` (`Lightricks/LTX-Video` in `.venv-paint`, cached in `data/ai-video/`).
- **First run note**: Downloads `Lightricks/LTX-Video` weights (~10–12 GB) once into the HuggingFace cache; pass `--timeout-ms 1800000` on the first run. Subsequent runs reuse the cached model (~20–35s per clip).
- **`videoPrompt` rules**:
  - Write 12–25 words describing **physical camera motion + subject action** (e.g., `"medium close-up of a low-poly cartoon guy sitting up in bed looking shocked at an alarm clock, slow zoom in"`).
  - Never ask for readable text inside the video.
  - Stick to 4–5 scenes max to keep render time under 3 minutes.
- Optional per-scene override: `"videoPath": "C:/path/to/clip.mp4"` skips LTX-Video for that scene.

## Golden Template

```json
{
  "shorts": [
    {
      "topicKey": "aivideo-example-topic",
      "title": "Short Catchy Title",
      "description": "One-sentence description. #aianimation #shorts",
      "tags": ["ai animation", "3d animation", "comedy", "shorts"],
      "niche": "comedy-skit",
      "visualMode": "aivideo",
      "hookOptions": [
        "Hook 1 (max 14 words).",
        "Hook 2 (max 14 words).",
        "Hook 3 (max 14 words)."
      ],
      "selectedHook": "Hook 1 (max 14 words).",
      "config": {
        "voice": "en-US-AndrewMultilingualNeural",
        "voiceSpeed": 1.04,
        "music": "chill",
        "musicVolume": "low",
        "captionPosition": "bottom",
        "orientation": "portrait",
        "paddingBack": 450,
        "visualMode": "aivideo"
      },
      "scenes": [
        {
          "text": "Hook 1 (max 14 words).",
          "onScreenText": "2 A.M.",
          "videoPrompt": "low-poly 3D cartoon man sitting up wide awake in a cozy bedroom, glancing nervously at a glowing bedside clock, subtle camera push-in"
        },
        {
          "text": "Scene 2 escalation (10-18 words).",
          "onScreenText": "THE PLAN",
          "videoPrompt": "low-poly 3D cartoon man gesturing excitedly with both hands while talking in a brightly lit room, expressive head nods"
        },
        {
          "text": "Scene 3 twist (10-18 words).",
          "onScreenText": "THE REALITY",
          "videoPrompt": "low-poly 3D cartoon man freezing in embarrassment and slowly slumping his shoulders in a hallway, soft cinematic lighting"
        },
        {
          "text": "Scene 4 punchline (10-16 words).",
          "onScreenText": "EVERY TIME",
          "videoPrompt": "low-poly 3D cartoon man faceplanting gently onto a fluffy white pillow in bed, warm lamp light, slow pull-back"
        }
      ]
    }
  ]
}
```
