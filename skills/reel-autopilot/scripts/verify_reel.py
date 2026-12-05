#!/usr/bin/env python3
"""
verify_reel.py - Automated quality & self-verification gate for Quietly Spiraling Reels.

Runs seven deterministic checks across a batch JSON, rendered MP4, and .meta.json:
  1. Hook score gate (skills/reels-script/scripts/hookscore.py >= 65, 0 dealbreakers)
  2. Beat timing gate (skills/reels-script/scripts/beats.py, target-aware duration)
  3. Instagram caption lint (skills/reels-packaging/scripts/caption.py, READY)
  4. FFmpeg stream & loudness gate (1080x1920 h264/aac, target-aware duration, -16..-12 LUFS, <= -1.0 dBTP)
  5. Contact sheet generation (3x2 grid PNG for mandatory visual inspection)
  6. Clean environment gate (port 3123 free, topicKey logged in output/history.json)
  7. Caption-vs-script gate (Whisper words from .meta.json diffed against the spoken script)

Usage (PowerShell 5.1 from repo root):
  python skills/reel-autopilot/scripts/verify_reel.py `
    --batch batches/2026-12-04-cutout-typing-dots-vanished.json `
    --mp4 output/2026-12-04_cutout-typing-dots-vanished.mp4 `
    --meta output/2026-12-04_cutout-typing-dots-vanished.meta.json `
    --keywords "overthinking,texting,relationship"
"""

import argparse
import json
import pathlib
import re
import socket
import subprocess
import sys


REPO_ROOT = pathlib.Path(__file__).resolve().parents[3]
FFMPEG_REL = pathlib.Path("node_modules/.pnpm/@ffmpeg-installer+ffmpeg@1.1.0/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe")

# Whisper on clean local TTS lands well under this. Above it, the captions on
# screen say something the script does not.
MAX_WORD_ERROR_RATE = 0.08
MAX_REPORTED_DIFFS = 10


def tokenize(text):
    return re.findall(r"[a-z0-9']+", str(text).lower())


def word_diff(expected, heard):
    """Levenshtein alignment over word tokens. Returns (distance, edit list)."""
    n, m = len(expected), len(heard)
    dp = [[0] * (m + 1) for _ in range(n + 1)]
    for i in range(1, n + 1):
        dp[i][0] = i
    for j in range(1, m + 1):
        dp[0][j] = j
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            cost = 0 if expected[i - 1] == heard[j - 1] else 1
            dp[i][j] = min(
                dp[i - 1][j] + 1,
                dp[i][j - 1] + 1,
                dp[i - 1][j - 1] + cost,
            )

    edits = []
    i, j = n, m
    while i > 0 or j > 0:
        if i > 0 and j > 0 and dp[i][j] == dp[i - 1][j - 1] + (0 if expected[i - 1] == heard[j - 1] else 1):
            if expected[i - 1] != heard[j - 1]:
                edits.append(f"'{expected[i - 1]}' heard as '{heard[j - 1]}'")
            i -= 1
            j -= 1
        elif i > 0 and dp[i][j] == dp[i - 1][j] + 1:
            edits.append(f"'{expected[i - 1]}' missing")
            i -= 1
        else:
            edits.append(f"extra word '{heard[j - 1]}'")
            j -= 1
    edits.reverse()
    return dp[n][m], edits


def caption_text_verdict(script_text, whisper_captions):
    """Compare what Whisper heard against what the script told it to say."""
    expected_tokens = tokenize(script_text)
    heard_tokens = tokenize(
        " ".join(str(caption.get("text") or "") for caption in whisper_captions)
    )
    if not whisper_captions or not heard_tokens:
        return (
            "FAIL",
            "no Whisper captions in .meta.json - re-render so the caption sidecar is written "
            "(or pass --no-caption-gate)",
        )
    distance, edits = word_diff(expected_tokens, heard_tokens)
    wer = distance / max(1, len(expected_tokens))
    if wer <= MAX_WORD_ERROR_RATE:
        return (
            "PASS",
            f"{distance} word diff(s) in {len(expected_tokens)} ({wer * 100:.1f}% WER)",
        )
    shown = "; ".join(edits[:MAX_REPORTED_DIFFS]) or "none"
    return (
        "FAIL",
        f"{wer * 100:.1f}% WER ({distance} in {len(expected_tokens)}, max "
        f"{MAX_WORD_ERROR_RATE * 100:.0f}%): {shown}",
    )


def run_json_cmd(cmd):
    proc = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=str(REPO_ROOT))
    try:
        data = json.loads(proc.stdout)
    except Exception:
        data = None
    return proc.returncode, data, proc.stdout, proc.stderr


def check_port_free(port=3123):
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.settimeout(0.5)
        return sock.connect_ex(("127.0.0.1", port)) != 0


def find_ffmpeg():
    local_ff = REPO_ROOT / FFMPEG_REL
    if local_ff.exists():
        return str(local_ff)
    return "ffmpeg"


def parse_duration(text):
    match = re.search(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)", text)
    if not match:
        return None
    hrs, mins, secs = int(match.group(1)), int(match.group(2)), float(match.group(3))
    return hrs * 3600 + mins * 60 + secs


def main():
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    ap = argparse.ArgumentParser(description="Verify a Quietly Spiraling Reel across all quality gates.")
    ap.add_argument("--batch", required=True, help="Path to batches/<file>.json")
    ap.add_argument("--mp4", required=True, help="Path to output/<video>.mp4")
    ap.add_argument("--meta", required=True, help="Path to output/<video>.meta.json")
    ap.add_argument("--keywords", default="", help="Comma-separated IG search keywords")
    ap.add_argument("--no-contact", action="store_true", help="Skip generating the 3x2 contact sheet PNG")
    ap.add_argument("--no-caption-gate", action="store_true", help="Skip the caption-vs-script diff gate")
    ap.add_argument("--json", action="store_true", help="Print JSON summary")
    args = ap.parse_args()

    batch_path = (REPO_ROOT / args.batch).resolve() if not pathlib.Path(args.batch).is_absolute() else pathlib.Path(args.batch)
    mp4_path = (REPO_ROOT / args.mp4).resolve() if not pathlib.Path(args.mp4).is_absolute() else pathlib.Path(args.mp4)
    meta_path = (REPO_ROOT / args.meta).resolve() if not pathlib.Path(args.meta).is_absolute() else pathlib.Path(args.meta)

    batch_json = json.loads(batch_path.read_text(encoding="utf-8-sig"))
    shorts = batch_json.get("shorts", [batch_json])
    topic_key = shorts[0].get("topicKey", "") if shorts else ""
    duration_target = float(shorts[0].get("durationTargetSec") or 0) if shorts else 0

    checks = []

    def add(name, status, detail):
        checks.append({"gate": name, "status": status, "detail": detail})

    # Gate 1: Hook Score
    _, hook_data, _, hook_err = run_json_cmd([
        sys.executable, "skills/reels-script/scripts/hookscore.py", "--batch", str(batch_path), "--json"
    ])
    if hook_data is None:
        add("HOOK_SCORE", "FAIL", f"hookscore.py failed: {hook_err.strip()}")
    else:
        items = hook_data if isinstance(hook_data, list) else [hook_data]
        best = max(items, key=lambda x: x["score"])
        flags = best.get("flags") or []
        if best["score"] >= 65 and not flags:
            add("HOOK_SCORE", "PASS", f"best={best['score']} ({best['verdict']}), 0 dealbreakers")
        else:
            add("HOOK_SCORE", "FAIL", f"best={best['score']} ({best['verdict']}), flags={len(flags)} — tighten {best.get('weakest')}")

    # Gate 2: Beat Timing
    beat_target = int(duration_target) if duration_target else 32
    _, beat_data, _, beat_err = run_json_cmd([
        sys.executable, "skills/reels-script/scripts/beats.py", "--batch", str(batch_path), "--target", str(beat_target), "--json"
    ])
    if beat_data is None:
        add("BEAT_TIMING", "FAIL", f"beats.py failed: {beat_err.strip()}")
    else:
        hook_dur = beat_data["beats"][0]["dur"] if beat_data.get("beats") else 99
        total_sec = beat_data.get("total_seconds", 0)
        total_words = beat_data.get("total_words", 0)
        ok_hook = 2.0 <= hook_dur <= 5.25
        if duration_target:
            ok_total = (duration_target - 6) <= total_sec <= (duration_target + 6)
            ok_words = int(round(duration_target * 2.3)) <= total_words <= int(round(duration_target * 2.85))
            total_expectation = f"{duration_target - 6:.0f}-{duration_target + 6:.0f}s"
            words_expectation = f"{int(round(duration_target * 2.3))}-{int(round(duration_target * 2.85))}"
        else:
            ok_total = 26.0 <= total_sec <= 44.0
            ok_words = 75 <= total_words <= 120
            total_expectation = "26-44s"
            words_expectation = "75-120"
        if ok_hook and ok_total and ok_words:
            add("BEAT_TIMING", "PASS", f"hook={hook_dur:.1f}s (2-5.2s), total={total_sec:.1f}s ({total_words} words)")
        else:
            add(
                "BEAT_TIMING",
                "FAIL",
                f"hook={hook_dur:.1f}s (want 2-5.2s), total={total_sec:.1f}s "
                f"(want {total_expectation}), words={total_words} (want {words_expectation})",
            )

    # Gate 3: Instagram Caption Lint
    cap_cmd = [sys.executable, "skills/reels-packaging/scripts/caption.py", "--meta", str(meta_path), "--json"]
    if args.keywords:
        cap_cmd.extend(["--keywords", args.keywords])
    _, cap_data, _, cap_err = run_json_cmd(cap_cmd)
    if cap_data is None:
        add("CAPTION_LINT", "FAIL", f"caption.py failed: {cap_err.strip()}")
    else:
        verdict = cap_data.get("verdict")
        bad = [c["check"] for c in cap_data.get("checks", []) if c["status"] != "PASS"]
        if verdict == "READY":
            add("CAPTION_LINT", "PASS", f"READY ({cap_data['characters']} chars, {len(cap_data['hashtags'])} tags, {len(cap_data['asks'])} ask)")
        else:
            add("CAPTION_LINT", "FAIL", f"{verdict} — fix: {', '.join(bad)}")

    # Gate 4: FFmpeg Video, Audio & Loudness Specs
    contact_path = mp4_path.with_name(mp4_path.stem + "_contact.png")
    if not mp4_path.exists():
        add("VIDEO_SPECS", "FAIL", f"MP4 not found: {mp4_path}")
    else:
        size_kb = mp4_path.stat().st_size / 1024
        ff = find_ffmpeg()
        proc = subprocess.run(
            [ff, "-hide_banner", "-i", str(mp4_path), "-af", "loudnorm=I=-14:TP=-1.5:LRA=11:print_format=summary", "-f", "null", "NUL"],
            capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=str(REPO_ROOT)
        )
        log = proc.stderr + "\n" + proc.stdout
        has_1080 = "1080x1920" in log
        has_h264 = "Video: h264" in log
        has_aac = "Audio: aac" in log
        dur = parse_duration(log)
        lufs_m = re.search(r"Input Integrated:\s*(-?\d+(?:\.\d+)?)\s*LUFS", log)
        tp_m = re.search(r"Input True Peak:\s*(-?\d+(?:\.\d+)?)\s*dBTP", log)
        lufs = float(lufs_m.group(1)) if lufs_m else None
        tp = float(tp_m.group(1)) if tp_m else None

        issues = []
        if size_kb < 200:
            issues.append(f"tiny file ({size_kb:.0f} KB)")
        if not has_1080:
            issues.append("not 1080x1920")
        if not has_h264:
            issues.append("not h264")
        if not has_aac:
            issues.append("not aac")
        if duration_target:
            duration_ok = dur is not None and (duration_target - 4) <= dur <= (duration_target + 4)
            duration_expectation = f"{duration_target - 4:.0f}-{duration_target + 4:.0f}s"
        else:
            duration_ok = dur is not None and 26.0 <= dur <= 45.0
            duration_expectation = "26-45s"
        if not duration_ok:
            issues.append(f"duration={dur}s (want {duration_expectation})")
        if lufs is None or not (-16.0 <= lufs <= -12.0):
            issues.append(f"loudness={lufs} LUFS (want -16..-12)")
        if tp is None or tp > -1.0:
            issues.append(f"true_peak={tp} dBTP (want <= -1.0)")

        if not issues:
            add("VIDEO_SPECS", "PASS", f"1080x1920 h264/aac, {dur:.2f}s, {lufs:.1f} LUFS, {tp:.1f} dBTP, {size_kb/1024:.1f} MB")
        else:
            add("VIDEO_SPECS", "FAIL", "; ".join(issues))

        # Gate 5: Contact Sheet for visual inspection
        if not args.no_contact:
            contact_step = max(4, int(round((dur or 30) / 6)))
            cproc = subprocess.run(
                [ff, "-hide_banner", "-y", "-i", str(mp4_path), "-vf", f"fps=1/{contact_step},scale=360:-1,tile=3x2", "-frames:v", "1", str(contact_path)],
                capture_output=True, text=True, encoding="utf-8", errors="replace", cwd=str(REPO_ROOT)
            )
            if cproc.returncode == 0 and contact_path.exists():
                add("CONTACT_SHEET", "PASS", f"Inspect visually then delete: {contact_path}")
            else:
                add("CONTACT_SHEET", "FAIL", "Failed to generate 3x2 contact sheet")

    # Gate 6: Clean Environment & History
    port_ok = check_port_free(3123)
    history_path = REPO_ROOT / "output/history.json"
    in_history = False
    if history_path.exists() and topic_key:
        hist = json.loads(history_path.read_text(encoding="utf-8-sig"))
        in_history = any(item.get("topicKey") == topic_key for item in hist.get("items", []))

    if port_ok and in_history:
        add("ENV_CLEAN", "PASS", f"port 3123 free, '{topic_key}' logged in output/history.json")
    else:
        env_issues = []
        if not port_ok:
            env_issues.append("port 3123 still busy")
        if not in_history:
            env_issues.append(f"'{topic_key}' missing from output/history.json")
        add("ENV_CLEAN", "FAIL", "; ".join(env_issues))

    # Gate 7: Caption-vs-script diff
    if not args.no_caption_gate:
        script_text = (
            " ".join(
                str(scene.get("text") or "")
                for scene in (shorts[0].get("scenes") or [])
            )
            if shorts
            else ""
        )
        meta_json = {}
        if meta_path.exists():
            try:
                meta_json = json.loads(meta_path.read_text(encoding="utf-8-sig"))
            except json.JSONDecodeError:
                meta_json = {}
        status, detail = caption_text_verdict(
            script_text, meta_json.get("captions") or []
        )
        add("CAPTION_TEXT", status, detail)

    passed = all(c["status"] == "PASS" for c in checks)
    result = {
        "passed": passed,
        "verdict": "PASS" if passed else "FAIL",
        "contact_sheet": str(contact_path) if (not args.no_contact and contact_path.exists()) else None,
        "checks": checks,
    }

    if args.json:
        print(json.dumps(result, indent=2, ensure_ascii=False))
    else:
        print("\nREEL AUTOPILOT SELF-VERIFICATION")
        print("=" * 72)
        for c in checks:
            print(f"  {c['status']:<5} {c['gate']:<15} {c['detail']}")
        print("-" * 72)
        print(f"  VERDICT  {result['verdict']}")
        if result["contact_sheet"]:
            print("  NEXT     Open contact sheet with view_image, confirm framing/captions, then delete it.")
        print("")

    sys.exit(0 if passed else 1)


if __name__ == "__main__":
    main()
