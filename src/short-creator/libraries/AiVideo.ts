/* eslint-disable @remotion/deterministic-randomness */
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "fs-extra";
import { logger } from "../../config";

export type AiVideoRequest = {
  prompt: string;
  seed?: number;
  width?: number;
  height?: number;
  numFrames?: number;
};

export class AiVideo {
  private cacheDir: string;
  private scriptPath: string;
  private pythonBin: string;

  constructor(packageDirPath: string, dataDirPath: string) {
    this.cacheDir = path.join(dataDirPath, "ai-video");
    this.scriptPath = path.join(
      packageDirPath,
      "scripts",
      "generate-ai-video.py",
    );
    const venvPython = path.join(
      packageDirPath,
      ".venv-paint",
      process.platform === "win32" ? "Scripts" : "bin",
      process.platform === "win32" ? "python.exe" : "python",
    );
    this.pythonBin = fs.existsSync(venvPython) ? venvPython : "python";
  }

  async generateBatch(requests: AiVideoRequest[]): Promise<string[]> {
    await fs.ensureDir(this.cacheDir);
    const results: string[] = [];
    const jobs: Array<{
      prompt: string;
      outputPath: string;
      seed: number;
      width: number;
      height: number;
      numFrames: number;
    }> = [];

    for (let i = 0; i < requests.length; i++) {
      const req = requests[i];
      const width = req.width ?? 512;
      const height = req.height ?? 768;
      const numFrames = req.numFrames ?? 65;
      const seed = req.seed ?? 3000 + i * 41;
      const hash = crypto
        .createHash("sha256")
        .update(`${req.prompt}|${width}x${height}x${numFrames}|${seed}`)
        .digest("hex")
        .slice(0, 16);
      const outPath = path.join(this.cacheDir, `aivid-${hash}.mp4`);
      results.push(outPath);
      if (!fs.existsSync(outPath)) {
        jobs.push({
          prompt: req.prompt,
          outputPath: outPath,
          seed,
          width,
          height,
          numFrames,
        });
      }
    }

    if (jobs.length === 0) {
      logger.debug("All AI video clips served from local cache");
      return results;
    }

    const jobsPath = path.join(
      this.cacheDir,
      `jobs-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.json`,
    );
    await fs.writeJson(jobsPath, jobs, { spaces: 2 });

    try {
      await new Promise<void>((resolve, reject) => {
        const child = spawn(this.pythonBin, [this.scriptPath, jobsPath], {
          windowsHide: true,
          stdio: ["ignore", "pipe", "pipe"],
        });
        let stderr = "";
        child.stdout.on("data", (chunk: Buffer) => {
          logger.debug(chunk.toString().trim(), "AiVideo");
        });
        child.stderr.on("data", (chunk: Buffer) => {
          stderr += chunk.toString();
        });
        child.on("error", reject);
        child.on("close", (code) => {
          if (code === 0) {
            resolve();
          } else {
            reject(
              new Error(
                `generate-ai-video.py exited with code ${code}: ${stderr.slice(-800)}`,
              ),
            );
          }
        });
      });
    } finally {
      await fs.remove(jobsPath).catch(() => {});
    }

    return results;
  }
}
