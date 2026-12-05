#!/usr/bin/env python3
"""
Generate natural, expressive local voiceovers using Resemble AI's Chatterbox TTS
on CUDA (RTX 4070) or CPU fallback.

Accepts a JSON job file:
  {
    "text": "Full script or scene text...",
    "outputPath": "C:/.../data/chatterbox-tts/<hash>.wav",
    "voice": "chatterbox" | "chatterbox_calm" | "chatterbox_expressive",
    "audioPromptPath": "optional/path/to/reference.wav",
    "speed": 1.0
  }
"""

import json
import os
import re
import sys
import wave
from pathlib import Path

import numpy as np
import torch
from chatterbox.tts import ChatterboxTTS

PRESETS = {
    "chatterbox": {"exaggeration": 0.32, "cfg_weight": 0.30, "temperature": 0.62},
    "chatterbox_calm": {"exaggeration": 0.28, "cfg_weight": 0.25, "temperature": 0.58},
    "chatterbox_expressive": {"exaggeration": 0.42, "cfg_weight": 0.30, "temperature": 0.68},
}

HOOK_PAUSE_SECONDS = 0.65
SENTENCE_PAUSE_SECONDS = 0.46
PUNCHLINE_PAUSE_SECONDS = 0.58

SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")


def sanitize_text(text: str) -> str:
    # Avoid characters Chatterbox occasionally vocalizes (quotes, slashes, em-dashes)
    cleaned = text.replace("\u2014", ", ").replace("\u2013", ", ").replace("--", ", ")
    cleaned = cleaned.replace('"', "").replace("\u201c", "").replace("\u201d", "")
    cleaned = cleaned.replace("/", " ")
    cleaned = re.sub(r"[!?]{2,}", ".", cleaned)
    cleaned = re.sub(r"\.{2,}", ".", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


def chunk_text(text: str, max_chars: int = 220) -> list[str]:
    clean = sanitize_text(text)
    if not clean:
        return []
    sentences = [s.strip() for s in SENTENCE_SPLIT_RE.split(clean) if s.strip()]
    # Merge very short fragments (<22 chars) so Chatterbox does not hallucinate on tiny clips
    merged: list[str] = []
    for sent in sentences:
        if merged and (len(sent) < 22 or len(merged[-1]) < 22) and len(merged[-1]) + 1 + len(sent) <= max_chars:
            merged[-1] = f"{merged[-1]} {sent}"
        else:
            merged.append(sent)
    return merged


def trim_chunk_silence(audio: np.ndarray, sample_rate: int, threshold: float = 0.008) -> np.ndarray:
    if audio.size == 0:
        return audio
    active = np.flatnonzero(np.abs(audio) > threshold)
    if active.size == 0:
        return audio
    lead_pad = int(sample_rate * 0.03)
    tail_pad = int(sample_rate * 0.06)
    start = max(0, int(active[0]) - lead_pad)
    end = min(audio.size, int(active[-1]) + tail_pad)
    return audio[start:end]


def save_wav_pcm16(path: Path, audio: np.ndarray, sample_rate: int) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    clipped = np.clip(audio, -1.0, 1.0)
    pcm = (clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm.tobytes())


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: generate-chatterbox-tts.py <job.json>", file=sys.stderr)
        sys.exit(2)

    job_path = Path(sys.argv[1])
    job = json.loads(job_path.read_text(encoding="utf-8-sig"))
    text = (job.get("text") or "").strip()
    output_path = Path(job["outputPath"])
    voice = job.get("voice") or "chatterbox"
    audio_prompt_path = job.get("audioPromptPath") or None
    if audio_prompt_path and not os.path.exists(audio_prompt_path):
        audio_prompt_path = None

    if not text:
        print("Empty text for Chatterbox TTS", file=sys.stderr)
        sys.exit(2)

    device = "cuda" if torch.cuda.is_available() else "cpu"
    preset = PRESETS.get(voice, PRESETS["chatterbox"])
    print(f"[chatterbox] loading model on {device} (voice={voice})", flush=True)
    torch.manual_seed(42)
    if torch.cuda.is_available():
        torch.cuda.manual_seed_all(42)
    model = ChatterboxTTS.from_pretrained(device=device)

    chunks = chunk_text(text)
    pieces: list[np.ndarray] = []

    for idx, chunk in enumerate(chunks):
        kwargs = {
            "exaggeration": preset["exaggeration"],
            "cfg_weight": preset["cfg_weight"],
            "temperature": preset["temperature"],
        }
        if audio_prompt_path:
            kwargs["audio_prompt_path"] = audio_prompt_path
        wav_tensor = model.generate(chunk, **kwargs)
        arr = wav_tensor.squeeze().detach().cpu().float().numpy()
        if arr.ndim > 1:
            arr = arr.mean(axis=0)
        arr = trim_chunk_silence(arr, model.sr)
        pieces.append(arr)
        if idx + 1 < len(chunks):
            if idx == 0:
                gap_sec = HOOK_PAUSE_SECONDS
            elif idx + 2 == len(chunks):
                gap_sec = PUNCHLINE_PAUSE_SECONDS
            else:
                gap_sec = SENTENCE_PAUSE_SECONDS
            pieces.append(np.zeros(int(model.sr * gap_sec), dtype=np.float32))
        print(f"[chatterbox] chunk {idx + 1}/{len(chunks)} done ({len(arr) / model.sr:.2f}s)", flush=True)

    full_audio = np.concatenate(pieces) if len(pieces) > 1 else pieces[0]
    save_wav_pcm16(output_path, full_audio, model.sr)
    print(f"[chatterbox] saved {output_path} ({len(full_audio) / model.sr:.2f}s @ {model.sr}Hz)", flush=True)


if __name__ == "__main__":
    main()
