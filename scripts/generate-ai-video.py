import json
import sys
from pathlib import Path

import torch
from diffusers import LTXPipeline
from diffusers.utils import export_to_video

STYLE_PREFIX = (
    "vivid expressive 3D cartoon animation, continuous forward character acting and camera movement, "
    "fluid gestures, cinematic lighting, zero static hold, no text, no watermark, "
)


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: generate-ai-video.py <jobs.json>", file=sys.stderr)
        sys.exit(1)

    jobs_path = Path(sys.argv[1])
    jobs = json.loads(jobs_path.read_text(encoding="utf-8"))
    if not jobs:
        return

    pipe = LTXPipeline.from_pretrained(
        "Lightricks/LTX-Video",
        torch_dtype=torch.bfloat16,
    )
    pipe.enable_model_cpu_offload()
    pipe.set_progress_bar_config(disable=True)

    for index, job in enumerate(jobs):
        out_path = Path(job["outputPath"])
        out_path.parent.mkdir(parents=True, exist_ok=True)
        prompt = STYLE_PREFIX + job["prompt"]
        seed = int(job.get("seed", 3000 + index * 41))
        width = int(job.get("width", 512))
        height = int(job.get("height", 768))
        num_frames = int(job.get("numFrames", 65))
        generator = torch.Generator(device="cpu").manual_seed(seed)
        frames = pipe(
            prompt=prompt,
            negative_prompt="worst quality, blurry, jittery, distorted text, watermark",
            width=width,
            height=height,
            num_frames=num_frames,
            num_inference_steps=28,
            generator=generator,
        ).frames[0]
        export_to_video(frames, str(out_path), fps=24)
        print(f"Generated {out_path}", flush=True)


if __name__ == "__main__":
    main()
