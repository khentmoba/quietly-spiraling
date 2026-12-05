# Local TTS Voice Catalog

Both engines run locally. Cloud Edge TTS is opt-in only (the user must ask for it).
The compiler accepts every voice listed here plus the `en-US-*Neural` cloud voices,
and warns when a blueprint picks a cloud voice.

## Kokoro (`kokoro-js`, CPU, fast — default)

- Male: `am_michael` (default; warm natural cadence, best at `voiceSpeed` 1.1-1.15), `am_puck` (energetic), `am_onyx` (deeper/calm), `am_adam`, `am_echo`, `am_eric`, `am_fenrir`, `am_liam`, `bm_george`, `bm_lewis`.
- Female: `af_heart`, `af_bella`, `af_sarah`, `af_nova`, `bf_emma`.

## Chatterbox (GPU, zero-shot voice cloning)

- `chatterbox`, `chatterbox_calm`, `chatterbox_expressive`.
- Clones `static/voices/male-deep-ref.wav` by default, or any 5-15s clip via `"voicePromptPath"`.

## Own voiceover

Set `"audioPath": "C:/abs/path/to/voice.wav"` in the blueprint. Whisper auto-syncs cuts and captions.

## Rule

To swap or audition voices, use local Kokoro voices (`am_michael`, `am_puck`, `am_onyx`)
or local Chatterbox clips. Never switch to cloud `en-US-*Neural` voices unasked.
