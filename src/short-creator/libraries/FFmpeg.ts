import ffmpeg from "fluent-ffmpeg";
import { Readable } from "node:stream";
import fs from "fs-extra";
import { logger } from "../../logger";

export class FFMpeg {
  static async init(): Promise<FFMpeg> {
    return import("@ffmpeg-installer/ffmpeg").then((ffmpegInstaller) => {
      ffmpeg.setFfmpegPath(ffmpegInstaller.path);
      logger.info("FFmpeg path set to:", ffmpegInstaller.path);
      return new FFMpeg();
    });
  }

  async saveNormalizedAudio(
    audio: ArrayBuffer,
    outputPath: string,
  ): Promise<string> {
    logger.debug("Normalizing audio for Whisper");
    const inputStream = new Readable({ read() {} });
    inputStream.push(Buffer.from(audio));
    inputStream.push(null);

    return new Promise((resolve, reject) => {
      ffmpeg()
        .input(inputStream)
        .audioCodec("pcm_s16le")
        .audioChannels(1)
        .audioFrequency(16000)
        .toFormat("wav")
        .on("end", () => {
          logger.debug("Audio normalization complete");
          resolve(outputPath);
        })
        .on("error", (error: unknown) => {
          logger.error(error, "Error normalizing audio:");
          reject(error);
        })
        .save(outputPath);
    });
  }

  async createMp3DataUri(audio: ArrayBuffer): Promise<string> {
    const inputStream = new Readable({ read() {} });
    inputStream.push(Buffer.from(audio));
    inputStream.push(null);
    return new Promise((resolve, reject) => {
      const chunk: Buffer[] = [];

      ffmpeg()
        .input(inputStream)
        .audioCodec("libmp3lame")
        .audioBitrate(128)
        .audioChannels(2)
        .toFormat("mp3")
        .on("error", (err) => {
          reject(err);
        })
        .pipe()
        .on("data", (data: Buffer) => {
          chunk.push(data);
        })
        .on("end", () => {
          const buffer = Buffer.concat(chunk);
          resolve(`data:audio/mp3;base64,${buffer.toString("base64")}`);
        })
        .on("error", (err) => {
          reject(err);
        });
    });
  }

  async saveToMp3(audio: ArrayBuffer, filePath: string): Promise<string> {
    const inputStream = new Readable({ read() {} });
    inputStream.push(Buffer.from(audio));
    inputStream.push(null);
    return new Promise((resolve, reject) => {
      ffmpeg()
        .input(inputStream)
        .audioCodec("libmp3lame")
        .audioBitrate(128)
        .audioChannels(2)
        .toFormat("mp3")
        .save(filePath)
        .on("end", () => {
          logger.debug("Audio conversion complete");
          resolve(filePath);
        })
        .on("error", (err) => {
          reject(err);
        });
    });
  }

  async decodeToWav(audio: ArrayBuffer): Promise<ArrayBuffer> {
    const inputStream = new Readable({ read() {} });
    inputStream.push(Buffer.from(audio));
    inputStream.push(null);
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];

      ffmpeg()
        .input(inputStream)
        .inputFormat("mp3")
        .audioCodec("pcm_s16le")
        .audioChannels(1)
        .audioFrequency(24000)
        .toFormat("s16le")
        .on("error", (err) => {
          reject(err);
        })
        .pipe()
        .on("data", (data: Buffer) => {
          chunks.push(data);
        })
        .on("end", () => {
          const pcm = Buffer.concat(chunks);
          const header = Buffer.alloc(44);
          header.write("RIFF", 0);
          header.writeUInt32LE(36 + pcm.length, 4);
          header.write("WAVE", 8);
          header.write("fmt ", 12);
          header.writeUInt32LE(16, 16);
          header.writeUInt16LE(1, 20);
          header.writeUInt16LE(1, 22);
          header.writeUInt32LE(24000, 24);
          header.writeUInt32LE(24000 * 2, 28);
          header.writeUInt16LE(2, 32);
          header.writeUInt16LE(16, 34);
          header.write("data", 36);
          header.writeUInt32LE(pcm.length, 40);
          const buf = Buffer.concat([header, pcm]);
          resolve(
            buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
          );
        })
        .on("error", (err) => {
          reject(err);
        });
    });
  }

  async readAudioFileToWav(filePath: string): Promise<ArrayBuffer> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      ffmpeg(filePath)
        .audioCodec("pcm_s16le")
        .audioChannels(1)
        .audioFrequency(24000)
        .toFormat("s16le")
        .on("error", (err) => reject(err))
        .pipe()
        .on("data", (data: Buffer) => chunks.push(data))
        .on("end", () => {
          const pcm = Buffer.concat(chunks);
          const header = Buffer.alloc(44);
          header.write("RIFF", 0);
          header.writeUInt32LE(36 + pcm.length, 4);
          header.write("WAVE", 8);
          header.write("fmt ", 12);
          header.writeUInt32LE(16, 16);
          header.writeUInt16LE(1, 20);
          header.writeUInt16LE(1, 22);
          header.writeUInt32LE(24000, 24);
          header.writeUInt32LE(24000 * 2, 28);
          header.writeUInt16LE(2, 32);
          header.writeUInt16LE(16, 34);
          header.write("data", 36);
          header.writeUInt32LE(pcm.length, 40);
          const buf = Buffer.concat([header, pcm]);
          resolve(
            buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength),
          );
        })
        .on("error", (err) => reject(err));
    });
  }

  async normalizeVideoAudio(
    videoPath: string,
    targetLufs = -14,
  ): Promise<string> {
    const tempPath = `${videoPath}.normalized.mp4`;
    const measured = await new Promise<string>((resolve, reject) => {
      let stderr = "";
      ffmpeg(videoPath)
        .outputOptions([
          "-vn",
          "-af",
          `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11:print_format=json`,
          "-f",
          "null",
        ])
        .output(process.platform === "win32" ? "NUL" : "/dev/null")
        .on("stderr", (line: string) => {
          stderr += `${line}\n`;
        })
        .on("end", () => resolve(stderr))
        .on("error", (error: unknown) => reject(error))
        .run();
    });

    const jsonMatch = measured.match(/\{[\s\S]*"input_i"[\s\S]*\}/);
    let filter = `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11`;
    if (jsonMatch) {
      try {
        const stats = JSON.parse(jsonMatch[0]) as {
          input_i: string;
          input_tp: string;
          input_lra: string;
          input_thresh: string;
          target_offset: string;
        };
        filter =
          `loudnorm=I=${targetLufs}:TP=-1.5:LRA=11:linear=true:` +
          `measured_I=${stats.input_i}:measured_TP=${stats.input_tp}:` +
          `measured_LRA=${stats.input_lra}:measured_thresh=${stats.input_thresh}:` +
          `offset=${stats.target_offset}`;
      } catch {
        // Fall back to single-pass loudnorm if stats parsing fails
      }
    }

    await new Promise<void>((resolve, reject) => {
      ffmpeg(videoPath)
        .outputOptions([
          "-c:v",
          "copy",
          "-af",
          filter,
          "-c:a",
          "aac",
          "-b:a",
          "192k",
          "-ar",
          "48000",
          "-movflags",
          "+faststart",
        ])
        .on("end", () => resolve())
        .on("error", (error: unknown) => {
          logger.error(error, "Error normalizing video audio:");
          reject(error);
        })
        .save(tempPath);
    });

    await fs.move(tempPath, videoPath, { overwrite: true });
    return videoPath;
  }
}
