#!/usr/bin/env python3
"""
produce_reel.py - One-command autopilot runner for Quietly Spiraling Reels.

Runs the full deterministic pipeline:
  1. Compiles & validates the flat Story Blueprint JSON (compile_blueprint.py)
  2. Renders headless locally across any of the 6 visual modes with local TTS (Kokoro or Chatterbox) + Remotion
  3. Runs verify_reel.py across all 6 quality gates + generates the 3x2 contact sheet

Usage:
  python skills/quietly-spiraling-reel/scripts/produce_reel.py --blueprint <path.json> [--mode <visualMode>] [--voice <voice>] [--dry-run] [--allow-duplicate]
"""

import argparse
import json
import pathlib
import re
import shutil
import subprocess
import sys

SCRIPT_DIR = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPT_DIR))
from compile_blueprint import resolve_repo_root  # noqa: E402


def main() -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")

    ap = argparse.ArgumentParser(description="Compile, render, and verify a Quietly Spiraling Reel in one command.")
    ap.add_argument("--blueprint", required=True, help="Path to flat Story Blueprint JSON")
    ap.add_argument("--mode", default="", help="Optional visualMode override (stickman, lowpoly3d, paint, cutout, aivideo, broll)")
    ap.add_argument("--voice", default="", help="Optional TTS voice override (local Kokoro e.g. am_michael, or local Chatterbox)")
    ap.add_argument("--repo", default="", help="Optional explicit path to short-video-maker repo")
    ap.add_argument("--dry-run", action="store_true", help="Compile and run pre-render gates only (no video render)")
    ap.add_argument("--allow-duplicate", action="store_true", help="Allow topicKey already in output/history.json")
    args = ap.parse_args()

    repo_root = resolve_repo_root(args.repo or None)
    compile_script = SCRIPT_DIR / "compile_blueprint.py"

    compile_cmd = [
        sys.executable,
        str(compile_script),
        "--blueprint",
        str(args.blueprint),
        "--repo",
        str(repo_root),
    ]
    if args.allow_duplicate:
        compile_cmd.append("--allow-duplicate")
    if args.mode:
        compile_cmd.extend(["--mode", args.mode])
    if args.voice:
        compile_cmd.extend(["--voice", args.voice])

    print("=== STEP 1/3: COMPILE & PRE-RENDER GATES ===", flush=True)
    cproc = subprocess.run(
        compile_cmd,
        cwd=str(repo_root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if cproc.stdout:
        print(cproc.stdout.strip(), flush=True)
    if cproc.stderr:
        print(cproc.stderr.strip(), file=sys.stderr, flush=True)
    if cproc.returncode != 0:
        return cproc.returncode

    match = re.search(r"COMPILED_BATCH=(.+)", cproc.stdout)
    if not match:
        print("ERROR: compile_blueprint.py did not report COMPILED_BATCH path.", file=sys.stderr)
        return 1
    batch_path = pathlib.Path(match.group(1).strip())
    kit_match = re.search(r"UPLOAD_KIT_DRAFT=(.+)", cproc.stdout)
    draft_kit_path = pathlib.Path(kit_match.group(1).strip()) if kit_match else None

    if args.dry_run:
        print(f"\nDRY RUN COMPLETE. Ready to render: {batch_path}")
        if draft_kit_path and draft_kit_path.exists():
            print("\n=== UPLOAD KIT PREVIEW ===")
            print(draft_kit_path.read_text(encoding="utf-8").strip())
        return 0

    batch_data = json.loads(batch_path.read_text(encoding="utf-8"))
    item = batch_data["shorts"][0]
    keywords = ",".join(item.get("tags", []))
    cfg = item.get("config", {})
    mode_label = cfg.get("visualMode", "stickman")
    voice_label = cfg.get("voice", "am_michael")

    print(f"\n=== STEP 2/3: HEADLESS RENDER ({mode_label.upper()} + {voice_label} + REMOTION) ===", flush=True)
    pnpm_bin = shutil.which("pnpm") or shutil.which("pnpm.cmd") or "pnpm"
    dist_entry = repo_root / "dist" / "index.js"
    src_dir = repo_root / "src"
    needs_build = not dist_entry.exists()
    if not needs_build and src_dir.exists():
        dist_mtime = dist_entry.stat().st_mtime
        for src_file in src_dir.rglob("*"):
            if src_file.suffix in {".ts", ".tsx"} and src_file.stat().st_mtime > dist_mtime:
                needs_build = True
                break
    if needs_build:
        print("Detected newer src/ files than dist/index.js — rebuilding dist/...", flush=True)
        bproc = subprocess.run(
            [pnpm_bin, "run", "build"],
            cwd=str(repo_root),
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        if bproc.returncode != 0:
            if bproc.stdout:
                print(bproc.stdout.strip(), flush=True)
            if bproc.stderr:
                print(bproc.stderr.strip(), file=sys.stderr, flush=True)
            print("BUILD FAILED before render.", file=sys.stderr)
            return bproc.returncode
    rproc = subprocess.run(
        [pnpm_bin, "run", "automate", "--", "--file", str(batch_path), "--force"],
        cwd=str(repo_root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if rproc.stdout:
        print(rproc.stdout.strip(), flush=True)
    if rproc.stderr:
        print(rproc.stderr.strip(), file=sys.stderr, flush=True)
    if rproc.returncode != 0:
        print("RENDER FAILED. Check data/server.log for details.", file=sys.stderr)
        return rproc.returncode

    saved_match = re.search(r"Saved\s+(.+?\.mp4)\s+and\s+(.+?\.meta\.json)", rproc.stdout)
    if not saved_match:
        print("ERROR: Could not parse saved MP4/meta paths from render output.", file=sys.stderr)
        return 1
    mp4_path = pathlib.Path(saved_match.group(1).strip())
    meta_path = pathlib.Path(saved_match.group(2).strip())

    print("\n=== STEP 3/3: SELF-VERIFICATION GATE ===", flush=True)
    verify_script = repo_root / "skills" / "reel-autopilot" / "scripts" / "verify_reel.py"
    vproc = subprocess.run(
        [
            sys.executable,
            str(verify_script),
            "--batch",
            str(batch_path),
            "--mp4",
            str(mp4_path),
            "--meta",
            str(meta_path),
            "--keywords",
            keywords,
        ],
        cwd=str(repo_root),
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if vproc.stdout:
        print(vproc.stdout.strip(), flush=True)
    if vproc.stderr:
        print(vproc.stderr.strip(), file=sys.stderr, flush=True)

    contact_path = mp4_path.with_name(mp4_path.stem + "_contact.png")
    final_kit_path = mp4_path.with_name(mp4_path.stem + "_upload_kit.md")
    if draft_kit_path and draft_kit_path.exists():
        kit_text = draft_kit_path.read_text(encoding="utf-8")
        final_kit_path.write_text(kit_text, encoding="utf-8")
        draft_kit_path.unlink(missing_ok=True)

    print("\n=== SUMMARY ===")
    print(f"BATCH_JSON={batch_path}")
    print(f"MP4_FILE={mp4_path}")
    print(f"META_JSON={meta_path}")
    print(f"CONTACT_SHEET={contact_path}")
    if final_kit_path.exists():
        print(f"UPLOAD_KIT={final_kit_path}")
        print("\n=== COPY-PASTE UPLOAD KIT ===")
        print(final_kit_path.read_text(encoding="utf-8").strip())
    return vproc.returncode


if __name__ == "__main__":
    sys.exit(main())
