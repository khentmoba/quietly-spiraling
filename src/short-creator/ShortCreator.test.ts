process.env.LOG_LEVEL = "debug";

import os from "os";
import path from "path";
import { test, expect, vi, afterAll } from "vitest";
import fs from "fs-extra";

import { ShortCreator } from "./ShortCreator";
import { Kokoro } from "./libraries/Kokoro";
import { Remotion } from "./libraries/Remotion";
import { Whisper } from "./libraries/Whisper";
import { FFMpeg } from "./libraries/FFmpeg";
import { PexelsAPI } from "./libraries/Pexels";
import { Config } from "../config";
import { MusicManager } from "./music";

// Run against a throwaway data dir instead of the user's ~/.ai-agents-az-video-generator.
const testDataDir = path.join(
  os.tmpdir(),
  `short-video-maker-test-${process.pid}-${Date.now()}`,
);
process.env.DATA_DIR_PATH = testDataDir;

afterAll(() => {
  fs.removeSync(testDataDir);
});

// Mock fluent-ffmpeg
vi.mock("fluent-ffmpeg", () => {
  const mockOn = vi.fn().mockReturnThis();
  const mockSave = vi.fn().mockReturnThis();
  const mockPipe = vi.fn().mockReturnThis();

  const ffmpegMock = Object.assign(
    vi.fn(() => ({
      input: vi.fn().mockReturnThis(),
      audioCodec: vi.fn().mockReturnThis(),
      audioBitrate: vi.fn().mockReturnThis(),
      audioChannels: vi.fn().mockReturnThis(),
      audioFrequency: vi.fn().mockReturnThis(),
      toFormat: vi.fn().mockReturnThis(),
      on: mockOn,
      save: mockSave,
      pipe: mockPipe,
    })),
    { setFfmpegPath: vi.fn() },
  );

  return { default: ffmpegMock };
});

// mock kokoro-js
vi.mock("kokoro-js", () => {
  return {
    KokoroTTS: {
      from_pretrained: vi.fn().mockResolvedValue({
        generate: vi.fn().mockResolvedValue({
          toWav: vi.fn().mockReturnValue(new ArrayBuffer(8)),
          audio: new ArrayBuffer(8),
          sampling_rate: 44100,
        }),
      }),
    },
  };
});

// mock remotion
vi.mock("@remotion/bundler", () => {
  return {
    bundle: vi.fn().mockResolvedValue("mocked-bundled-url"),
  };
});
vi.mock("@remotion/renderer", () => {
  return {
    renderMedia: vi.fn().mockResolvedValue(undefined),
    selectComposition: vi.fn().mockResolvedValue({
      width: 1080,
      height: 1920,
      fps: 30,
      durationInFrames: 300,
    }),
    ensureBrowser: vi.fn().mockResolvedValue(undefined),
  };
});

// mock whisper
vi.mock("@remotion/install-whisper-cpp", () => {
  return {
    downloadWhisperModel: vi.fn().mockResolvedValue(undefined),
    installWhisperCpp: vi.fn().mockResolvedValue(undefined),
    transcribe: vi.fn().mockResolvedValue({
      transcription: [
        {
          text: "This is a mock transcription.",
          offsets: { from: 0, to: 2000 },
          tokens: [
            { text: "This", timestamp: { from: 0, to: 500 } },
            { text: " is", timestamp: { from: 500, to: 800 } },
            { text: " a", timestamp: { from: 800, to: 1000 } },
            { text: " mock", timestamp: { from: 1000, to: 1500 } },
            { text: " transcription.", timestamp: { from: 1500, to: 2000 } },
          ],
        },
      ],
    }),
  };
});

async function waitForStatus(
  shortCreator: ShortCreator,
  videoId: string,
  status: string,
  timeoutMs = 5000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (shortCreator.status(videoId) === status) {
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

test("queues a render and reports the video as ready", async () => {
  const kokoro = await Kokoro.init("fp16");
  // The queue status transition is what this test covers; real WAV synthesis is
  // exercised by the render pipeline, not here.
  vi.spyOn(kokoro, "generate").mockResolvedValue({
    audio: new ArrayBuffer(0),
    audioLength: 2,
  });
  const ffmpeg = await FFMpeg.init();

  vi.spyOn(ffmpeg, "saveNormalizedAudio").mockResolvedValue("mocked-path.wav");
  vi.spyOn(ffmpeg, "saveToMp3").mockResolvedValue("mocked-path.mp3");
  vi.spyOn(ffmpeg, "normalizeVideoAudio").mockResolvedValue("mocked-path.mp4");

  const pexelsAPI = new PexelsAPI("mock-api-key");
  vi.spyOn(pexelsAPI, "findVideo").mockResolvedValue({
    id: "mock-video-id-1",
    url: "https://example.com/mock-video-1.mp4",
    width: 1080,
    height: 1920,
  });

  const config = new Config();
  expect(config.videosDirPath.startsWith(testDataDir)).toBe(true);
  const remotion = await Remotion.init(config);

  // control the render promise resolution
  let resolveRenderPromise!: () => void;
  const renderPromiseMock: Promise<void> = new Promise((resolve) => {
    resolveRenderPromise = resolve;
  });
  const renderSpy = vi
    .spyOn(remotion, "render")
    .mockReturnValue(renderPromiseMock);

  const whisper = await Whisper.init(config);

  vi.spyOn(whisper, "CreateCaption").mockResolvedValue([
    { text: "This", startMs: 0, endMs: 500 },
    { text: " is", startMs: 500, endMs: 800 },
    { text: " a", startMs: 800, endMs: 1000 },
    { text: " mock", startMs: 1000, endMs: 1500 },
    { text: " transcription.", startMs: 1500, endMs: 2000 },
  ]);

  const musicManager = new MusicManager(config);

  const shortCreator = new ShortCreator(
    config,
    remotion,
    kokoro,
    whisper,
    ffmpeg,
    pexelsAPI,
    musicManager,
  );

  const videoId = shortCreator.addToQueue(
    [
      {
        text: "test",
        searchTerms: ["test"],
      },
    ],
    // Stickman is a continuous mode: no B-roll download, so the queue reaches
    // remotion.render with every external service mocked.
    { visualMode: "stickman" },
  );

  // list videos while the video is being processed
  let videos = shortCreator.listAllVideos();
  expect(videos.find((v) => v.id === videoId)?.status).toBe("processing");

  // create the video file on the file system and check the status again
  fs.writeFileSync(shortCreator.getVideoPath(videoId), "mock video content");
  videos = shortCreator.listAllVideos();
  expect(videos.find((v) => v.id === videoId)?.status).toBe("processing");

  // resolve the render promise to simulate the video being processed, and check the status again
  resolveRenderPromise();
  await waitForStatus(shortCreator, videoId, "ready");
  videos = shortCreator.listAllVideos();
  expect(videos.find((v) => v.id === videoId)?.status).toBe("ready");

  // check the status of the video directly
  expect(shortCreator.status(videoId)).toBe("ready");
  // The queue really reached the render step instead of failing earlier.
  expect(renderSpy).toHaveBeenCalledTimes(1);

  // Whisper words land in a sidecar so verify_reel.py can diff captions vs script.
  const captionsPath = shortCreator.getCaptionsPath(videoId);
  expect(fs.existsSync(captionsPath)).toBe(true);
  const sidecar = fs.readJsonSync(captionsPath);
  expect(sidecar.captions).toHaveLength(5);
  expect(sidecar.captions[0].text.trim()).toBe("This");
});
