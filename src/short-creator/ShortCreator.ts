import { OrientationEnum } from "./../types/shorts";
/* eslint-disable @remotion/deterministic-randomness */
import fs from "fs-extra";
import cuid from "cuid";
import path from "path";

import { Kokoro } from "./libraries/Kokoro";
import { EdgeTTS } from "./libraries/EdgeTTS";
import { ChatterboxTTS } from "./libraries/ChatterboxTTS";
import { PaintArt } from "./libraries/PaintArt";
import { AiVideo } from "./libraries/AiVideo";
import { Remotion } from "./libraries/Remotion";
import { Whisper } from "./libraries/Whisper";
import { FFMpeg } from "./libraries/FFmpeg";
import type { Video } from "../types/shorts";
import { Config } from "../config";
import { logger } from "../logger";
import { MusicManager } from "./music";
import type {
  SceneInput,
  RenderConfig,
  Scene,
  VideoStatus,
  MusicMoodEnum,
  MusicTag,
  MusicForVideo,
} from "../types/shorts";

function normalizeToken(word: string): string {
  return word.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function alignSceneCaptionRanges(
  inputScenes: SceneInput[],
  allCaptions: Array<{ text: string; startMs: number; endMs: number }>,
): Array<{ startIdx: number; endIdx: number }> {
  const sceneTokens = inputScenes.map((scene) =>
    scene.text.trim().split(/\s+/).map(normalizeToken).filter(Boolean),
  );
  const capTokens = allCaptions.map((cap) => normalizeToken(cap.text));
  const totalWords = Math.max(
    1,
    sceneTokens.reduce((acc, list) => acc + Math.max(1, list.length), 0),
  );

  const boundaries: number[] = [0];
  let consumed = 0;
  let cursor = 0;

  for (let i = 1; i < inputScenes.length; i++) {
    consumed += Math.max(1, sceneTokens[i - 1].length);
    const expected = Math.round((consumed / totalWords) * allCaptions.length);
    const nextHead = sceneTokens[i].slice(0, 3);
    const prevTail = sceneTokens[i - 1][sceneTokens[i - 1].length - 1] ?? "";

    const minIdx = Math.max(cursor + 1, expected - 10);
    const maxIdx = Math.min(allCaptions.length - 1, expected + 10);
    let bestIdx = Math.min(allCaptions.length, Math.max(cursor + 1, expected));
    let bestScore = -1;

    for (let idx = minIdx; idx <= maxIdx; idx++) {
      let score = 0;
      for (let k = 0; k < nextHead.length; k++) {
        if (idx + k < capTokens.length && capTokens[idx + k] === nextHead[k]) {
          score += k === 0 ? 4 : 3;
        }
      }
      if (idx > 0 && prevTail && capTokens[idx - 1] === prevTail) {
        score += 3;
      }
      if (idx > 0 && /[.!?]["']?$/.test(allCaptions[idx - 1].text.trim())) {
        score += 2;
      }
      const distPenalty = Math.abs(idx - expected) * 0.12;
      const totalScore = score - distPenalty;
      if (totalScore > bestScore) {
        bestScore = totalScore;
        bestIdx = idx;
      }
    }

    boundaries.push(bestIdx);
    cursor = bestIdx;
  }
  boundaries.push(allCaptions.length);

  const ranges: Array<{ startIdx: number; endIdx: number }> = [];
  for (let i = 0; i < inputScenes.length; i++) {
    ranges.push({ startIdx: boundaries[i], endIdx: boundaries[i + 1] });
  }
  return ranges;
}

export class ShortCreator {
  private queue: {
    sceneInput: SceneInput[];
    config: RenderConfig;
    id: string;
  }[] = [];
  private edgeTts: EdgeTTS;
  private chatterboxTts: ChatterboxTTS;
  private paintArt: PaintArt;
  private aiVideo: AiVideo;
  constructor(
    private config: Config,
    private remotion: Remotion,
    private kokoro: Kokoro,
    private whisper: Whisper,
    private ffmpeg: FFMpeg,
    private videoProvider: {
      findVideo(
        searchTerms: string[],
        minDurationSeconds: number,
        excludeIds?: string[],
        orientation?: OrientationEnum,
      ): Promise<Video>;
    },
    private musicManager: MusicManager,
  ) {
    this.edgeTts = new EdgeTTS(ffmpeg);
    this.chatterboxTts = new ChatterboxTTS(
      config.packageDirPath,
      path.dirname(config.videosDirPath),
      ffmpeg,
    );
    this.paintArt = new PaintArt(
      config.packageDirPath,
      path.dirname(config.videosDirPath),
    );
    this.aiVideo = new AiVideo(
      config.packageDirPath,
      path.dirname(config.videosDirPath),
    );
  }

  public status(id: string): VideoStatus {
    const videoPath = this.getVideoPath(id);
    if (this.queue.find((item) => item.id === id)) {
      return "processing";
    }
    if (fs.existsSync(videoPath)) {
      return "ready";
    }
    return "failed";
  }

  public addToQueue(sceneInput: SceneInput[], config: RenderConfig): string {
    // todo add mutex lock
    const id = cuid();
    this.queue.push({
      sceneInput,
      config,
      id,
    });
    if (this.queue.length === 1) {
      this.processQueue();
    }
    return id;
  }

  private async processQueue(): Promise<void> {
    // todo add a semaphore
    if (this.queue.length === 0) {
      return;
    }
    const { sceneInput, config, id } = this.queue[0];
    logger.debug(
      { sceneInput, config, id },
      "Processing video item in the queue",
    );
    try {
      await this.createShort(id, sceneInput, config);
      logger.debug({ id }, "Video created successfully");
    } catch (error: unknown) {
      logger.error(error, "Error creating video");
    } finally {
      this.queue.shift();
      this.processQueue();
    }
  }

  private async createShort(
    videoId: string,
    inputScenes: SceneInput[],
    config: RenderConfig,
  ): Promise<string> {
    logger.debug(
      {
        inputScenes,
        config,
      },
      "Creating short video",
    );
    const scenes: Scene[] = [];
    let totalDuration = 0;
    // Whisper's words for the whole reel, on the reel timeline. Persisted next to
    // the mp4 so the post-render verifier can diff captions against the script.
    const flatCaptions: Array<{ text: string; startMs: number; endMs: number }> =
      [];
    const excludeVideoIds = [];
    const tempFiles = [];

    const orientation: OrientationEnum =
      config.orientation || OrientationEnum.portrait;
    const visualMode = config.visualMode ?? "broll";
    let masterAudioUrl: string | undefined;
    const isContinuousMode =
      visualMode === "paint" ||
      visualMode === "lowpoly3d" ||
      visualMode === "cutout" ||
      visualMode === "aivideo" ||
      visualMode === "stickman";

    if (isContinuousMode) {
      const selectedVoice = config.voice ?? "en-US-AndrewMultilingualNeural";
      const selectedSpeed = config.voiceSpeed ?? 1;
      let masterAudio: { audio: ArrayBuffer; audioLength: number };

      if (config.audioPath) {
        const rawWav = await this.ffmpeg.readAudioFileToWav(config.audioPath);
        const trimmed = Kokoro.trimSilence(rawWav, 0.008, 0.08);
        masterAudio = {
          audio: trimmed,
          audioLength: Kokoro.wavDuration(trimmed),
        };
      } else {
        const fullText = inputScenes
          .map((scene) => scene.text.trim())
          .filter(Boolean)
          .join(" ");
        if (ChatterboxTTS.isChatterboxVoice(selectedVoice)) {
          try {
            masterAudio = await this.chatterboxTts.generate(
              fullText,
              selectedVoice,
              selectedSpeed,
              config.voicePromptPath,
            );
          } catch (error) {
            logger.warn(
              { err: error, selectedVoice },
              "ChatterboxTTS failed, falling back to EdgeTTS en-US-AndrewMultilingualNeural",
            );
            masterAudio = await this.edgeTts.generate(
              fullText,
              "en-US-AndrewMultilingualNeural",
              selectedSpeed,
              "neutral",
            );
          }
        } else if (EdgeTTS.isEdgeVoice(selectedVoice)) {
          try {
            masterAudio = await this.edgeTts.generate(
              fullText,
              selectedVoice,
              selectedSpeed,
              "neutral",
            );
          } catch (error) {
            logger.warn(
              { err: error, selectedVoice },
              "EdgeTTS failed, falling back to Kokoro am_fenrir",
            );
            masterAudio = await this.kokoro.generate(
              fullText,
              "am_fenrir",
              selectedSpeed,
            );
          }
        } else {
          masterAudio = await this.kokoro.generate(
            fullText,
            selectedVoice,
            selectedSpeed,
          );
        }
      }

      const masterId = cuid();
      const masterWavPath = path.join(
        this.config.tempDirPath,
        `${masterId}.wav`,
      );
      const masterMp3Name = `${masterId}.mp3`;
      const masterMp3Path = path.join(this.config.tempDirPath, masterMp3Name);
      tempFiles.push(masterWavPath, masterMp3Path);

      await this.ffmpeg.saveNormalizedAudio(masterAudio.audio, masterWavPath);
      const allCaptions = await this.whisper.CreateCaption(masterWavPath);
      flatCaptions.push(
        ...allCaptions.map((caption) => ({
          text: caption.text,
          startMs: caption.startMs,
          endMs: caption.endMs,
        })),
      );
      await this.ffmpeg.saveToMp3(masterAudio.audio, masterMp3Path);
      masterAudioUrl = `http://localhost:${this.config.port}/api/tmp/${masterMp3Name}`;

      const artJobs: Array<{
        sceneIdx: number;
        prompt: string;
        seed: number;
      }> = [];
      if (visualMode === "paint") {
        inputScenes.forEach((scene, idx) => {
          if (!scene.imagePath) {
            artJobs.push({
              sceneIdx: idx,
              prompt: scene.imagePrompt || scene.text,
              seed: 2026 + idx * 71,
            });
          }
        });
      }
      const generatedPaths =
        artJobs.length > 0
          ? await this.paintArt.generateBatch(
              artJobs.map((job) => ({
                prompt: job.prompt,
                seed: job.seed,
                width: orientation === OrientationEnum.portrait ? 768 : 1024,
                height: orientation === OrientationEnum.portrait ? 1024 : 768,
              })),
            )
          : [];
      const imagePathByScene = new Map<number, string>();
      artJobs.forEach((job, idx) => {
        imagePathByScene.set(job.sceneIdx, generatedPaths[idx]);
      });

      const videoJobs: Array<{
        sceneIdx: number;
        prompt: string;
        seed: number;
        numFrames: number;
      }> = [];
      if (visualMode === "aivideo") {
        const estWordCounts = inputScenes.map((s) =>
          Math.max(1, s.text.trim().split(/\s+/).filter(Boolean).length),
        );
        const estTotalWords = estWordCounts.reduce((a, b) => a + b, 0);
        inputScenes.forEach((scene, idx) => {
          if (!scene.videoPath) {
            const estSec =
              (estWordCounts[idx] / Math.max(1, estTotalWords)) *
              masterAudio.audioLength;
            const rawSteps = Math.round((estSec * 24 - 1) / 8);
            const numFrames = Math.min(121, Math.max(65, rawSteps * 8 + 1));
            videoJobs.push({
              sceneIdx: idx,
              prompt: scene.videoPrompt || scene.imagePrompt || scene.text,
              seed: 3000 + idx * 41,
              numFrames,
            });
          }
        });
      }
      const generatedVideoPaths =
        videoJobs.length > 0
          ? await this.aiVideo.generateBatch(
              videoJobs.map((job) => ({
                prompt: job.prompt,
                seed: job.seed,
                width: orientation === OrientationEnum.portrait ? 512 : 768,
                height: orientation === OrientationEnum.portrait ? 768 : 512,
                numFrames: job.numFrames,
              })),
            )
          : [];
      const videoPathByScene = new Map<number, string>();
      videoJobs.forEach((job, idx) => {
        videoPathByScene.set(job.sceneIdx, generatedVideoPaths[idx]);
      });

      const wordCounts = inputScenes.map((scene) =>
        Math.max(1, scene.text.trim().split(/\s+/).filter(Boolean).length),
      );
      const totalWords = wordCounts.reduce((acc, count) => acc + count, 0);
      const totalAudioMs = masterAudio.audioLength * 1000;
      const paddingMs = config.paddingBack ?? 450;
      const cutSfxPool = [
        "swish-1.wav",
        "pop.wav",
        "swish-2.wav",
        "swish-3.wav",
      ];

      const captionRanges = alignSceneCaptionRanges(inputScenes, allCaptions);

      const sceneStartsMs: number[] = [];
      for (let i = 0; i < inputScenes.length; i++) {
        if (i === 0) {
          sceneStartsMs.push(0);
        } else {
          const range = captionRanges[i];
          const firstCap = allCaptions[range.startIdx];
          const prevCap =
            range.startIdx > 0 ? allCaptions[range.startIdx - 1] : undefined;
          const prevStart = sceneStartsMs[i - 1];
          const fallbackStart =
            (wordCounts.slice(0, i).reduce((acc, count) => acc + count, 0) /
              totalWords) *
            totalAudioMs;
          let alignedStart = firstCap ? firstCap.startMs : fallbackStart;
          if (firstCap && prevCap) {
            const gapMid = Math.round((prevCap.endMs + firstCap.startMs) / 2);
            alignedStart = Math.max(
              prevCap.endMs,
              Math.min(firstCap.startMs, gapMid),
            );
          }
          sceneStartsMs.push(Math.max(prevStart + 250, alignedStart));
        }
      }

      for (let i = 0; i < inputScenes.length; i++) {
        const scene = inputScenes[i];
        const startMs = sceneStartsMs[i];
        const endMs =
          i === inputScenes.length - 1
            ? totalAudioMs + paddingMs
            : Math.max(startMs + 250, sceneStartsMs[i + 1]);
        const durationSec = (endMs - startMs) / 1000;

        const range = captionRanges[i];
        const sceneCaptions = allCaptions
          .slice(range.startIdx, range.endIdx)
          .map((cap) => ({
            text: cap.text,
            startMs: Math.max(0, cap.startMs - startMs),
            endMs: Math.max(100, cap.endMs - startMs),
          }));

        const sourceImgPath = scene.imagePath || imagePathByScene.get(i);
        let imageUrl: string | undefined;
        if (sourceImgPath && fs.existsSync(sourceImgPath)) {
          const ext = path.extname(sourceImgPath) || ".png";
          const tmpImgName = `${cuid()}${ext}`;
          const tmpImgPath = path.join(this.config.tempDirPath, tmpImgName);
          await fs.copyFile(sourceImgPath, tmpImgPath);
          tempFiles.push(tmpImgPath);
          imageUrl = `http://localhost:${this.config.port}/api/tmp/${tmpImgName}`;
        }

        const sourceVideoPath = scene.videoPath || videoPathByScene.get(i);
        let videoUrl = "";
        if (sourceVideoPath && fs.existsSync(sourceVideoPath)) {
          const ext = path.extname(sourceVideoPath) || ".mp4";
          const tmpVidName = `${cuid()}${ext}`;
          const tmpVidPath = path.join(this.config.tempDirPath, tmpVidName);
          await fs.copyFile(sourceVideoPath, tmpVidPath);
          tempFiles.push(tmpVidPath);
          videoUrl = `http://localhost:${this.config.port}/api/tmp/${tmpVidName}`;
        }

        const useDefaultCutSfx =
          visualMode === "paint" || visualMode === "cutout";
        const sfxName =
          scene.sfx ??
          (useDefaultCutSfx && i > 0
            ? cutSfxPool[(i - 1) % cutSfxPool.length]
            : undefined);
        const sfxUrl = sfxName
          ? `http://localhost:${this.config.port}/api/sfx/${encodeURIComponent(sfxName)}`
          : undefined;
        const sfxCues = scene.sfxCues?.map((cue) => ({
          sfxUrl: `http://localhost:${this.config.port}/api/sfx/${encodeURIComponent(cue.sfx)}`,
          at: cue.at,
          volume: cue.volume,
        }));

        scenes.push({
          captions: sceneCaptions,
          video: videoUrl,
          imageUrl,
          sfxUrl,
          sfxCues,
          animation: scene.animation,
          lowpoly: scene.lowpoly,
          cutout: scene.cutout,
          phoneChat: scene.phoneChat,
          onScreenText: scene.onScreenText,
          audio: {
            url: "",
            duration: durationSec,
          },
        });
        totalDuration += durationSec;
      }
    } else {
      let index = 0;
      for (const scene of inputScenes) {
        const selectedVoice = config.voice ?? "af_heart";
        const selectedSpeed = config.voiceSpeed ?? 1;
        const defaultDelivery = "neutral";
        const selectedDelivery = scene.delivery ?? defaultDelivery;
        let audio: { audio: ArrayBuffer; audioLength: number };
        if (ChatterboxTTS.isChatterboxVoice(selectedVoice)) {
          try {
            audio = await this.chatterboxTts.generate(
              scene.text,
              selectedVoice,
              selectedSpeed,
              config.voicePromptPath,
            );
          } catch (error) {
            logger.warn(
              { err: error, selectedVoice },
              "ChatterboxTTS failed, falling back to EdgeTTS en-US-AndrewMultilingualNeural",
            );
            audio = await this.edgeTts.generate(
              scene.text,
              "en-US-AndrewMultilingualNeural",
              selectedSpeed,
              selectedDelivery,
            );
          }
        } else if (EdgeTTS.isEdgeVoice(selectedVoice)) {
          try {
            audio = await this.edgeTts.generate(
              scene.text,
              selectedVoice,
              selectedSpeed,
              selectedDelivery,
            );
          } catch (error) {
            logger.warn(
              { err: error, selectedVoice },
              "EdgeTTS failed, falling back to Kokoro am_fenrir",
            );
            audio = await this.kokoro.generate(
              scene.text,
              "am_fenrir",
              selectedSpeed,
            );
          }
        } else {
          audio = await this.kokoro.generate(
            scene.text,
            selectedVoice,
            selectedSpeed,
          );
        }
        let { audioLength } = audio;
        const { audio: audioStream } = audio;

        // add the paddingBack in seconds to the last scene
        if (index + 1 === inputScenes.length && config.paddingBack) {
          audioLength += config.paddingBack / 1000;
        }

        const tempId = cuid();
        const tempWavFileName = `${tempId}.wav`;
        const tempMp3FileName = `${tempId}.mp3`;
        const tempVideoFileName = `${tempId}.mp4`;
        const tempWavPath = path.join(this.config.tempDirPath, tempWavFileName);
        const tempMp3Path = path.join(this.config.tempDirPath, tempMp3FileName);
        const tempVideoPath = path.join(
          this.config.tempDirPath,
          tempVideoFileName,
        );
        tempFiles.push(tempWavPath, tempMp3Path);

        await this.ffmpeg.saveNormalizedAudio(audioStream, tempWavPath);
        const captions = await this.whisper.CreateCaption(tempWavPath);
        const sceneOffsetMs = totalDuration * 1000;
        flatCaptions.push(
          ...captions.map((caption) => ({
            text: caption.text,
            startMs: caption.startMs + sceneOffsetMs,
            endMs: caption.endMs + sceneOffsetMs,
          })),
        );

        await this.ffmpeg.saveToMp3(audioStream, tempMp3Path);
        if (visualMode === "broll") {
          if (scene.searchTerms.length === 0) {
            throw new Error(
              `Scene ${index + 1} needs at least one search term in broll mode`,
            );
          }

          const video = await this.videoProvider.findVideo(
            scene.searchTerms,
            audioLength,
            excludeVideoIds,
            orientation,
          );

          logger.debug(
            `Downloading video from ${video.url} to ${tempVideoPath}`,
          );

          if (video.url.startsWith("local://")) {
            const sourcePath = video.url.slice("local://".length);
            await fs.copyFile(sourcePath, tempVideoPath);
          } else {
            const downloadResponse = await fetch(video.url);
            if (!downloadResponse.ok) {
              throw new Error(
                `Failed to download video: ${downloadResponse.status}`,
              );
            }
            const videoBuffer = Buffer.from(
              await downloadResponse.arrayBuffer(),
            );
            await fs.writeFile(tempVideoPath, videoBuffer);
          }

          excludeVideoIds.push(video.id);
          tempFiles.push(tempVideoPath);
        }

        const nonContSfxUrl = scene.sfx
          ? `http://localhost:${this.config.port}/api/sfx/${encodeURIComponent(scene.sfx)}`
          : undefined;
        const nonContSfxCues = scene.sfxCues?.map((cue) => ({
          sfxUrl: `http://localhost:${this.config.port}/api/sfx/${encodeURIComponent(cue.sfx)}`,
          at: cue.at,
          volume: cue.volume,
        }));

        scenes.push({
          captions,
          video: `http://localhost:${this.config.port}/api/tmp/${tempVideoFileName}`,
          sfxUrl: nonContSfxUrl,
          sfxCues: nonContSfxCues,
          animation: scene.animation,
          phoneChat: scene.phoneChat,
          onScreenText: scene.onScreenText,
          audio: {
            url: `http://localhost:${this.config.port}/api/tmp/${tempMp3FileName}`,
            duration: audioLength,
          },
        });

        totalDuration += audioLength;
        index++;
      }
    }

    const selectedMusic = this.findMusic(totalDuration, config.music);
    logger.debug({ selectedMusic }, "Selected music for the video");

    await this.remotion.render(
      {
        music: selectedMusic,
        scenes,
        config: {
          durationMs: totalDuration * 1000,
          paddingBack: config.paddingBack,
          ...{
            captionBackgroundColor: config.captionBackgroundColor,
            captionPosition: config.captionPosition,
            visualMode,
            masterAudioUrl,
          },
          musicVolume: config.musicVolume,
        },
      },
      videoId,
      orientation,
    );
    await this.ffmpeg.normalizeVideoAudio(this.getVideoPath(videoId));

    await fs.writeJson(
      this.getCaptionsPath(videoId),
      { videoId, captions: flatCaptions },
      { spaces: 2 },
    );

    for (const file of tempFiles) {
      fs.removeSync(file);
    }

    return videoId;
  }

  public getVideoPath(videoId: string): string {
    return path.join(this.config.videosDirPath, `${videoId}.mp4`);
  }

  public getCaptionsPath(videoId: string): string {
    return path.join(this.config.videosDirPath, `${videoId}.captions.json`);
  }

  public deleteVideo(videoId: string): void {
    const videoPath = this.getVideoPath(videoId);
    fs.removeSync(videoPath);
    fs.removeSync(this.getCaptionsPath(videoId));
    logger.debug({ videoId }, "Deleted video file");
  }

  public getVideo(videoId: string): Buffer {
    const videoPath = this.getVideoPath(videoId);
    if (!fs.existsSync(videoPath)) {
      throw new Error(`Video ${videoId} not found`);
    }
    return fs.readFileSync(videoPath);
  }

  private findMusic(videoDuration: number, tag?: MusicMoodEnum): MusicForVideo {
    const musicFiles = this.musicManager.musicList().filter((music) => {
      if (tag) {
        return music.mood === tag;
      }
      return true;
    });
    return musicFiles[Math.floor(Math.random() * musicFiles.length)];
  }

  public ListAvailableMusicTags(): MusicTag[] {
    const tags = new Set<MusicTag>();
    this.musicManager.musicList().forEach((music) => {
      tags.add(music.mood as MusicTag);
    });
    return Array.from(tags.values());
  }

  public listAllVideos(): { id: string; status: VideoStatus }[] {
    const videos: { id: string; status: VideoStatus }[] = [];

    // Check if videos directory exists
    if (!fs.existsSync(this.config.videosDirPath)) {
      return videos;
    }

    // Read all files in the videos directory
    const files = fs.readdirSync(this.config.videosDirPath);

    // Filter for MP4 files and extract video IDs
    for (const file of files) {
      if (file.endsWith(".mp4")) {
        const videoId = file.replace(".mp4", "");

        let status: VideoStatus = "ready";
        const inQueue = this.queue.find((item) => item.id === videoId);
        if (inQueue) {
          status = "processing";
        }

        videos.push({ id: videoId, status });
      }
    }

    // Add videos that are in the queue but not yet rendered
    for (const queueItem of this.queue) {
      const existingVideo = videos.find((v) => v.id === queueItem.id);
      if (!existingVideo) {
        videos.push({ id: queueItem.id, status: "processing" });
      }
    }

    return videos;
  }

  public ListAvailableVoices(): string[] {
    return this.kokoro.listAvailableVoices();
  }
}
