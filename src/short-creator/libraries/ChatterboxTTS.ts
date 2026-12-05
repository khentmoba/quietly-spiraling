import crypto from "node:crypto";
import { spawn } from "node:child_process";
import path from "node:path";
import fs from "fs-extra";
import { logger } from "../../config";
import { FFMpeg } from "./FFmpeg";
import { Kokoro } from "./Kokoro";

export const CHATTERBOX_VOICES = new Set<string>([
  "chatterbox",
  "chatterbox_calm",
  "chatterbox_expressive",
]);

const CHATTERBOX_CACHE_VERSION = "v4-male-deep-ref";

export class ChatterboxTTS {
  private cacheDir: string;
  private scriptPath: string;
  private pythonBin: string;
  private defaultMalePromptPath: string;

  constructor(
    packageDirPath: string,
    dataDirPath: string,
    private ffmpeg: FFMpeg,
  ) {
    this.cacheDir = path.join(dataDirPath, "chatterbox-tts");
    this.scriptPath = path.join(
      packageDirPath,
      "scripts",
      "generate-chatterbox-tts.py",
    );
    this.defaultMalePromptPath = path.join(
      packageDirPath,
      "static",
      "voices",
      "male-deep-ref.wav",
    );
    const ttsVenvPython = path.join(
      packageDirPath,
      ".venv-tts",
      process.platform === "win32" ? "Scripts" : "bin",
      process.platform === "win32" ? "python.exe" : "python",
    );
    const paintVenvPython = path.join(
      packageDirPath,
      ".venv-paint",
      process.platform === "win32" ? "Scripts" : "bin",
      process.platform === "win32" ? "python.exe" : "python",
    );
    if (fs.existsSync(ttsVenvPython)) {
      this.pythonBin = ttsVenvPython;
    } else if (fs.existsSync(paintVenvPython)) {
      this.pythonBin = paintVenvPython;
    } else {
      this.pythonBin = "python";
    }
  }

  static isChatterboxVoice(voice: string): boolean {
    return CHATTERBOX_VOICES.has(voice);
  }

  async generate(
    text: string,
    voice: string,
    speed = 1,
    audioPromptPath?: string,
  ): Promise<{
    audio: ArrayBuffer;
    audioLength: number;
  }> {
    await fs.ensureDir(this.cacheDir);
    const effectivePrompt =
      audioPromptPath && fs.existsSync(audioPromptPath)
        ? path.resolve(audioPromptPath)
        : fs.existsSync(this.defaultMalePromptPath)
          ? path.resolve(this.defaultMalePromptPath)
          : "";
    const hash = crypto
      .createHash("sha256")
      .update(
        `${CHATTERBOX_CACHE_VERSION}|${voice}|${speed}|${effectivePrompt}|${text.trim()}`,
      )
      .digest("hex")
      .slice(0, 16);
    const wavPath = path.join(this.cacheDir, `${hash}.wav`);

    if (!(await fs.pathExists(wavPath))) {
      const jobFile = path.join(this.cacheDir, `job-${Date.now()}-${hash}.json`);
      await fs.writeJson(
        jobFile,
        {
          text: text.trim(),
          outputPath: wavPath,
          voice,
          speed,
          audioPromptPath: effectivePrompt || undefined,
        },
        { spaces: 2 },
      );
      try {
        await this.runPythonWorker(jobFile);
      } finally {
        await fs.remove(jobFile).catch(() => {});
      }
    }

    const rawBuf = await fs.readFile(wavPath);
    const wavBuffer = rawBuf.buffer.slice(
      rawBuf.byteOffset,
      rawBuf.byteOffset + rawBuf.byteLength,
    );
    const trimmedAudio = Kokoro.trimSilence(wavBuffer, 0.008, 0.14);
    const audioLength = Kokoro.wavDuration(trimmedAudio);
    logger.debug(
      { voice, speed, audioLength, wavPath },
      "Audio generated with ChatterboxTTS",
    );
    return {
      audio: trimmedAudio,
      audioLength,
    };
  }

  private runPythonWorker(jobFile: string): Promise<void> {
    return new Promise((resolve, reject) => {
      logger.info(
        { pythonBin: this.pythonBin, scriptPath: this.scriptPath },
        "Running local Chatterbox TTS generation",
      );
      const child = spawn(this.pythonBin, [this.scriptPath, jobFile], {
        windowsHide: true,
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stderr = "";
      child.stdout.on("data", (chunk: Buffer) => {
        logger.debug({ msg: chunk.toString().trim() }, "chatterbox-tts");
      });
      child.stderr.on("data", (chunk: Buffer) => {
        stderr += chunk.toString();
      });
      child.on("error", (err) => reject(err));
      child.on("close", (code) => {
        if (code === 0) {
          resolve();
        } else {
          reject(
            new Error(
              `Chatterbox TTS worker exited with code ${code}: ${stderr.slice(-800)}`,
            ),
          );
        }
      });
    });
  }
}
