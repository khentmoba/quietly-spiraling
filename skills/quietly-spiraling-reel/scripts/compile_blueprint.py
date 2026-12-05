#!/usr/bin/env python3
"""
compile_blueprint.py - Deterministically compiles a flat Story Blueprint JSON into a
production-grade Quietly Spiraling batch JSON across all 6 visual modes (stickman,
lowpoly3d, paint, cutout, aivideo, broll) with local TTS (Kokoro or Chatterbox),
optional PhoneChatInsert, and timed SFX, then runs pre-render gates.

Usage:
  python skills/quietly-spiraling-reel/scripts/compile_blueprint.py --blueprint <path.json> [--mode <visualMode>] [--voice <voice>] [--out <batch.json>] [--allow-duplicate] [--skip-gates]
"""

import argparse
import datetime
import json
import pathlib
import re
import shutil
import subprocess
import sys

DEFAULT_REPO_ROOT = pathlib.Path(
    r"C:\Applications\short-video-maker"
)

BANNED_HOOK_OPENERS = (
    "have you ever",
    "did you know",
    "in this video",
    "today we're going to",
    "today we are going to",
    "let's talk about",
    "lets talk about",
    "here is why",
    "here's why",
    "stop doing this",
)

BANNED_TAGS = {"shorts", "fyp", "viral", "reels", "trending", "explore", "foryou"}

VALID_VISUAL_MODES = ("stickman", "lowpoly3d", "paint", "cutout", "aivideo", "broll")

# Canonical stickman allowlists live in src/types/stickman-enums.json (imported by
# src/types/shorts.ts, scripts/automate-shorts.mjs and this compiler). Nothing here
# keeps its own copy: a missing or malformed file is a hard failure.
STICKMAN_ENUMS_REL = pathlib.Path("src/types/stickman-enums.json")
STICKMAN_FIELD_TO_KEY = {
    "pose": "poses",
    "prop": "props",
    "action": "actions",
    "setting": "settings",
    "facing": "facings",
    "camera": "cameras",
    "motion": "motions",
    "variant": "variants",
}

# Characters local TTS reads badly: they land in the transcript as punctuation or
# get spelled out. Spoken `text` must stay plain ASCII.
SPOKEN_TEXT_BANNED_CHARS = {
    "\u2014": "em-dash (use a period or comma)",
    "\u2013": "en-dash (use a hyphen or comma)",
    "\u201c": "curly double quote",
    "\u201d": "curly double quote",
    "/": "slash (write 'or', 'per', or drop it)",
}
SPOKEN_TEXT_WARNED_CHARS = {
    "\u2018": "curly apostrophe (prefer ASCII ')",
    "\u2019": "curly apostrophe (prefer ASCII ')",
}

# A draft bubble that erases within this window of a message landing reads as a
# glitch: the draft vanishes exactly as the bubble pops in.
PHONE_CHAT_COLLISION_WINDOW = 0.02

BANNED_PAINT_WORDS = (
    "blood",
    "bloodshot",
    "horror",
    "screaming",
    "gore",
    "fire",
    "explosion",
    "gun",
)

KOKORO_LOCAL_VOICES = {
    "af_heart", "af_alloy", "af_aoede", "af_bella", "af_jessica", "af_kore",
    "af_nicole", "af_nova", "af_river", "af_sarah", "af_sky",
    "am_adam", "am_echo", "am_eric", "am_fenrir", "am_liam", "am_michael",
    "am_onyx", "am_puck", "am_santa",
    "bf_emma", "bf_isabella", "bf_alice", "bf_lily",
    "bm_george", "bm_lewis", "bm_daniel", "bm_fable",
}
CHATTERBOX_LOCAL_VOICES = {"chatterbox", "chatterbox_calm", "chatterbox_expressive"}
CLOUD_EDGE_VOICES = {
    "en-US-AndrewNeural", "en-US-AvaNeural",
    "en-US-AndrewMultilingualNeural", "en-US-BrianMultilingualNeural",
    "en-US-AvaMultilingualNeural", "en-US-EmmaMultilingualNeural",
    "en-US-AriaNeural", "en-US-GuyNeural",
    "en-GB-RyanNeural", "en-GB-SoniaNeural",
}
ALL_VOICES = KOKORO_LOCAL_VOICES | CHATTERBOX_LOCAL_VOICES | CLOUD_EDGE_VOICES


def resolve_repo_root(explicit: str | None = None) -> pathlib.Path:
    if explicit:
        return pathlib.Path(explicit).resolve()
    here = pathlib.Path(__file__).resolve()
    for parent in [here.parent, *here.parents]:
        if (parent / "package.json").exists() and (parent / "scripts" / "automate-shorts.mjs").exists():
            return parent
    if DEFAULT_REPO_ROOT.exists():
        return DEFAULT_REPO_ROOT
    raise FileNotFoundError(
        f"Could not locate short-video-maker repo root (checked parents and {DEFAULT_REPO_ROOT})."
    )


def load_stickman_enums(repo_root: pathlib.Path) -> dict[str, tuple[str, ...]]:
    path = repo_root / STICKMAN_ENUMS_REL
    if not path.exists():
        raise SystemExit(
            f"FATAL: canonical stickman allowlists missing at {path}.\n"
            "Restore src/types/stickman-enums.json (it is imported by src/types/shorts.ts "
            "and scripts/automate-shorts.mjs too)."
        )
    try:
        data = json.loads(path.read_text(encoding="utf-8-sig"))
    except json.JSONDecodeError as exc:
        raise SystemExit(f"FATAL: {path} is not valid JSON: {exc}") from exc
    enums: dict[str, tuple[str, ...]] = {}
    for key in STICKMAN_FIELD_TO_KEY.values():
        values = data.get(key)
        if not isinstance(values, list) or not values:
            raise SystemExit(
                f"FATAL: {path} is missing a non-empty '{key}' array."
            )
        enums[key] = tuple(str(v) for v in values)
    return enums


def _check_enum(
    label: str,
    field: str,
    value,
    enums: dict[str, tuple[str, ...]],
    errors: list[str],
) -> None:
    if value is None:
        return
    allowed = enums[STICKMAN_FIELD_TO_KEY[field]]
    if value not in allowed:
        errors.append(
            f"{label} {field}='{value}' is not in the canonical allowlist "
            f"(src/types/stickman-enums.json): {', '.join(allowed)}."
        )


def validate_scene_animation(
    label: str,
    animation: dict,
    enums: dict[str, tuple[str, ...]],
    errors: list[str],
) -> None:
    if not isinstance(animation, dict):
        errors.append(f"{label} 'animation' must be an object.")
        return
    for field in STICKMAN_FIELD_TO_KEY:
        _check_enum(f"{label} animation", field, animation.get(field), enums, errors)

    partner = animation.get("partner")
    if partner is not None:
        if not isinstance(partner, dict):
            errors.append(f"{label} animation.partner must be an object.")
        else:
            for field in ("pose", "prop", "facing", "variant"):
                _check_enum(f"{label} animation.partner", field, partner.get(field), enums, errors)

    beats = animation.get("beats")
    if beats is not None:
        if not isinstance(beats, list) or not 2 <= len(beats) <= 8:
            errors.append(f"{label} animation.beats must be a list of 2-8 beats.")
        else:
            for bidx, beat in enumerate(beats):
                if not isinstance(beat, dict):
                    errors.append(f"{label} animation.beats[{bidx}] must be an object.")
                    continue
                at = beat.get("at")
                if not isinstance(at, (int, float)) or not 0 <= at <= 1:
                    errors.append(f"{label} animation.beats[{bidx}].at must be a number 0..1.")
                for field in ("pose", "prop", "facing", "camera"):
                    _check_enum(f"{label} animation.beats[{bidx}]", field, beat.get(field), enums, errors)


def validate_phone_chat(label: str, chat: dict, errors: list[str]) -> None:
    if not isinstance(chat, dict):
        errors.append(f"{label} 'phoneChat' must be an object.")
        return
    messages = chat.get("messages")
    if not isinstance(messages, list):
        errors.append(f"{label} phoneChat.messages must be a list (empty is allowed for a draft-only frame).")
        messages = []
    elif len(messages) > 6:
        errors.append(f"{label} phoneChat.messages has {len(messages)} entries (max 6).")

    stamps: list[float] = []
    for midx, message in enumerate(messages):
        if not isinstance(message, dict):
            errors.append(f"{label} phoneChat.messages[{midx}] must be an object.")
            continue
        if message.get("side") not in {"sent", "received"}:
            errors.append(f"{label} phoneChat.messages[{midx}].side must be 'sent' or 'received'.")
        at = message.get("at", 0)
        if isinstance(at, (int, float)):
            stamps.append(float(at))

    typing = chat.get("typingDots")
    if typing is not None:
        if not isinstance(typing, dict):
            errors.append(f"{label} phoneChat.typingDots must be an object.")
        else:
            start = typing.get("startAt")
            end = typing.get("endAt")
            if not isinstance(start, (int, float)) or not isinstance(end, (int, float)):
                errors.append(f"{label} phoneChat.typingDots needs numeric startAt and endAt.")
            elif end <= start:
                errors.append(
                    f"{label} phoneChat.typingDots.endAt ({end}) must be after startAt ({start})."
                )

    def check_erase(where: str, at_value, erase_value) -> None:
        if erase_value is None:
            return
        if not isinstance(erase_value, (int, float)) or not 0 <= erase_value <= 1:
            errors.append(f"{label} {where}.eraseAt must be a number 0..1.")
            return
        if isinstance(at_value, (int, float)) and erase_value <= at_value:
            errors.append(
                f"{label} {where}.eraseAt ({erase_value}) must be after its at ({at_value})."
            )
        for stamp in stamps:
            if abs(float(erase_value) - stamp) <= PHONE_CHAT_COLLISION_WINDOW:
                errors.append(
                    f"{label} {where}.eraseAt ({erase_value}) collides with a message landing at "
                    f"{stamp}: the draft disappears as the bubble pops in. Move one of them by "
                    f"more than {PHONE_CHAT_COLLISION_WINDOW}."
                )

    check_erase("phoneChat.draft", chat.get("draftAt"), chat.get("draftEraseAt"))
    drafts = chat.get("drafts")
    if drafts is not None:
        if not isinstance(drafts, list) or len(drafts) > 4:
            errors.append(f"{label} phoneChat.drafts must be a list of at most 4 drafts.")
        else:
            for didx, draft in enumerate(drafts):
                if not isinstance(draft, dict):
                    errors.append(f"{label} phoneChat.drafts[{didx}] must be an object.")
                    continue
                check_erase(f"phoneChat.drafts[{didx}]", draft.get("at"), draft.get("eraseAt"))


def validate_compiled_batch(
    batch: dict,
    repo_root: pathlib.Path,
) -> list[str]:
    """Mechanical gates that must fail before a batch JSON is ever written."""
    enums = load_stickman_enums(repo_root)
    errors: list[str] = []
    for item in batch.get("shorts", []):
        scenes = item.get("scenes") or []
        seen_ost: dict[str, int] = {}
        for idx, scene in enumerate(scenes):
            label = f"Scene {idx + 1}"
            if not isinstance(scene, dict):
                errors.append(f"{label} must be an object.")
                continue
            text = str(scene.get("text") or "")
            for char, reason in SPOKEN_TEXT_BANNED_CHARS.items():
                if char in text:
                    errors.append(f"{label} spoken text has a banned character: {reason} - {text!r}")
            for char, reason in SPOKEN_TEXT_WARNED_CHARS.items():
                if char in text:
                    errors.append(f"{label} spoken text has a non-ASCII character: {reason} - {text!r}")
            ost = str(scene.get("onScreenText") or "").strip().upper()
            if ost:
                if ost in seen_ost:
                    errors.append(
                        f"{label} onScreenText {ost!r} repeats Scene {seen_ost[ost]}: on-screen text "
                        "must change every scene or the reel reads as a frozen slide."
                    )
                else:
                    seen_ost[ost] = idx + 1
            if scene.get("animation") is not None:
                validate_scene_animation(label, scene["animation"], enums, errors)
            if scene.get("phoneChat") is not None:
                validate_phone_chat(label, scene["phoneChat"], errors)
    return errors


def word_count(text: str) -> int:
    return len([w for w in re.split(r"\s+", text.strip()) if w])


def sanitize_slug(value: str) -> str:
    slug = re.sub(r"[^a-z0-9-]+", "-", value.strip().lower()).strip("-")
    return re.sub(r"-{2,}", "-", slug)


def load_history_keys(repo_root: pathlib.Path) -> set[str]:
    hist_path = repo_root / "output" / "history.json"
    if not hist_path.exists():
        return set()
    try:
        data = json.loads(hist_path.read_text(encoding="utf-8-sig"))
        items = data.get("items", []) if isinstance(data, dict) else []
        return {str(item.get("topicKey", "")).strip() for item in items if item.get("topicKey")}
    except Exception:
        return set()


def build_texting_spiral_scenes(bp_scenes: list[dict], phone: dict) -> list[dict]:
    contact = str(phone.get("contactName") or "Alex").strip()
    time_label = str(phone.get("timeLabel") or "11:42 PM").strip()
    time_label_next = str(phone.get("timeLabelNext") or time_label).strip()
    sent1 = str(phone.get("sentText1") or "Hey, are we still good for tonight?").strip()
    sent2 = str(phone.get("sentText2") or "No rush at all, just checking in").strip()
    received = str(phone.get("receivedText") or "").strip()
    draft = str(phone.get("draftText") or "Wait did I piss you off?").strip()
    typing_vanishes = bool(phone.get("typingVanishes", True))
    partner_label_5 = str(phone.get("ghostLabel") or "IN YOUR HEAD").strip()[:24]
    partner_label_6 = str(phone.get("realityLabel") or "THEM").strip()[:24]

    s1_messages = [
        {
            "side": "sent",
            "text": sent1,
            "at": 0,
            "status": f"Read {time_label}",
        }
    ]
    if received:
        s1_messages.append({"side": "received", "text": received, "at": 0.25})

    s1_chat = {
        "contactName": contact,
        "subtitle": "Active now",
        "timeLabel": time_label,
        "theme": "dark",
        "messages": s1_messages,
        "punchZoomAt": 0.58,
    }
    if typing_vanishes:
        s1_chat["typingDots"] = {
            "startAt": 0,
            "endAt": 0.58,
            "vanishFlash": True,
        }

    return [
        {
            "text": bp_scenes[0]["text"].strip(),
            "onScreenText": bp_scenes[0]["onScreenText"].strip().upper(),
            "phoneChat": s1_chat,
            "sfxCues": [
                {"sfx": "typing-pop.wav", "at": 0.08, "volume": 0.25},
                {"sfx": "thud.wav", "at": 0.58, "volume": 0.3},
            ],
        },
        {
            "text": bp_scenes[1]["text"].strip(),
            "onScreenText": bp_scenes[1]["onScreenText"].strip().upper(),
            "animation": {
                "setting": "bedroom",
                "motion": "pop",
                "action": "scroll",
                "pose": "idle",
                "prop": "phone",
                "accent": "#e5523d",
                "camera": "push_in",
                "beats": [
                    {"at": 0, "pose": "idle", "prop": "phone", "characterX": 0.48, "facing": "right", "camera": "wide"},
                    {"at": 0.35, "pose": "think", "prop": "phone", "characterX": 0.5, "facing": "right", "camera": "push_in"},
                    {"at": 0.72, "pose": "panic", "prop": "phone", "characterX": 0.52, "facing": "right", "camera": "punch_in"},
                ],
            },
            "sfx": "swish-1.wav",
        },
        {
            "text": bp_scenes[2]["text"].strip(),
            "onScreenText": bp_scenes[2]["onScreenText"].strip().upper(),
            "animation": {
                "setting": "mind",
                "motion": "pop",
                "action": "ruminate",
                "pose": "explain",
                "prop": "brain",
                "accent": "#e6b94d",
                "camera": "close_up",
                "beats": [
                    {"at": 0, "pose": "explain", "prop": "brain", "characterX": 0.45, "facing": "right", "camera": "close_up"},
                    {"at": 0.42, "pose": "think", "prop": "loop", "characterX": 0.5, "facing": "right", "camera": "push_in"},
                    {"at": 0.76, "pose": "panic", "prop": "clock", "characterX": 0.54, "facing": "left", "camera": "shake"},
                ],
            },
            "sfx": "swish-2.wav",
        },
        {
            "text": bp_scenes[3]["text"].strip(),
            "onScreenText": bp_scenes[3]["onScreenText"].strip().upper(),
            "phoneChat": {
                "contactName": contact,
                "subtitle": "Last seen 1m ago",
                "timeLabel": time_label_next,
                "theme": "dark",
                "messages": [
                    {"side": "sent", "text": sent1, "at": 0},
                    {"side": "sent", "text": sent2, "at": 0, "status": f"Read {time_label_next}"},
                ],
                "draftText": draft,
                "draftAt": 0.08,
                "draftEraseAt": 0.72,
            },
            "sfxCues": [
                {"sfx": "typing-pop.wav", "at": 0.1, "volume": 0.22},
                {"sfx": "thud.wav", "at": 0.72, "volume": 0.26},
            ],
        },
        {
            "text": bp_scenes[4]["text"].strip(),
            "onScreenText": bp_scenes[4]["onScreenText"].strip().upper(),
            "animation": {
                "setting": "room",
                "motion": "pop",
                "action": "argue",
                "pose": "point",
                "prop": "speech",
                "accent": "#e5523d",
                "camera": "shake",
                "partner": {
                    "pose": "shrug",
                    "prop": "none",
                    "characterX": 0.74,
                    "facing": "left",
                    "variant": "ghost",
                    "label": partner_label_5,
                },
                "beats": [
                    {"at": 0, "pose": "point", "prop": "speech", "characterX": 0.28, "facing": "right", "camera": "wide"},
                    {"at": 0.38, "pose": "panic", "prop": "clock", "characterX": 0.34, "facing": "right", "camera": "shake"},
                    {"at": 0.72, "pose": "facepalm", "prop": "phone", "characterX": 0.32, "facing": "right", "camera": "punch_in"},
                ],
            },
            "sfx": "swish-3.wav",
        },
        {
            "text": bp_scenes[5]["text"].strip(),
            "onScreenText": bp_scenes[5]["onScreenText"].strip().upper(),
            "animation": {
                "setting": "street",
                "motion": "pop",
                "action": "shrug",
                "pose": "shrug",
                "prop": "coffee",
                "accent": "#22c55e",
                "camera": "wide",
                "partner": {
                    "pose": "idle",
                    "prop": "coffee",
                    "characterX": 0.74,
                    "facing": "left",
                    "variant": "solid",
                    "label": partner_label_6,
                },
                "beats": [
                    {"at": 0, "pose": "shrug", "prop": "phone", "characterX": 0.3, "facing": "right", "camera": "wide"},
                    {"at": 0.48, "pose": "walk", "prop": "none", "characterX": 0.42, "facing": "left", "camera": "push_in"},
                    {"at": 0.78, "pose": "celebrate", "prop": "check", "characterX": 0.5, "facing": "right", "camera": "punch_in"},
                ],
            },
            "sfxCues": [
                {"sfx": "notif-ding.wav", "at": 0.08, "volume": 0.22},
            ],
        },
    ]


def build_behavior_explainer_scenes(bp_scenes: list[dict], labels: dict) -> list[dict]:
    ghost_label = str(labels.get("ghostLabel") or "IN YOUR HEAD").strip()[:24]
    reality_label = str(labels.get("realityLabel") or "THEM").strip()[:24]
    return [
        {
            "text": bp_scenes[0]["text"].strip(),
            "onScreenText": bp_scenes[0]["onScreenText"].strip().upper(),
            "animation": {
                "setting": "room",
                "motion": "pop",
                "action": "argue",
                "pose": "point",
                "prop": "speech",
                "accent": "#e5523d",
                "camera": "punch_in",
                "partner": {
                    "pose": "shrug",
                    "prop": "none",
                    "characterX": 0.74,
                    "facing": "left",
                    "variant": "solid",
                    "label": reality_label,
                },
                "beats": [
                    {"at": 0, "pose": "idle", "prop": "none", "characterX": 0.3, "facing": "right", "camera": "wide"},
                    {"at": 0.35, "pose": "point", "prop": "speech", "characterX": 0.34, "facing": "right", "camera": "punch_in"},
                    {"at": 0.72, "pose": "panic", "prop": "clock", "characterX": 0.32, "facing": "right", "camera": "shake"},
                ],
            },
            "sfxCues": [{"sfx": "thud.wav", "at": 0.06, "volume": 0.26}],
        },
        {
            "text": bp_scenes[1]["text"].strip(),
            "onScreenText": bp_scenes[1]["onScreenText"].strip().upper(),
            "animation": {
                "setting": "bedroom",
                "motion": "pop",
                "action": "pace",
                "pose": "think",
                "prop": "phone",
                "accent": "#e5523d",
                "camera": "push_in",
                "beats": [
                    {"at": 0, "pose": "idle", "prop": "phone", "characterX": 0.44, "facing": "right", "camera": "wide"},
                    {"at": 0.4, "pose": "think", "prop": "phone", "characterX": 0.52, "facing": "left", "camera": "push_in"},
                    {"at": 0.75, "pose": "facepalm", "prop": "phone", "characterX": 0.48, "facing": "right", "camera": "close_up"},
                ],
            },
            "sfx": "swish-1.wav",
        },
        {
            "text": bp_scenes[2]["text"].strip(),
            "onScreenText": bp_scenes[2]["onScreenText"].strip().upper(),
            "animation": {
                "setting": "mind",
                "motion": "pop",
                "action": "ruminate",
                "pose": "explain",
                "prop": "brain",
                "accent": "#e6b94d",
                "camera": "close_up",
                "beats": [
                    {"at": 0, "pose": "explain", "prop": "brain", "characterX": 0.45, "facing": "right", "camera": "close_up"},
                    {"at": 0.45, "pose": "think", "prop": "loop", "characterX": 0.5, "facing": "right", "camera": "push_in"},
                    {"at": 0.78, "pose": "panic", "prop": "loop", "characterX": 0.54, "facing": "left", "camera": "shake"},
                ],
            },
            "sfx": "swish-2.wav",
        },
        {
            "text": bp_scenes[3]["text"].strip(),
            "onScreenText": bp_scenes[3]["onScreenText"].strip().upper(),
            "animation": {
                "setting": "mind",
                "motion": "pop",
                "action": "argue",
                "pose": "point",
                "prop": "mirror",
                "accent": "#e5523d",
                "camera": "shake",
                "partner": {
                    "pose": "think",
                    "prop": "none",
                    "characterX": 0.74,
                    "facing": "left",
                    "variant": "ghost",
                    "label": ghost_label,
                },
                "beats": [
                    {"at": 0, "pose": "point", "prop": "speech", "characterX": 0.28, "facing": "right", "camera": "wide"},
                    {"at": 0.4, "pose": "panic", "prop": "clock", "characterX": 0.34, "facing": "right", "camera": "shake"},
                    {"at": 0.74, "pose": "facepalm", "prop": "none", "characterX": 0.32, "facing": "right", "camera": "punch_in"},
                ],
            },
            "sfx": "swish-3.wav",
        },
        {
            "text": bp_scenes[4]["text"].strip(),
            "onScreenText": bp_scenes[4]["onScreenText"].strip().upper(),
            "animation": {
                "setting": "street",
                "motion": "pop",
                "action": "pace",
                "pose": "walk",
                "prop": "coffee",
                "accent": "#e6b94d",
                "camera": "wide",
                "partner": {
                    "pose": "shrug",
                    "prop": "coffee",
                    "characterX": 0.74,
                    "facing": "left",
                    "variant": "solid",
                    "label": reality_label,
                },
                "beats": [
                    {"at": 0, "pose": "shrug", "prop": "none", "characterX": 0.3, "facing": "right", "camera": "wide"},
                    {"at": 0.5, "pose": "walk", "prop": "coffee", "characterX": 0.44, "facing": "right", "camera": "push_in"},
                    {"at": 0.8, "pose": "explain", "prop": "check", "characterX": 0.5, "facing": "right", "camera": "punch_in"},
                ],
            },
            "sfxCues": [{"sfx": "notif-ding.wav", "at": 0.1, "volume": 0.22}],
        },
        {
            "text": bp_scenes[5]["text"].strip(),
            "onScreenText": bp_scenes[5]["onScreenText"].strip().upper(),
            "animation": {
                "setting": "room",
                "motion": "pop",
                "action": "drop",
                "pose": "explain",
                "prop": "check",
                "accent": "#22c55e",
                "camera": "push_in",
                "beats": [
                    {"at": 0, "pose": "explain", "prop": "none", "characterX": 0.46, "facing": "right", "camera": "wide"},
                    {"at": 0.52, "pose": "shrug", "prop": "none", "characterX": 0.48, "facing": "right", "camera": "push_in"},
                    {"at": 0.78, "pose": "celebrate", "prop": "check", "characterX": 0.5, "facing": "right", "camera": "punch_in"},
                ],
            },
            "sfx": "pop.wav",
        },
    ]


def build_extra_scenes(bp_scenes: list[dict]) -> list[dict]:
    """Build the optional 7th and 8th scenes used by longer reels."""
    templates = [
        {
            "setting": "room",
            "motion": "pop",
            "action": "explain",
            "pose": "explain",
            "prop": "check",
            "accent": "#e6b94d",
            "camera": "push_in",
            "beats": [
                {"at": 0, "pose": "explain", "prop": "check", "characterX": 0.3, "facing": "right", "camera": "wide"},
                {"at": 0.42, "pose": "think", "prop": "question", "characterX": 0.48, "facing": "left", "camera": "push_in"},
                {"at": 0.76, "pose": "shrug", "prop": "check", "characterX": 0.5, "facing": "right", "camera": "punch_in"},
            ],
            "sfx": "swish-1.wav",
        },
        {
            "setting": "bedroom",
            "motion": "pop",
            "action": "drop",
            "pose": "shrug",
            "prop": "phone",
            "accent": "#22c55e",
            "camera": "wide",
            "beats": [
                {"at": 0, "pose": "facepalm", "prop": "phone", "characterX": 0.44, "facing": "right", "camera": "wide"},
                {"at": 0.4, "pose": "shrug", "prop": "phone", "characterX": 0.5, "facing": "left", "camera": "push_in"},
                {"at": 0.76, "pose": "celebrate", "prop": "check", "characterX": 0.52, "facing": "right", "camera": "punch_in"},
            ],
            "sfxCues": [{"sfx": "pop.wav", "at": 0.76, "volume": 0.24}],
        },
    ]
    compiled = []
    for offset, scene in enumerate(bp_scenes):
        template = templates[offset % len(templates)]
        compiled.append(
            {
                "text": scene["text"].strip(),
                "onScreenText": scene["onScreenText"].strip().upper(),
                "animation": {
                    key: value
                    for key, value in template.items()
                    if key not in {"sfx", "sfxCues"}
                },
                **(
                    {"sfxCues": template["sfxCues"]}
                    if "sfxCues" in template
                    else {"sfx": template["sfx"]}
                ),
            }
        )
    return compiled


def build_phone_scene_1(scene: dict, phone: dict) -> dict:
    contact = str(phone.get("contactName") or "Alex").strip()
    time_label = str(phone.get("timeLabel") or "11:42 PM").strip()
    sent1 = str(phone.get("sentText1") or "Hey, are we still good for tonight?").strip()
    received = str(phone.get("receivedText") or "").strip()
    typing_vanishes = bool(phone.get("typingVanishes", True))

    s1_messages = [{"side": "sent", "text": sent1, "at": 0, "status": f"Read {time_label}"}]
    if received:
        s1_messages.append({"side": "received", "text": received, "at": 0.25})

    s1_chat = {
        "contactName": contact,
        "subtitle": "Active now",
        "timeLabel": time_label,
        "theme": "dark",
        "messages": s1_messages,
        "punchZoomAt": 0.58,
    }
    if typing_vanishes:
        s1_chat["typingDots"] = {"startAt": 0, "endAt": 0.58, "vanishFlash": True}

    return {
        "text": scene["text"].strip(),
        "onScreenText": scene["onScreenText"].strip().upper(),
        "phoneChat": s1_chat,
        "sfxCues": [
            {"sfx": "typing-pop.wav", "at": 0.08, "volume": 0.25},
            {"sfx": "thud.wav", "at": 0.58, "volume": 0.3},
        ],
    }


def build_phone_scene_4(scene: dict, phone: dict) -> dict:
    contact = str(phone.get("contactName") or "Alex").strip()
    time_label = str(phone.get("timeLabel") or "11:42 PM").strip()
    time_label_next = str(phone.get("timeLabelNext") or time_label).strip()
    sent1 = str(phone.get("sentText1") or "Hey, are we still good for tonight?").strip()
    sent2 = str(phone.get("sentText2") or "No rush at all, just checking in").strip()
    draft = str(phone.get("draftText") or "Wait did I piss you off?").strip()
    return {
        "text": scene["text"].strip(),
        "onScreenText": scene["onScreenText"].strip().upper(),
        "phoneChat": {
            "contactName": contact,
            "subtitle": "Last seen 1m ago",
            "timeLabel": time_label_next,
            "theme": "dark",
            "messages": [
                {"side": "sent", "text": sent1, "at": 0},
                {"side": "sent", "text": sent2, "at": 0, "status": f"Read {time_label_next}"},
            ],
            "draftText": draft,
            "draftAt": 0.08,
            "draftEraseAt": 0.72,
        },
        "sfxCues": [
            {"sfx": "typing-pop.wav", "at": 0.1, "volume": 0.22},
            {"sfx": "thud.wav", "at": 0.72, "volume": 0.26},
        ],
    }


def has_phone_messages(phone: dict | None) -> bool:
    if not isinstance(phone, dict):
        return False
    return bool(phone.get("sentText1") or phone.get("draftText") or phone.get("receivedText"))


def infer_scene_cue(scene: dict, idx: int, total: int) -> str:
    explicit = str(scene.get("cue") or "").strip().lower()
    if explicit in {"check_phone", "night_clock", "brain_loop", "argue", "payoff"}:
        return explicit
    haystack = f"{scene.get('text', '')} {scene.get('onScreenText', '')}".lower()
    if idx == total - 1 and re.search(r"\b(stop|drop|lock|sleep|ask|real|breathe|let it go|put .* down)\b", haystack):
        return "payoff"
    if re.search(r"\b(phone|text|texts|reply|replies|typing|read|reread|screenshot|screen|scroll|dm|message|chat|cursor|draft|ghost)\b", haystack):
        return "check_phone"
    if re.search(r"\b(2\s*a\.?m\.?|3\s*a\.?m\.?|midnight|night|clock|hour|hours|minute|minutes|bed|sleep|awake|tuesday)\b", haystack):
        return "night_clock"
    if re.search(r"\b(brain|nervous system|overthink|spiral|loop|psychology|intuition|percent|research|memory|rehearse|rehearsals|ambiguity)\b", haystack):
        return "brain_loop"
    if re.search(r"\b(fight|fights|argue|arguing|argument|test|grade|grading|audit|blame|fake|audience|confront|conflict)\b", haystack):
        return "argue"
    if idx == total - 1:
        return "payoff"
    return ["check_phone", "brain_loop", "argue", "night_clock"][idx % 4]


def build_stickman_scene_from_cue(scene: dict, idx: int, total: int, labels: dict) -> dict:
    if scene.get("phoneChat"):
        item = {
            "text": scene["text"].strip(),
            "onScreenText": scene["onScreenText"].strip().upper(),
            "phoneChat": scene["phoneChat"],
        }
        if scene.get("sfxCues"):
            item["sfxCues"] = scene["sfxCues"]
        elif scene.get("sfx"):
            item["sfx"] = scene["sfx"]
        return item
    if scene.get("animation"):
        item = {
            "text": scene["text"].strip(),
            "onScreenText": scene["onScreenText"].strip().upper(),
            "animation": scene["animation"],
        }
        if scene.get("sfxCues"):
            item["sfxCues"] = scene["sfxCues"]
        else:
            item["sfx"] = scene.get("sfx") or ["thud.wav", "swish-1.wav", "swish-2.wav", "swish-3.wav", "pop.wav"][idx % 5]
        return item

    cue = infer_scene_cue(scene, idx, total)
    ghost_label = str(labels.get("ghostLabel") or "IN YOUR HEAD").strip()[:24]
    reality_label = str(labels.get("realityLabel") or "THEM").strip()[:24]
    text = scene["text"].strip()
    ost = scene["onScreenText"].strip().upper()

    if cue == "check_phone":
        return {
            "text": text,
            "onScreenText": ost,
            "animation": {
                "setting": "bedroom",
                "motion": "pop",
                "action": "check_phone",
                "pose": "think",
                "prop": "phone",
                "accent": "#e5523d",
                "camera": "push_in",
                "beats": [
                    {"at": 0, "pose": "walk", "prop": "phone", "characterX": 0.32, "facing": "right", "camera": "wide"},
                    {"at": 0.24, "pose": "think", "prop": "phone", "characterX": 0.46, "facing": "right", "camera": "push_in"},
                    {"at": 0.56, "pose": "panic", "prop": "phone", "characterX": 0.54, "facing": "right", "camera": "close_up"},
                    {"at": 0.80, "pose": "facepalm", "prop": "phone", "characterX": 0.60, "facing": "left", "camera": "punch_in"},
                ],
            },
            "sfxCues": [
                {"sfx": "typing-pop.wav", "at": 0.12, "volume": 0.22},
                {"sfx": "notif-ding.wav", "at": 0.56, "volume": 0.24},
                {"sfx": "thud.wav", "at": 0.80, "volume": 0.26},
            ],
        }
    if cue == "night_clock":
        return {
            "text": text,
            "onScreenText": ost,
            "animation": {
                "setting": "bedroom",
                "motion": "pop",
                "action": "pace",
                "pose": "think",
                "prop": "clock",
                "accent": "#e5523d",
                "camera": "push_in",
                "beats": [
                    {"at": 0, "pose": "walk", "prop": "clock", "characterX": 0.28, "facing": "right", "camera": "wide"},
                    {"at": 0.28, "pose": "think", "prop": "clock", "characterX": 0.52, "facing": "right", "camera": "push_in"},
                    {"at": 0.58, "pose": "panic", "prop": "clock", "characterX": 0.66, "facing": "left", "camera": "shake"},
                    {"at": 0.80, "pose": "facepalm", "prop": "bed", "characterX": 0.48, "facing": "left", "camera": "close_up"},
                ],
            },
            "sfx": "swish-1.wav",
        }
    if cue == "brain_loop":
        return {
            "text": text,
            "onScreenText": ost,
            "animation": {
                "setting": "mind",
                "motion": "pop",
                "action": "ruminate",
                "pose": "explain",
                "prop": "brain",
                "accent": "#e6b94d",
                "camera": "close_up",
                "beats": [
                    {"at": 0, "pose": "explain", "prop": "brain", "characterX": 0.30, "facing": "right", "camera": "wide"},
                    {"at": 0.28, "pose": "think", "prop": "loop", "characterX": 0.48, "facing": "right", "camera": "push_in"},
                    {"at": 0.58, "pose": "point", "prop": "question", "characterX": 0.62, "facing": "left", "camera": "close_up"},
                    {"at": 0.80, "pose": "panic", "prop": "loop", "characterX": 0.50, "facing": "right", "camera": "shake"},
                ],
            },
            "sfx": "swish-2.wav",
        }
    if cue == "argue":
        return {
            "text": text,
            "onScreenText": ost,
            "animation": {
                "setting": "room",
                "motion": "pop",
                "action": "argue",
                "pose": "point",
                "prop": "speech",
                "accent": "#e5523d",
                "camera": "shake",
                "partner": {
                    "pose": "shrug",
                    "prop": "none",
                    "characterX": 0.74,
                    "facing": "left",
                    "variant": "ghost" if idx < total - 2 else "solid",
                    "label": ghost_label if idx < total - 2 else reality_label,
                },
                "beats": [
                    {"at": 0, "pose": "walk", "prop": "speech", "characterX": 0.22, "facing": "right", "camera": "wide"},
                    {"at": 0.26, "pose": "point", "prop": "speech", "characterX": 0.34, "facing": "right", "camera": "push_in"},
                    {"at": 0.56, "pose": "panic", "prop": "speech", "characterX": 0.44, "facing": "right", "camera": "shake"},
                    {"at": 0.80, "pose": "facepalm", "prop": "none", "characterX": 0.30, "facing": "right", "camera": "punch_in"},
                ],
            },
            "sfx": "swish-3.wav",
        }
    return {
        "text": text,
        "onScreenText": ost,
        "animation": {
            "setting": "room",
            "motion": "pop",
            "action": "drop",
            "pose": "shrug",
            "prop": "check",
            "accent": "#22c55e",
            "camera": "wide",
            "beats": [
                {"at": 0, "pose": "facepalm", "prop": "none", "characterX": 0.32, "facing": "right", "camera": "wide"},
                {"at": 0.28, "pose": "shrug", "prop": "none", "characterX": 0.44, "facing": "right", "camera": "push_in"},
                {"at": 0.56, "pose": "explain", "prop": "check", "characterX": 0.54, "facing": "right", "camera": "close_up"},
                {"at": 0.80, "pose": "celebrate", "prop": "check", "characterX": 0.50, "facing": "right", "camera": "punch_in"},
            ],
        },
        "sfxCues": [{"sfx": "pop.wav", "at": 0.76, "volume": 0.24}],
    }


def build_stickman_scenes(bp_scenes: list[dict], archetype: str, phone: dict | None) -> list[dict]:
    use_phone = archetype == "texting_spiral" and has_phone_messages(phone)
    labels = phone or {}
    compiled = []
    total = len(bp_scenes)
    for idx, sc in enumerate(bp_scenes):
        if use_phone and idx == 0 and not sc.get("animation") and not sc.get("phoneChat"):
            compiled.append(build_phone_scene_1(sc, labels))
            continue
        if use_phone and idx == 3 and not sc.get("animation") and not sc.get("phoneChat"):
            compiled.append(build_phone_scene_4(sc, labels))
            continue
        compiled.append(build_stickman_scene_from_cue(sc, idx, total, labels))
    return compiled


def build_lowpoly3d_scenes(bp_scenes: list[dict], archetype: str, phone: dict | None) -> list[dict]:
    use_phone = archetype == "texting_spiral" and has_phone_messages(phone)
    sfx_cycle = ["thud.wav", "swish-1.wav", "swish-2.wav", "swish-3.wav", "pop.wav", "notif-ding.wav"]
    compiled = []
    total = len(bp_scenes)
    for idx, sc in enumerate(bp_scenes):
        if sc.get("phoneChat"):
            compiled.append({"text": sc["text"].strip(), "onScreenText": sc["onScreenText"].strip().upper(), "phoneChat": sc["phoneChat"], "sfx": sc.get("sfx") or "typing-pop.wav"})
            continue
        if use_phone and idx == 0 and not sc.get("lowpoly"):
            compiled.append(build_phone_scene_1(sc, phone or {}))
            continue
        if use_phone and idx == 3 and not sc.get("lowpoly"):
            compiled.append(build_phone_scene_4(sc, phone or {}))
            continue
        if sc.get("lowpoly"):
            lp = sc["lowpoly"]
        else:
            cue = infer_scene_cue(sc, idx, total)
            if cue == "check_phone":
                lp = {
                    "camera": "close_right",
                    "left": {"expr": "neutral", "pose": "rest", "lookAt": "right", "talking": False},
                    "right": {"expr": "worried", "pose": "phone", "lookAt": "down", "talking": True},
                    "beats": [
                        {"at": 0, "camera": "mid_wide", "right": {"expr": "neutral", "pose": "phone", "lookAt": "down", "talking": True}},
                        {"at": 0.26, "camera": "close_right", "right": {"expr": "worried", "pose": "phone", "lookAt": "down", "talking": True}},
                        {"at": 0.54, "camera": "wide", "left": {"expr": "confused", "pose": "shrug", "lookAt": "right", "talking": False}, "right": {"expr": "shocked", "pose": "phone_lookup", "lookAt": "camera", "talking": True}},
                        {"at": 0.78, "camera": "close_right", "right": {"expr": "annoyed", "pose": "hands_up", "lookAt": "left", "talking": True}},
                    ],
                }
            elif cue == "brain_loop":
                lp = {
                    "camera": "close_left",
                    "left": {"expr": "confused", "pose": "gesture", "lookAt": "right", "talking": True},
                    "right": {"expr": "worried", "pose": "rest", "lookAt": "left", "talking": False},
                    "beats": [
                        {"at": 0, "camera": "wide", "left": {"expr": "confused", "pose": "gesture", "lookAt": "right", "talking": True}},
                        {"at": 0.28, "camera": "close_left", "left": {"expr": "worried", "pose": "shrug", "lookAt": "camera", "talking": True}},
                        {"at": 0.54, "camera": "close_right", "right": {"expr": "shocked", "pose": "hands_up", "lookAt": "camera", "talking": True}, "left": {"expr": "annoyed", "pose": "crossed", "lookAt": "right", "talking": False}},
                        {"at": 0.78, "camera": "mid_wide", "right": {"expr": "worried", "pose": "gesture", "lookAt": "left", "talking": True}},
                    ],
                }
            elif cue == "argue":
                lp = {
                    "camera": "wide",
                    "left": {"expr": "angry", "pose": "gesture", "lookAt": "right", "talking": True},
                    "right": {"expr": "shocked", "pose": "hands_up", "lookAt": "left", "talking": False},
                    "beats": [
                        {"at": 0, "camera": "wide", "left": {"expr": "angry", "pose": "gesture", "lookAt": "right", "talking": True}},
                        {"at": 0.28, "camera": "close_left", "left": {"expr": "angry", "pose": "hands_up", "lookAt": "right", "talking": True}},
                        {"at": 0.54, "camera": "close_right", "right": {"expr": "shocked", "pose": "shrug", "lookAt": "left", "talking": False}},
                        {"at": 0.78, "camera": "mid_wide", "left": {"expr": "annoyed", "pose": "crossed", "lookAt": "camera", "talking": True}},
                    ],
                }
            elif cue == "night_clock":
                lp = {
                    "camera": "close_right",
                    "left": {"expr": "sleeping", "pose": "sleeping", "lookAt": "down", "talking": False},
                    "right": {"expr": "shocked", "pose": "phone", "lookAt": "down", "talking": True},
                    "beats": [
                        {"at": 0, "camera": "mid_wide", "right": {"expr": "worried", "pose": "phone", "lookAt": "down", "talking": True}},
                        {"at": 0.28, "camera": "close_right", "right": {"expr": "confused", "pose": "phone", "lookAt": "down", "talking": True}},
                        {"at": 0.56, "camera": "wide", "right": {"expr": "shocked", "pose": "phone_lookup", "lookAt": "camera", "talking": True}},
                        {"at": 0.78, "camera": "close_right", "right": {"expr": "angry", "pose": "hands_up", "lookAt": "camera", "talking": True}},
                    ],
                }
            else:
                lp = {
                    "camera": "close_left",
                    "left": {"expr": "smug", "pose": "shrug", "lookAt": "camera", "talking": True},
                    "right": {"expr": "annoyed", "pose": "rest", "lookAt": "down", "talking": False},
                    "beats": [
                        {"at": 0, "camera": "wide", "left": {"expr": "neutral", "pose": "shrug", "lookAt": "right", "talking": True}},
                        {"at": 0.28, "camera": "mid_wide", "left": {"expr": "smug", "pose": "gesture", "lookAt": "camera", "talking": True}},
                        {"at": 0.56, "camera": "close_left", "left": {"expr": "smug", "pose": "crossed", "lookAt": "camera", "talking": True}},
                        {"at": 0.80, "camera": "wide", "left": {"expr": "smug", "pose": "shrug", "lookAt": "camera", "talking": True}, "right": {"expr": "neutral", "pose": "rest", "lookAt": "camera", "talking": False}},
                    ],
                }
        item = {
            "text": sc["text"].strip(),
            "onScreenText": sc["onScreenText"].strip().upper(),
            "lowpoly": lp,
        }
        if sc.get("sfxCues"):
            item["sfxCues"] = sc["sfxCues"]
        else:
            item["sfx"] = sc.get("sfx") or sfx_cycle[idx % len(sfx_cycle)]
        compiled.append(item)
    return compiled


def build_cutout_scenes(bp_scenes: list[dict], archetype: str, phone: dict | None) -> list[dict]:
    use_phone = archetype == "texting_spiral" and has_phone_messages(phone)
    sfx_cycle = ["pop.wav", "swish-1.wav", "swish-2.wav", "swish-3.wav", "pop.wav", "notif-ding.wav"]
    compiled = []
    total = len(bp_scenes)
    for idx, sc in enumerate(bp_scenes):
        if sc.get("phoneChat"):
            compiled.append({"text": sc["text"].strip(), "onScreenText": sc["onScreenText"].strip().upper(), "phoneChat": sc["phoneChat"], "sfx": sc.get("sfx") or "typing-pop.wav"})
            continue
        if use_phone and idx == 0 and not sc.get("cutout"):
            compiled.append(build_phone_scene_1(sc, phone or {}))
            continue
        if use_phone and idx == 3 and not sc.get("cutout"):
            compiled.append(build_phone_scene_4(sc, phone or {}))
            continue
        if sc.get("cutout"):
            co = sc["cutout"]
        else:
            cue = infer_scene_cue(sc, idx, total)
            if cue == "check_phone":
                co = {
                    "expr": "talking",
                    "pose": "phone",
                    "prop": "phone",
                    "accentColor": "#facc15",
                    "beats": [
                        {"at": 0, "expr": "talking", "pose": "phone", "prop": "phone", "accentColor": "#facc15"},
                        {"at": 0.28, "expr": "talking", "pose": "phone", "prop": "speech", "accentColor": "#facc15"},
                        {"at": 0.54, "expr": "shocked", "pose": "phone_lookup", "prop": "phone", "accentColor": "#ef4444"},
                        {"at": 0.78, "expr": "panic", "pose": "facepalm", "prop": "phone", "accentColor": "#ef4444"},
                    ],
                }
            elif cue == "night_clock":
                co = {
                    "expr": "panic",
                    "pose": "think",
                    "prop": "clock",
                    "accentColor": "#ef4444",
                    "beats": [
                        {"at": 0, "expr": "talking", "pose": "think", "prop": "clock", "accentColor": "#facc15"},
                        {"at": 0.28, "expr": "shocked", "pose": "phone", "prop": "clock", "accentColor": "#facc15"},
                        {"at": 0.54, "expr": "panic", "pose": "panic", "prop": "clock", "accentColor": "#ef4444"},
                        {"at": 0.78, "expr": "panic", "pose": "facepalm", "prop": "clock", "accentColor": "#ef4444"},
                    ],
                }
            elif cue == "brain_loop":
                co = {
                    "expr": "talking",
                    "pose": "explain",
                    "prop": "brain",
                    "accentColor": "#facc15",
                    "beats": [
                        {"at": 0, "expr": "talking", "pose": "explain", "prop": "brain", "accentColor": "#facc15"},
                        {"at": 0.28, "expr": "talking", "pose": "think", "prop": "brain", "accentColor": "#facc15"},
                        {"at": 0.54, "expr": "angry", "pose": "point", "prop": "speech", "accentColor": "#ef4444"},
                        {"at": 0.78, "expr": "panic", "pose": "panic", "prop": "brain", "accentColor": "#ef4444"},
                    ],
                }
            elif cue == "argue":
                co = {
                    "expr": "angry",
                    "pose": "point",
                    "prop": "speech",
                    "accentColor": "#ef4444",
                    "beats": [
                        {"at": 0, "expr": "angry", "pose": "point", "prop": "speech", "accentColor": "#ef4444"},
                        {"at": 0.28, "expr": "panic", "pose": "panic", "prop": "speech", "accentColor": "#ef4444"},
                        {"at": 0.54, "expr": "talking", "pose": "shrug", "prop": "speech", "accentColor": "#facc15"},
                        {"at": 0.78, "expr": "angry", "pose": "crossed", "prop": "speech", "accentColor": "#ef4444"},
                    ],
                }
            else:
                co = {
                    "expr": "smug",
                    "pose": "shrug",
                    "prop": "trophy",
                    "accentColor": "#22c55e",
                    "beats": [
                        {"at": 0, "expr": "talking", "pose": "facepalm", "prop": "none", "accentColor": "#facc15"},
                        {"at": 0.28, "expr": "talking", "pose": "shrug", "prop": "heart", "accentColor": "#facc15"},
                        {"at": 0.56, "expr": "talking", "pose": "explain", "prop": "trophy", "accentColor": "#22c55e"},
                        {"at": 0.78, "expr": "smug", "pose": "crossed", "prop": "trophy", "accentColor": "#22c55e"},
                    ],
                }
        item = {
            "text": sc["text"].strip(),
            "onScreenText": sc["onScreenText"].strip().upper(),
            "cutout": co,
        }
        if sc.get("sfxCues"):
            item["sfxCues"] = sc["sfxCues"]
        else:
            item["sfx"] = sc.get("sfx") or sfx_cycle[idx % len(sfx_cycle)]
        compiled.append(item)
    return compiled


def build_paint_scenes(bp_scenes: list[dict], archetype: str, phone: dict | None) -> list[dict]:
    use_phone = archetype == "texting_spiral" and has_phone_messages(phone)
    sfx_cycle = ["pop.wav", "swish-1.wav", "swish-2.wav", "swish-3.wav", "pop.wav", "notif-ding.wav"]
    compiled = []
    for idx, sc in enumerate(bp_scenes):
        if sc.get("phoneChat"):
            compiled.append({"text": sc["text"].strip(), "onScreenText": sc["onScreenText"].strip().upper(), "phoneChat": sc["phoneChat"], "sfx": sc.get("sfx") or "typing-pop.wav"})
            continue
        if use_phone and idx == 0 and not sc.get("imagePrompt") and not sc.get("imagePath"):
            compiled.append(build_phone_scene_1(sc, phone or {}))
            continue
        if use_phone and idx == 3 and not sc.get("imagePrompt") and not sc.get("imagePath"):
            compiled.append(build_phone_scene_4(sc, phone or {}))
            continue
        item = {
            "text": sc["text"].strip(),
            "onScreenText": sc["onScreenText"].strip().upper(),
        }
        if sc.get("imagePath"):
            item["imagePath"] = str(sc["imagePath"]).strip()
        else:
            item["imagePrompt"] = str(sc["imagePrompt"]).strip()
        if sc.get("sfxCues"):
            item["sfxCues"] = sc["sfxCues"]
        else:
            item["sfx"] = sc.get("sfx") or sfx_cycle[idx % len(sfx_cycle)]
        compiled.append(item)
    return compiled


def build_aivideo_scenes(bp_scenes: list[dict], archetype: str, phone: dict | None) -> list[dict]:
    use_phone = archetype == "texting_spiral" and has_phone_messages(phone)
    sfx_cycle = ["thud.wav", "swish-1.wav", "swish-2.wav", "swish-3.wav", "pop.wav", "notif-ding.wav"]
    compiled = []
    for idx, sc in enumerate(bp_scenes):
        if sc.get("phoneChat"):
            compiled.append({"text": sc["text"].strip(), "onScreenText": sc["onScreenText"].strip().upper(), "phoneChat": sc["phoneChat"], "sfx": sc.get("sfx") or "typing-pop.wav"})
            continue
        if use_phone and idx == 0 and not sc.get("videoPrompt") and not sc.get("videoPath"):
            compiled.append(build_phone_scene_1(sc, phone or {}))
            continue
        if use_phone and idx == 3 and not sc.get("videoPrompt") and not sc.get("videoPath"):
            compiled.append(build_phone_scene_4(sc, phone or {}))
            continue
        item = {
            "text": sc["text"].strip(),
            "onScreenText": sc["onScreenText"].strip().upper(),
        }
        if sc.get("videoPath"):
            item["videoPath"] = str(sc["videoPath"]).strip()
        else:
            item["videoPrompt"] = str(sc["videoPrompt"]).strip()
        if sc.get("sfxCues"):
            item["sfxCues"] = sc["sfxCues"]
        else:
            item["sfx"] = sc.get("sfx") or sfx_cycle[idx % len(sfx_cycle)]
        compiled.append(item)
    return compiled


def build_broll_scenes(bp_scenes: list[dict], archetype: str, phone: dict | None) -> list[dict]:
    use_phone = archetype == "texting_spiral" and has_phone_messages(phone)
    sfx_cycle = ["thud.wav", "swish-1.wav", "swish-2.wav", "swish-3.wav", "pop.wav", "notif-ding.wav"]
    compiled = []
    for idx, sc in enumerate(bp_scenes):
        if sc.get("phoneChat"):
            compiled.append({"text": sc["text"].strip(), "onScreenText": sc["onScreenText"].strip().upper(), "phoneChat": sc["phoneChat"], "sfx": sc.get("sfx") or "typing-pop.wav"})
            continue
        if use_phone and idx == 0 and not sc.get("searchTerms"):
            compiled.append(build_phone_scene_1(sc, phone or {}))
            continue
        if use_phone and idx == 3 and not sc.get("searchTerms"):
            compiled.append(build_phone_scene_4(sc, phone or {}))
            continue
        item = {
            "text": sc["text"].strip(),
            "onScreenText": sc["onScreenText"].strip().upper(),
            "searchTerms": [str(t).strip() for t in (sc.get("searchTerms") or []) if str(t).strip()],
        }
        if sc.get("sfxCues"):
            item["sfxCues"] = sc["sfxCues"]
        else:
            item["sfx"] = sc.get("sfx") or sfx_cycle[idx % len(sfx_cycle)]
        compiled.append(item)
    return compiled


def build_caption(bp: dict, tags: list[str]) -> str:
    hook_line = str(bp.get("captionHook") or bp["selectedHook"]).strip()
    if len(hook_line) > 120:
        hook_line = hook_line[:117].rstrip() + "..."
    body = str(bp.get("captionBody") or "").strip()
    if not body:
        kw_text = ", ".join(tags)
        body = f"Unfinished loops trigger {kw_text} fast because your brain treats silence like danger."
    cta = str(bp.get("cta") or "Send this to the friend who overthinks every text.").strip()
    tag_line = " ".join(f"#{t}" for t in tags)
    return f"{hook_line}\n\n{body}\n\n{cta}\n\n{tag_line}"


def build_upload_kit_markdown(bp: dict, tags: list[str], ig_caption: str) -> str:
    title = str(bp["title"]).strip()
    hook_line = str(bp.get("captionHook") or bp["selectedHook"]).strip()
    body = str(bp.get("captionBody") or "").strip()
    if not body:
        kw_text = ", ".join(tags)
        body = f"Unfinished loops trigger {kw_text} fast because your brain treats silence like danger."
    cta = str(bp.get("cta") or "Send this to the friend who overthinks every text.").strip()
    cover_text = str(bp.get("coverText") or bp["scenes"][0]["onScreenText"]).strip().upper()
    pinned_comment = str(
        bp.get("pinnedComment")
        or "Be honest: how many times do you reread your own texts before locking your phone?"
    ).strip()

    ig_tags = " ".join(f"#{t}" for t in tags)
    yt_tags = "#Shorts " + ig_tags
    tt_tags = f"{ig_tags} #quietlyspiraling"

    yt_desc = f"{hook_line}\n\n{body}\n\n{cta}\n\n{yt_tags}"
    tt_caption = f"{hook_line} {body} {tt_tags}"

    return "\n".join(
        [
            f"# Upload Kit — {title}",
            "",
            "## YouTube Shorts",
            f"- **Title ({len(title)} chars, <=60 target):** `{title}`",
            "- **Description:**",
            "```text",
            yt_desc,
            "```",
            f"- **Pinned Comment:** `{pinned_comment}`",
            "",
            "## Instagram Reels",
            "- **Caption (verified <=125-char hook, 1 DM-share CTA, 3 niche tags):**",
            "```text",
            ig_caption,
            "```",
            f"- **3:4 Cover Text (center safe zone):** `{cover_text}`",
            "- **In-App Settings:** Set cover before publish · Enable High-Quality Uploads · Optional Trial Reel test",
            "",
            "## TikTok",
            "- **Caption (search-intent keywords + 4 niche tags, zero #fyp/#viral):**",
            "```text",
            tt_caption,
            "```",
            f"- **Pinned Comment:** `{pinned_comment}`",
            "",
        ]
    )


def validate_blueprint(
    bp: dict,
    repo_root: pathlib.Path,
    allow_duplicate: bool,
    visual_mode: str,
    voice: str,
) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    duration_target = float(bp.get("durationTargetSec") or 0)
    if duration_target and not (45 <= duration_target <= 90):
        errors.append("'durationTargetSec' must be between 45 and 90 when provided.")

    if visual_mode not in VALID_VISUAL_MODES:
        errors.append(f"Invalid visualMode '{visual_mode}'. Must be one of: {', '.join(VALID_VISUAL_MODES)}.")

    if voice not in ALL_VOICES:
        errors.append(
            f"Invalid voice '{voice}'. Use a local Kokoro voice (e.g. am_michael, am_puck, am_onyx, af_heart) "
            "or local Chatterbox voice (chatterbox, chatterbox_calm, chatterbox_expressive)."
        )
    elif voice in CLOUD_EDGE_VOICES:
        warnings.append(
            f"Voice '{voice}' uses cloud Edge TTS. Prefer local Kokoro (am_michael/am_puck/am_onyx) "
            "or local Chatterbox unless cloud TTS was explicitly requested."
        )

    if bp.get("voiceSpeed") is not None:
        try:
            spd = float(bp["voiceSpeed"])
            if not (0.7 <= spd <= 1.4):
                errors.append(f"'voiceSpeed' must be between 0.7 and 1.4 (got {spd}).")
        except (TypeError, ValueError):
            errors.append("'voiceSpeed' must be a number between 0.7 and 1.4.")

    topic_key = sanitize_slug(str(bp.get("topicKey") or ""))
    if not topic_key:
        errors.append("Missing 'topicKey' (use kebab-case, e.g. 'stickman-left-on-read').")
    elif not allow_duplicate and topic_key in load_history_keys(repo_root):
        errors.append(f"topicKey '{topic_key}' already exists in output/history.json. Pick a fresh topicKey.")

    archetype = str(bp.get("archetype") or "texting_spiral").strip()
    if archetype not in {"texting_spiral", "behavior_explainer"}:
        errors.append(f"Invalid archetype '{archetype}'. Must be 'texting_spiral' or 'behavior_explainer'.")

    title_val = str(bp.get("title") or "").strip()
    if not title_val:
        errors.append("Missing 'title'.")
    elif len(title_val) > 60:
        errors.append(
            f"Title is {len(title_val)} chars (must be <= 60 chars so YouTube Shorts never truncates it)."
        )

    hooks = bp.get("hookOptions")
    if not isinstance(hooks, list) or len(hooks) < 3:
        errors.append("'hookOptions' must be a list of at least 3 distinct hooks.")

    selected = str(bp.get("selectedHook") or "").strip()
    if not selected:
        errors.append("Missing 'selectedHook'.")
    else:
        low = selected.lower()
        for banned in BANNED_HOOK_OPENERS:
            if low.startswith(banned):
                errors.append(f"selectedHook starts with banned weak opener '{banned}'. Open directly on the tension.")
        hw = word_count(selected)
        if hw < 8 or hw > 16:
            errors.append(f"selectedHook has {hw} words (must be 8-16 words, ideally 10-14).")

    raw_tags = bp.get("tags") or bp.get("keywords") or []
    if not isinstance(raw_tags, list) or len(raw_tags) != 3:
        errors.append("'tags' must have exactly 3 single-word niche hashtags (without #).")
    else:
        for t in raw_tags:
            clean_t = re.sub(r"[^a-z0-9]", "", str(t).lower())
            if not clean_t or clean_t in BANNED_TAGS:
                errors.append(f"Invalid or banned tag '{t}'. Use 3 specific niche tags (never #shorts/#fyp/#viral).")

    scenes = bp.get("scenes")
    if duration_target:
        allowed_scene_counts = {6, 7, 8}
        expected = "6-8"
    elif visual_mode == "stickman":
        allowed_scene_counts = {6}
        expected = "exactly 6"
    else:
        allowed_scene_counts = {4, 5, 6}
        expected = "4-6"
    if not isinstance(scenes, list) or len(scenes) not in allowed_scene_counts:
        errors.append(f"'scenes' must be an array of {expected} scenes.")
    else:
        if selected and scenes[0].get("text", "").strip() != selected:
            warnings.append("Scene 1 text did not match selectedHook; synced Scene 1 text to selectedHook.")
        total_words = 0
        use_phone = archetype == "texting_spiral" and has_phone_messages(bp.get("phone"))
        for idx, sc in enumerate(scenes):
            txt = str(sc.get("text") or "").strip()
            ost = str(sc.get("onScreenText") or "").strip()
            if not txt:
                errors.append(f"Scene {idx + 1} missing 'text'.")
            if not ost:
                errors.append(f"Scene {idx + 1} missing 'onScreenText'.")
            elif word_count(ost) > 6:
                errors.append(f"Scene {idx + 1} onScreenText has {word_count(ost)} words (max 6).")
            if any(ch in txt for ch in ['"', "\u201c", "\u201d", "/", "\u2014"]):
                warnings.append(
                    f"Scene {idx + 1} text contains quotes/slashes/em-dashes; the compiled-batch gate "
                    "rejects these because local TTS reads them badly."
                )

            is_phone_slot = use_phone and idx in {0, 3}
            if visual_mode == "paint" and not (is_phone_slot and not sc.get("imagePrompt") and not sc.get("imagePath")):
                img_prompt = str(sc.get("imagePrompt") or "").strip()
                img_path = str(sc.get("imagePath") or "").strip()
                if not img_prompt and not img_path:
                    errors.append(f"Scene {idx + 1} requires 'imagePrompt' (8-16 words) or 'imagePath' for paint mode.")
                elif img_prompt:
                    pw = word_count(img_prompt)
                    if pw < 5 or pw > 20:
                        warnings.append(f"Scene {idx + 1} imagePrompt has {pw} words (target 8-16 words for SDXL-Turbo).")
                    low_p = img_prompt.lower()
                    for banned_w in BANNED_PAINT_WORDS:
                        if re.search(rf"\b{re.escape(banned_w)}\b", low_p):
                            errors.append(f"Scene {idx + 1} imagePrompt contains banned paint word '{banned_w}'.")
            elif visual_mode == "aivideo" and not (is_phone_slot and not sc.get("videoPrompt") and not sc.get("videoPath")):
                vid_prompt = str(sc.get("videoPrompt") or "").strip()
                vid_path = str(sc.get("videoPath") or "").strip()
                if not vid_prompt and not vid_path:
                    errors.append(f"Scene {idx + 1} requires 'videoPrompt' (12-25 words) or 'videoPath' for aivideo mode.")
            elif visual_mode == "broll" and not (is_phone_slot and not sc.get("searchTerms")):
                terms = sc.get("searchTerms")
                if not isinstance(terms, list) or len([t for t in terms if str(t).strip()]) < 2:
                    errors.append(f"Scene {idx + 1} requires at least 2 concrete 'searchTerms' for broll mode.")
            total_words += word_count(txt)
        if duration_target:
            min_words = int(round(duration_target * 2.3))
            max_words = int(round(duration_target * 2.85))
            if total_words < min_words or total_words > max_words:
                errors.append(
                    f"Total script is {total_words} words (must be {min_words}-{max_words} words "
                    f"for {duration_target:.0f}s pacing)."
                )
        else:
            min_words = 75 if visual_mode == "stickman" else 65
            if total_words < min_words or total_words > 118:
                errors.append(f"Total script is {total_words} words (must be {min_words}-118 words for 26-40s pacing).")

    return errors, warnings


def run_cmd(cmd: list[str], cwd: pathlib.Path) -> tuple[int, str]:
    proc = subprocess.run(
        cmd,
        cwd=str(cwd),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    out = (proc.stdout or "") + ("\n" + proc.stderr if proc.stderr else "")
    return proc.returncode, out.strip()


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    ap = argparse.ArgumentParser(description="Compile a Quietly Spiraling Story Blueprint into a verified batch JSON.")
    ap.add_argument("--blueprint", required=True, help="Path to the flat Story Blueprint JSON file")
    ap.add_argument("--mode", default="", help="Optional visualMode override (stickman, lowpoly3d, paint, cutout, aivideo, broll)")
    ap.add_argument("--voice", default="", help="Optional TTS voice override (default: blueprint voice or local Kokoro am_michael)")
    ap.add_argument("--out", default="", help="Optional output batch JSON path (default: batches/YYYY-MM-DD-<topicKey>.json)")
    ap.add_argument("--repo", default="", help="Optional explicit path to short-video-maker repo")
    ap.add_argument("--allow-duplicate", action="store_true", help="Allow topicKey already in output/history.json")
    ap.add_argument("--skip-gates", action="store_true", help="Skip hookscore/beats/dry-run pre-render gates")
    args = ap.parse_args()

    repo_root = resolve_repo_root(args.repo or None)
    bp_path = pathlib.Path(args.blueprint)
    if not bp_path.is_absolute():
        bp_path = (repo_root / bp_path).resolve() if (repo_root / bp_path).exists() else bp_path.resolve()
    bp = json.loads(bp_path.read_text(encoding="utf-8-sig"))

    visual_mode = str(args.mode or bp.get("visualMode") or "stickman").strip().lower()
    default_voice = "chatterbox" if bp.get("voicePromptPath") else "am_michael"
    voice = str(args.voice or bp.get("voice") or default_voice).strip()

    errors, warnings = validate_blueprint(bp, repo_root, args.allow_duplicate, visual_mode, voice)
    for w in warnings:
        print(f"[WARN] {w}")
    if errors:
        print("BLUEPRINT VALIDATION FAILED:")
        for e in errors:
            print(f"  - {e}")
        return 1

    topic_key = sanitize_slug(bp["topicKey"])
    archetype = str(bp.get("archetype") or "texting_spiral").strip()
    tags = [re.sub(r"[^a-z0-9]", "", str(t).lower()) for t in (bp.get("tags") or bp.get("keywords"))]
    bp_scenes = bp["scenes"]
    bp_scenes[0]["text"] = bp["selectedHook"].strip()

    if visual_mode == "stickman":
        compiled_scenes = build_stickman_scenes(bp_scenes, archetype, bp.get("phone"))
    elif visual_mode == "lowpoly3d":
        compiled_scenes = build_lowpoly3d_scenes(bp_scenes, archetype, bp.get("phone"))
    elif visual_mode == "cutout":
        compiled_scenes = build_cutout_scenes(bp_scenes, archetype, bp.get("phone"))
    elif visual_mode == "paint":
        compiled_scenes = build_paint_scenes(bp_scenes, archetype, bp.get("phone"))
    elif visual_mode == "aivideo":
        compiled_scenes = build_aivideo_scenes(bp_scenes, archetype, bp.get("phone"))
    else:
        compiled_scenes = build_broll_scenes(bp_scenes, archetype, bp.get("phone"))

    default_speed = 1.1 if voice in KOKORO_LOCAL_VOICES else 1
    voice_speed = float(bp["voiceSpeed"]) if bp.get("voiceSpeed") is not None else default_speed
    default_music = "funny/quirky" if visual_mode in {"paint", "cutout"} else "chill"
    default_cap_bg = "#0f172a" if visual_mode == "broll" else "#e5523d"
    default_cap_pos = "center" if visual_mode == "broll" else "bottom"
    render_config = {
        "voice": voice,
        "voiceSpeed": voice_speed,
        "music": str(bp.get("music") or default_music).strip(),
        "musicVolume": str(bp.get("musicVolume") or "low").strip(),
        "captionPosition": str(bp.get("captionPosition") or default_cap_pos).strip(),
        "captionBackgroundColor": str(bp.get("captionBackgroundColor") or default_cap_bg).strip(),
        "orientation": "portrait",
        "paddingBack": int(bp.get("paddingBack") or (450 if visual_mode in {"lowpoly3d", "paint", "cutout", "aivideo"} else 500)),
        "visualMode": visual_mode,
    }
    if bp.get("voicePromptPath"):
        render_config["voicePromptPath"] = str(bp["voicePromptPath"]).strip()
    if bp.get("audioPath"):
        render_config["audioPath"] = str(bp["audioPath"]).strip()

    ig_caption = build_caption(bp, tags)
    upload_kit_md = build_upload_kit_markdown(bp, tags, ig_caption)
    batch = {
        "shorts": [
            {
                "topicKey": topic_key,
                "title": bp["title"].strip(),
                "description": ig_caption,
                "tags": tags,
                "visualMode": visual_mode,
                "hookOptions": [str(h).strip() for h in bp["hookOptions"]],
                "selectedHook": bp["selectedHook"].strip(),
                "durationTargetSec": float(bp["durationTargetSec"]) if bp.get("durationTargetSec") else None,
                "config": render_config,
                "scenes": compiled_scenes,
            }
        ]
    }

    today = datetime.date.today().isoformat()
    out_path = pathlib.Path(args.out) if args.out else repo_root / "batches" / f"{today}-{topic_key}.json"
    if not out_path.is_absolute():
        out_path = (repo_root / out_path).resolve()

    batch_errors = validate_compiled_batch(batch, repo_root)
    if batch_errors:
        print("COMPILED BATCH VALIDATION FAILED (nothing written):")
        for err in batch_errors:
            print(f"  - {err}")
        return 1

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(batch, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"COMPILED_BATCH={out_path}")

    kit_path = out_path.with_name(out_path.stem + "_upload_kit.md")
    kit_path.write_text(upload_kit_md, encoding="utf-8")
    print(f"UPLOAD_KIT_DRAFT={kit_path}")

    if args.skip_gates:
        return 0

    # Gate 1: hookscore.py
    rc, out = run_cmd(
        [sys.executable, "skills/reels-script/scripts/hookscore.py", "--batch", str(out_path), "--json"],
        repo_root,
    )
    if rc != 0:
        print("PRE-RENDER GATE FAILED (hookscore.py):\n" + out)
        return 1
    hdata = json.loads(out)
    items = hdata if isinstance(hdata, list) else [hdata]
    best = max(items, key=lambda x: x["score"])
    flags = best.get("flags") or []
    if best["score"] < 65 or flags:
        print(
            f"PRE-RENDER GATE FAILED (HOOK_SCORE): score={best['score']} ({best['verdict']}), "
            f"flags={flags}, weakest={best.get('weakest')}. Tighten selectedHook and re-run."
        )
        return 1
    print(f"GATE PASS  HOOK_SCORE   best={best['score']} ({best['verdict']}), 0 dealbreakers")

    # Gate 2: beats.py
    beat_target = int(float(bp["durationTargetSec"])) if bp.get("durationTargetSec") else 32
    rc, out = run_cmd(
        [sys.executable, "skills/reels-script/scripts/beats.py", "--batch", str(out_path), "--target", str(beat_target), "--json"],
        repo_root,
    )
    if rc != 0:
        print("PRE-RENDER GATE FAILED (beats.py):\n" + out)
        return 1
    bdata = json.loads(out)
    hook_dur = bdata["beats"][0]["dur"] if bdata.get("beats") else 99
    total_sec = bdata.get("total_seconds", 0)
    total_words = bdata.get("total_words", 0)
    if bp.get("durationTargetSec"):
        min_total = beat_target - 6
        max_total = beat_target + 6
        min_words = int(round(beat_target * 2.3))
        max_words = int(round(beat_target * 2.85))
        if not (
            2.0 <= hook_dur <= 5.25
            and min_total <= total_sec <= max_total
            and min_words <= total_words <= max_words
        ):
            print(
                f"PRE-RENDER GATE FAILED (BEAT_TIMING): hook={hook_dur:.1f}s (want 2-5.2s), "
                f"total={total_sec:.1f}s (want {min_total}-{max_total}s), "
                f"words={total_words} (want {min_words}-{max_words})."
            )
            return 1
    else:
        min_sec = 26.0 if visual_mode == "stickman" else 22.0
        min_w = 75 if visual_mode == "stickman" else 65
        if not (2.0 <= hook_dur <= 5.25 and min_sec <= total_sec <= 44.0 and min_w <= total_words <= 120):
            print(
                f"PRE-RENDER GATE FAILED (BEAT_TIMING): hook={hook_dur:.1f}s (want 2-5.2s), "
                f"total={total_sec:.1f}s (want {min_sec:.0f}-44s), words={total_words} (want {min_w}-120)."
            )
            return 1
    print(f"GATE PASS  BEAT_TIMING  hook={hook_dur:.1f}s, total={total_sec:.1f}s ({total_words} words)")

    # Gate 3: automate-shorts.mjs --dry-run
    pnpm_bin = shutil.which("pnpm") or shutil.which("pnpm.cmd") or "pnpm"
    rc, out = run_cmd(
        [pnpm_bin, "run", "automate", "--", "--file", str(out_path), "--dry-run", "--force"],
        repo_root,
    )
    if rc != 0:
        print("PRE-RENDER GATE FAILED (dry-run):\n" + out)
        return 1
    print("GATE PASS  DRY_RUN      schema validated")
    return 0


if __name__ == "__main__":
    sys.exit(main())
