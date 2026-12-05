/* eslint-disable @remotion/deterministic-randomness */
import fs from "fs-extra";
import path from "path";

import { logger } from "../../logger";
import { OrientationEnum, type Video } from "../../types/shorts";
import { PexelsAPI } from "./Pexels";

const jokerTerms: string[] = ["nature", "city", "ocean", "space", "night"];
const durationBufferSeconds = 2;
const defaultTimeoutMs = 8000;
const blockedPixabayTags = [
  "green screen",
  "greenscreen",
  "chroma key",
  "chromakey",
  "greenbox",
  "alpha channel",
  "cartoon",
  "animation",
  "animated",
  "clipart",
  "clip art",
  "illustration",
  "screensaver",
  "wallpaper",
  "3d render",
  "3d animation",
  "3d",
  "particles",
  "abstract",
  "vj loop",
  "motion background",
  "visual loop",
  "template",
  "mockup",
];

type PixabayStream = {
  url: string;
  width: number;
  height: number;
  size: number;
};

type PixabayHit = {
  id: number;
  duration: number;
  tags: string;
  videos: {
    large?: PixabayStream;
    medium?: PixabayStream;
    small?: PixabayStream;
    tiny?: PixabayStream;
  };
};

function pickPixabayStream(hit: PixabayHit): PixabayStream | null {
  for (const stream of [
    hit.videos.large,
    hit.videos.medium,
    hit.videos.small,
  ]) {
    if (stream && stream.url && stream.width > 0 && stream.height > 0) {
      return stream;
    }
  }
  return null;
}

export class VideoProvider {
  private pexelsApi: PexelsAPI | null;

  constructor(
    private pixabayApiKey: string,
    pexelsApiKey: string,
    private localBrollDirPath: string,
  ) {
    this.pexelsApi = pexelsApiKey ? new PexelsAPI(pexelsApiKey) : null;
  }

  private async findInPixabay(
    searchTerms: string[],
    minDurationSeconds: number,
    excludeIds: string[],
    orientation: OrientationEnum,
    timeout: number,
  ): Promise<Video> {
    const shuffledSearchTerms = [...searchTerms].sort(() => Math.random() - 0.5);
    const shuffledJokerTerms = [...jokerTerms].sort(() => Math.random() - 0.5);
    const searchTokens = searchTerms
      .flatMap((term) => term.toLowerCase().split(/\s+/))
      .filter((token) => token.length > 2);

    for (const searchTerm of [...shuffledSearchTerms, ...shuffledJokerTerms]) {
      try {
        const queryUrl = `https://pixabay.com/api/videos/?key=${encodeURIComponent(this.pixabayApiKey)}&q=${encodeURIComponent(searchTerm)}&per_page=30&safesearch=true`;
        const response = await fetch(queryUrl, {
          method: "GET",
          signal: AbortSignal.timeout(timeout),
        });
        if (!response.ok) {
          throw new Error(`Pixabay API error: ${response.status} ${response.statusText}`);
        }
        const data = (await response.json()) as { hits?: PixabayHit[] };
        const hits = data.hits || [];

        const candidates: {
          video: Video;
          matchesOrientation: boolean;
          score: number;
        }[] = [];
        for (const hit of hits) {
          const videoId = `pixabay:${hit.id}`;
          if (excludeIds.includes(videoId)) {
            continue;
          }
          if (hit.duration < minDurationSeconds + durationBufferSeconds) {
            continue;
          }
          const normalizedTags = ` ${hit.tags.toLowerCase()} `;
          if (
            blockedPixabayTags.some((blocked) =>
              normalizedTags.includes(blocked),
            )
          ) {
            continue;
          }
          const stream = pickPixabayStream(hit);
          if (!stream) {
            continue;
          }
          const isPortrait = stream.height >= stream.width;
          const matchesOrientation =
            orientation === OrientationEnum.portrait ? isPortrait : !isPortrait;
          const relevance = searchTokens.reduce(
            (total, token) => total + (normalizedTags.includes(token) ? 1 : 0),
            0,
          );
          const aiPenalty = normalizedTags.includes("ai generated") ? 1 : 0;
          const resolutionBonus = stream.width >= 1280 ? 1 : 0;
          candidates.push({
            matchesOrientation,
            score:
              (matchesOrientation ? 2 : 0) +
              relevance * 3 +
              resolutionBonus -
              aiPenalty,
            video: {
              id: videoId,
              url: stream.url,
              width: stream.width,
              height: stream.height,
            },
          });
        }

        const preferred = candidates.filter((entry) => entry.matchesOrientation);
        const pool = preferred.length > 0 ? preferred : candidates;
        if (pool.length > 0) {
          const topMatches = [...pool]
            .sort((a, b) => b.score - a.score)
            .slice(0, 3);
          const picked =
            topMatches[Math.floor(Math.random() * topMatches.length)].video;
          logger.debug({ searchTerm, video: picked }, "Found video from Pixabay API");
          return picked;
        }
      } catch (error: unknown) {
        logger.warn({ searchTerm, error }, "Pixabay search failed for term");
      }
    }

    throw new Error("No videos found in Pixabay API");
  }

  private findInLocalBroll(
    searchTerms: string[],
    excludeIds: string[],
  ): Video | null {
    if (!this.localBrollDirPath || !fs.existsSync(this.localBrollDirPath)) {
      return null;
    }
    const files = fs
      .readdirSync(this.localBrollDirPath)
      .filter((fileName) => fileName.toLowerCase().endsWith(".mp4"));
    if (files.length === 0) {
      return null;
    }

    const tokens = searchTerms
      .flatMap((term) => term.toLowerCase().split(/\s+/))
      .filter((token) => token.length > 2);

    const available = files.filter(
      (fileName) => !excludeIds.includes(`local:${fileName}`),
    );
    const pool = available.length > 0 ? available : files;

    const scored = pool.map((fileName) => {
      const lowerName = fileName.toLowerCase();
      const score = tokens.reduce(
        (total, token) => total + (lowerName.includes(token) ? 1 : 0),
        0,
      );
      return { fileName, score };
    });

    const bestScore = Math.max(...scored.map((entry) => entry.score));
    const topMatches = scored.filter((entry) => entry.score === bestScore);
    const chosen = topMatches[Math.floor(Math.random() * topMatches.length)];
    const fullPath = path.join(this.localBrollDirPath, chosen.fileName);

    logger.debug({ fullPath, searchTerms }, "Selected local B-roll video");
    return {
      id: `local:${chosen.fileName}`,
      url: `local://${fullPath}`,
      width: 1080,
      height: 1920,
    };
  }

  async findVideo(
    searchTerms: string[],
    minDurationSeconds: number,
    excludeIds: string[] = [],
    orientation: OrientationEnum = OrientationEnum.portrait,
    timeout: number = defaultTimeoutMs,
  ): Promise<Video> {
    if (this.pixabayApiKey) {
      try {
        return await this.findInPixabay(
          searchTerms,
          minDurationSeconds,
          excludeIds,
          orientation,
          timeout,
        );
      } catch (error: unknown) {
        logger.warn({ error }, "Pixabay provider failed, trying next provider");
      }
    }

    if (this.pexelsApi) {
      try {
        return await this.pexelsApi.findVideo(
          searchTerms,
          minDurationSeconds,
          excludeIds,
          orientation,
          timeout,
        );
      } catch (error: unknown) {
        logger.warn({ error }, "Pexels provider failed, trying local B-roll");
      }
    }

    const localVideo = this.findInLocalBroll(searchTerms, excludeIds);
    if (localVideo) {
      return localVideo;
    }

    throw new Error(
      "No video source succeeded. Set PIXABAY_API_KEY (free at https://pixabay.com/api/docs/), PEXELS_API_KEY, or add .mp4 clips to broll/.",
    );
  }
}
