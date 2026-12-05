import json
import os
import sys
from pathlib import Path

os.environ.setdefault("HF_HUB_DISABLE_XET", "1")

import numpy as np
import torch
from diffusers import AutoPipelineForText2Image
from PIL import Image

STYLE_PREFIX = (
    "crude MS Paint stickman cartoon drawing on solid pure white background, "
    "thick black lines, simple flat colors, minimalist funny doodle, no text, "
)


def whiten_background(img: Image.Image, threshold: int = 232) -> Image.Image:
    arr = np.array(img.convert("RGB"), dtype=np.uint8)
    mask = (arr[:, :, 0] >= threshold) & (arr[:, :, 1] >= threshold) & (arr[:, :, 2] >= threshold)
    arr[mask] = 255
    return Image.fromarray(arr, mode="RGB")


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: generate-paint-art.py <jobs.json>", file=sys.stderr)
        sys.exit(1)

    jobs_path = Path(sys.argv[1])
    jobs = json.loads(jobs_path.read_text(encoding="utf-8"))
    if not jobs:
        return

    device = "cuda" if torch.cuda.is_available() else "cpu"
    dtype = torch.float16 if device == "cuda" else torch.float32

    pipe = AutoPipelineForText2Image.from_pretrained(
        "stabilityai/sdxl-turbo",
        torch_dtype=dtype,
        variant="fp16" if device == "cuda" else None,
    )
    pipe = pipe.to(device)
    pipe.set_progress_bar_config(disable=True)

    for index, job in enumerate(jobs):
        out_path = Path(job["outputPath"])
        out_path.parent.mkdir(parents=True, exist_ok=True)
        prompt = STYLE_PREFIX + job["prompt"]
        seed = int(job.get("seed", 1000 + index * 37))
        gen_size = 512
        generator = torch.Generator(device=device).manual_seed(seed)
        image = pipe(
            prompt=prompt,
            num_inference_steps=4,
            guidance_scale=0.0,
            width=gen_size,
            height=gen_size,
            generator=generator,
        ).images[0]
        cleaned = whiten_background(image)
        upscaled = cleaned.resize((1024, 1024), Image.Resampling.LANCZOS)
        upscaled.save(out_path, format="PNG")
        print(f"Generated {out_path}", flush=True)


if __name__ == "__main__":
    main()
