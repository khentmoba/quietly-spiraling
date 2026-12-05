import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, "..");

const VALID_VOICES = new Set([
  "af_heart",
  "af_alloy",
  "af_aoede",
  "af_bella",
  "af_jessica",
  "af_kore",
  "af_nicole",
  "af_nova",
  "af_river",
  "af_sarah",
  "af_sky",
  "am_adam",
  "am_echo",
  "am_eric",
  "am_fenrir",
  "am_liam",
  "am_michael",
  "am_onyx",
  "am_puck",
  "am_santa",
  "bf_emma",
  "bf_isabella",
  "bm_george",
  "bm_lewis",
  "bf_alice",
  "bf_lily",
  "bm_daniel",
  "bm_fable",
  "en-US-AndrewNeural",
  "en-US-AvaNeural",
  "en-US-AndrewMultilingualNeural",
  "en-US-BrianMultilingualNeural",
  "en-US-AvaMultilingualNeural",
  "en-US-EmmaMultilingualNeural",
  "en-US-AriaNeural",
  "en-US-GuyNeural",
  "en-GB-RyanNeural",
  "en-GB-SoniaNeural",
  "chatterbox",
  "chatterbox_calm",
  "chatterbox_expressive",
]);

const VALID_MUSIC = new Set([
  "sad",
  "melancholic",
  "happy",
  "euphoric/high",
  "excited",
  "chill",
  "uneasy",
  "angry",
  "dark",
  "hopeful",
  "contemplative",
  "funny/quirky",
]);

const VALID_POSITIONS = new Set(["top", "center", "bottom"]);
const VALID_VOLUMES = new Set(["muted", "low", "medium", "high"]);
const VALID_ORIENTATIONS = new Set(["portrait", "landscape"]);
const VALID_VISUAL_MODES = new Set([
  "broll",
  "stickman",
  "paint",
  "lowpoly3d",
  "cutout",
  "aivideo",
]);

function readJsonFile(filePath) {
  const content = fs.readFileSync(filePath, "utf-8").replace(/^\uFEFF/, "");
  return JSON.parse(content);
}

const STICKMAN_ENUMS = readJsonFile(
  path.join(REPO_ROOT, "src", "types", "stickman-enums.json"),
);
const VALID_STICKMAN_POSES = new Set(STICKMAN_ENUMS.poses);
const VALID_STICKMAN_PROPS = new Set(STICKMAN_ENUMS.props);
const VALID_STICKMAN_ACTIONS = new Set(STICKMAN_ENUMS.actions);
const VALID_STICKMAN_SETTINGS = new Set(STICKMAN_ENUMS.settings);
const VALID_STICKMAN_FACING = new Set(STICKMAN_ENUMS.facings);
const VALID_STICKMAN_VARIANTS = new Set(STICKMAN_ENUMS.variants);

function parseArgs(argv) {
  const parsed = {
    file: path.join(REPO_ROOT, "batches", "example-psychology.json"),
    outputDir: path.join(REPO_ROOT, "output"),
    dryRun: false,
    force: false,
    keepServer: false,
    pollIntervalMs: 3000,
    timeoutMs: 900000,
  };

  for (let index = 0; index < argv.length; index++) {
    const token = argv[index];
    if (token === "--file" && argv[index + 1]) {
      parsed.file = path.resolve(argv[++index]);
    } else if (token === "--output-dir" && argv[index + 1]) {
      parsed.outputDir = path.resolve(argv[++index]);
    } else if (token === "--dry-run") {
      parsed.dryRun = true;
    } else if (token === "--force") {
      parsed.force = true;
    } else if (token === "--keep-server") {
      parsed.keepServer = true;
    } else if (token === "--poll-ms" && argv[index + 1]) {
      parsed.pollIntervalMs = Number(argv[++index]);
    } else if (token === "--timeout-ms" && argv[index + 1]) {
      parsed.timeoutMs = Number(argv[++index]);
    } else if (token === "--help" || token === "-h") {
      console.log(
        "Usage: node scripts/automate-shorts.mjs --file <batch.json> [--output-dir <dir>] [--dry-run] [--force] [--keep-server]",
      );
      process.exit(0);
    }
  }
  return parsed;
}

function slugify(value) {
  return (
    String(value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || "short"
  );
}

function loadHistory(historyPath) {
  if (!fs.existsSync(historyPath)) {
    return { items: [] };
  }
  return readJsonFile(historyPath);
}

function saveHistory(historyPath, history) {
  fs.mkdirSync(path.dirname(historyPath), { recursive: true });
  fs.writeFileSync(
    historyPath,
    JSON.stringify(history, null, 2) + "\n",
    "utf-8",
  );
}

function validateBatchItem(item, itemIndex) {
  const errors = [];
  if (!item || typeof item !== "object") {
    return [`Item #${itemIndex + 1} must be an object`];
  }
  const visualMode = item.visualMode || item.config?.visualMode || "broll";
  if (!VALID_VISUAL_MODES.has(visualMode)) {
    errors.push(`Item #${itemIndex + 1}: invalid visualMode '${visualMode}'`);
  }
  if (!item.title || typeof item.title !== "string") {
    errors.push(`Item #${itemIndex + 1}: missing string 'title'`);
  }
  if (!Array.isArray(item.scenes) || item.scenes.length === 0) {
    errors.push(`Item #${itemIndex + 1}: 'scenes' must be a non-empty array`);
  } else {
    item.scenes.forEach((scene, sceneIndex) => {
      if (!scene.text || typeof scene.text !== "string") {
        errors.push(
          `Item #${itemIndex + 1} scene #${sceneIndex + 1}: missing 'text'`,
        );
      }
      if (
        visualMode === "broll" &&
        (!Array.isArray(scene.searchTerms) || scene.searchTerms.length < 2)
      ) {
        errors.push(
          `Item #${itemIndex + 1} scene #${sceneIndex + 1}: 'searchTerms' must have at least 2 terms`,
        );
      }
      if (scene.animation) {
        if (
          scene.animation.pose &&
          !VALID_STICKMAN_POSES.has(scene.animation.pose)
        ) {
          errors.push(
            `Item #${itemIndex + 1} scene #${sceneIndex + 1}: invalid animation.pose '${scene.animation.pose}'`,
          );
        }
        if (
          scene.animation.prop &&
          !VALID_STICKMAN_PROPS.has(scene.animation.prop)
        ) {
          errors.push(
            `Item #${itemIndex + 1} scene #${sceneIndex + 1}: invalid animation.prop '${scene.animation.prop}'`,
          );
        }
        if (
          scene.animation.action &&
          !VALID_STICKMAN_ACTIONS.has(scene.animation.action)
        ) {
          errors.push(
            `Item #${itemIndex + 1} scene #${sceneIndex + 1}: invalid animation.action '${scene.animation.action}'`,
          );
        }
        if (
          scene.animation.setting &&
          !VALID_STICKMAN_SETTINGS.has(scene.animation.setting)
        ) {
          errors.push(
            `Item #${itemIndex + 1} scene #${sceneIndex + 1}: invalid animation.setting '${scene.animation.setting}'`,
          );
        }
        if (
          scene.animation.facing &&
          !VALID_STICKMAN_FACING.has(scene.animation.facing)
        ) {
          errors.push(
            `Item #${itemIndex + 1} scene #${sceneIndex + 1}: invalid animation.facing '${scene.animation.facing}'`,
          );
        }
        if (scene.animation.partner) {
          const partner = scene.animation.partner;
          if (partner.pose && !VALID_STICKMAN_POSES.has(partner.pose)) {
            errors.push(
              `Item #${itemIndex + 1} scene #${sceneIndex + 1}: invalid animation.partner.pose '${partner.pose}'`,
            );
          }
          if (partner.prop && !VALID_STICKMAN_PROPS.has(partner.prop)) {
            errors.push(
              `Item #${itemIndex + 1} scene #${sceneIndex + 1}: invalid animation.partner.prop '${partner.prop}'`,
            );
          }
          if (partner.facing && !VALID_STICKMAN_FACING.has(partner.facing)) {
            errors.push(
              `Item #${itemIndex + 1} scene #${sceneIndex + 1}: invalid animation.partner.facing '${partner.facing}'`,
            );
          }
          if (
            partner.variant &&
            !VALID_STICKMAN_VARIANTS.has(partner.variant)
          ) {
            errors.push(
              `Item #${itemIndex + 1} scene #${sceneIndex + 1}: invalid animation.partner.variant '${partner.variant}'`,
            );
          }
        }
        if (scene.animation.beats) {
          if (
            !Array.isArray(scene.animation.beats) ||
            scene.animation.beats.length > 8
          ) {
            errors.push(
              `Item #${itemIndex + 1} scene #${sceneIndex + 1}: animation.beats must be an array of at most 8 beats`,
            );
          } else {
            scene.animation.beats.forEach((beat, beatIndex) => {
              if (typeof beat?.at !== "number" || beat.at < 0 || beat.at > 1) {
                errors.push(
                  `Item #${itemIndex + 1} scene #${sceneIndex + 1} beat #${beatIndex + 1}: 'at' must be between 0 and 1`,
                );
              }
              if (beat?.pose && !VALID_STICKMAN_POSES.has(beat.pose)) {
                errors.push(
                  `Item #${itemIndex + 1} scene #${sceneIndex + 1} beat #${beatIndex + 1}: invalid pose '${beat.pose}'`,
                );
              }
              if (beat?.prop && !VALID_STICKMAN_PROPS.has(beat.prop)) {
                errors.push(
                  `Item #${itemIndex + 1} scene #${sceneIndex + 1} beat #${beatIndex + 1}: invalid prop '${beat.prop}'`,
                );
              }
              if (beat?.facing && !VALID_STICKMAN_FACING.has(beat.facing)) {
                errors.push(
                  `Item #${itemIndex + 1} scene #${sceneIndex + 1} beat #${beatIndex + 1}: invalid facing '${beat.facing}'`,
                );
              }
            });
          }
        }
      }
    });
  }

  const config = item.config || {};
  if (config.voice && !VALID_VOICES.has(config.voice)) {
    errors.push(`Item #${itemIndex + 1}: invalid voice '${config.voice}'`);
  }
  if (
    config.voiceSpeed !== undefined &&
    (typeof config.voiceSpeed !== "number" ||
      config.voiceSpeed < 0.7 ||
      config.voiceSpeed > 1.4)
  ) {
    errors.push(
      `Item #${itemIndex + 1}: voiceSpeed must be a number between 0.7 and 1.4`,
    );
  }
  if (config.music && !VALID_MUSIC.has(config.music)) {
    errors.push(`Item #${itemIndex + 1}: invalid music mood '${config.music}'`);
  }
  if (config.captionPosition && !VALID_POSITIONS.has(config.captionPosition)) {
    errors.push(
      `Item #${itemIndex + 1}: invalid captionPosition '${config.captionPosition}'`,
    );
  }
  if (config.musicVolume && !VALID_VOLUMES.has(config.musicVolume)) {
    errors.push(
      `Item #${itemIndex + 1}: invalid musicVolume '${config.musicVolume}'`,
    );
  }
  if (config.orientation && !VALID_ORIENTATIONS.has(config.orientation)) {
    errors.push(
      `Item #${itemIndex + 1}: invalid orientation '${config.orientation}'`,
    );
  }
  if (config.visualMode && !VALID_VISUAL_MODES.has(config.visualMode)) {
    errors.push(
      `Item #${itemIndex + 1}: invalid config.visualMode '${config.visualMode}'`,
    );
  }

  return errors;
}

function countWords(value) {
  return String(value || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean).length;
}

function lintBatchItem(item, itemIndex) {
  const warnings = [];
  const label = `Item #${itemIndex + 1}`;
  const visualMode = item.visualMode || item.config?.visualMode || "broll";
  const hookOptions = Array.isArray(item.hookOptions) ? item.hookOptions : [];
  if (hookOptions.length < 2) {
    warnings.push(`${label}: add 2-3 'hookOptions' from named hook families`);
  }
  if (!item.selectedHook || typeof item.selectedHook !== "string") {
    warnings.push(`${label}: missing 'selectedHook'`);
  }

  if (Array.isArray(item.scenes)) {
    if (item.scenes.length < 4) {
      warnings.push(
        `${label}: only ${item.scenes.length} scene(s); retention gate recommends 4-6`,
      );
    }
    if (item.scenes.length > 6) {
      warnings.push(
        `${label}: ${item.scenes.length} scenes; retention gate recommends 4-6`,
      );
    }

    const firstText = item.scenes[0]?.text || "";
    const firstWords = countWords(firstText);
    if (firstWords > 14) {
      warnings.push(
        `${label}: hook is ${firstWords} words; keep it at 14 or fewer`,
      );
    }
    if (
      /^(hey guys|hi guys|in this video|welcome back)/i.test(firstText.trim())
    ) {
      warnings.push(`${label}: hook opens with throat-clearing filler`);
    }

    const totalWords = item.scenes.reduce(
      (sum, scene) => sum + countWords(scene.text),
      0,
    );
    if (totalWords > 120) {
      warnings.push(
        `${label}: ${totalWords} spoken words; keep the total at 120 or fewer`,
      );
    }

    item.scenes.forEach((scene, sceneIndex) => {
      if (!scene.onScreenText || typeof scene.onScreenText !== "string") {
        warnings.push(
          `${label} scene #${sceneIndex + 1}: missing 'onScreenText'`,
        );
      }
      if (
        visualMode === "stickman" &&
        !scene.phoneChat &&
        (!scene.animation || typeof scene.animation !== "object")
      ) {
        warnings.push(
          `${label} scene #${sceneIndex + 1}: add an 'animation' pose/prop for stickman mode`,
        );
      }
      if (
        visualMode === "stickman" &&
        scene.animation &&
        !scene.animation.action
      ) {
        warnings.push(
          `${label} scene #${sceneIndex + 1}: add 'animation.action' so the figure acts instead of holding one pose`,
        );
      }
      if (
        visualMode === "stickman" &&
        typeof scene.onScreenText === "string" &&
        scene.onScreenText.length > 52
      ) {
        warnings.push(
          `${label} scene #${sceneIndex + 1}: onScreenText is over 52 characters`,
        );
      }
    });
  }

  return warnings;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function isServerHealthy(baseUrl) {
  try {
    const response = await fetch(`${baseUrl}/api/voices`);
    return response.ok;
  } catch {
    return false;
  }
}

async function ensureServer(baseUrl) {
  if (await isServerHealthy(baseUrl)) {
    return { child: null, startedByScript: false };
  }

  const distEntry = path.join(REPO_ROOT, "dist", "index.js");
  if (!fs.existsSync(distEntry)) {
    throw new Error("dist/index.js not found. Run 'pnpm run build' first.");
  }

  const dataDir = process.env.DATA_DIR_PATH
    ? path.resolve(REPO_ROOT, process.env.DATA_DIR_PATH)
    : path.join(REPO_ROOT, "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const logPath = path.join(dataDir, "server.log");
  const logStream = fs.openSync(logPath, "a");

  console.log(
    `Starting local short-video-maker server (logs -> ${logPath})...`,
  );
  const child = spawn(process.execPath, [distEntry], {
    cwd: REPO_ROOT,
    env: process.env,
    stdio: ["ignore", logStream, logStream],
    windowsHide: true,
  });

  const deadline = Date.now() + 600000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(
        `Server exited early with code ${child.exitCode}. Inspect ${logPath} for details.`,
      );
    }
    if (await isServerHealthy(baseUrl)) {
      console.log(`Server ready at ${baseUrl}`);
      return { child, startedByScript: true };
    }
    await delay(2000);
  }

  child.kill();
  throw new Error(
    `Timed out waiting for server at ${baseUrl}. Inspect ${logPath}.`,
  );
}

async function renderShort(baseUrl, item, pollIntervalMs, timeoutMs) {
  const visualMode = item.visualMode || item.config?.visualMode || "broll";
  const payload = {
    scenes: item.scenes,
    config: {
      orientation: "portrait",
      paddingBack:
        visualMode === "paint" ||
        visualMode === "lowpoly3d" ||
        visualMode === "cutout" ||
        visualMode === "aivideo"
          ? 450
          : visualMode === "stickman"
            ? 550
            : 1200,
      captionPosition: visualMode === "broll" ? "center" : "bottom",
      captionBackgroundColor: "#0f172a",
      voice: visualMode === "broll" ? "am_onyx" : "en-US-AndrewNeural",
      voiceSpeed: 1,
      music:
        visualMode === "paint" || visualMode === "cutout"
          ? "funny/quirky"
          : visualMode === "stickman" || visualMode === "lowpoly3d"
            ? "chill"
            : "contemplative",
      musicVolume: "low",
      ...(item.config || {}),
      visualMode,
    },
  };

  const createResponse = await fetch(`${baseUrl}/api/short-video`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!createResponse.ok) {
    const bodyText = await createResponse.text();
    throw new Error(
      `POST /api/short-video failed (${createResponse.status}): ${bodyText}`,
    );
  }

  const { videoId } = await createResponse.json();
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    await delay(pollIntervalMs);
    const statusResponse = await fetch(
      `${baseUrl}/api/short-video/${videoId}/status`,
    );
    if (!statusResponse.ok) {
      throw new Error(
        `Status check failed (${statusResponse.status}) for ${videoId}`,
      );
    }
    const { status } = await statusResponse.json();
    if (status === "ready") {
      const videoResponse = await fetch(
        `${baseUrl}/api/short-video/${videoId}`,
      );
      if (!videoResponse.ok) {
        throw new Error(
          `Failed to download video ${videoId} (${videoResponse.status})`,
        );
      }
      const videoBuffer = Buffer.from(await videoResponse.arrayBuffer());
      const captions = await fetchCaptions(baseUrl, videoId);
      return { videoId, videoBuffer, payload, captions };
    }
    if (status === "failed") {
      throw new Error(`Render failed for videoId=${videoId}`);
    }
  }

  throw new Error(`Timed out waiting for videoId=${videoId}`);
}

async function fetchCaptions(baseUrl, videoId) {
  try {
    const response = await fetch(
      `${baseUrl}/api/short-video/${videoId}/captions`,
    );
    if (!response.ok) {
      console.warn(`Captions unavailable for ${videoId} (${response.status})`);
      return [];
    }
    const payload = await response.json();
    return Array.isArray(payload?.captions) ? payload.captions : [];
  } catch (error) {
    console.warn(`Captions fetch failed for ${videoId}: ${error.message}`);
    return [];
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(args.file)) {
    throw new Error(`Batch file not found: ${args.file}`);
  }

  const raw = readJsonFile(args.file);
  const items = Array.isArray(raw) ? raw : raw.shorts;
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error(
      "Batch JSON must be an array or an object with a non-empty 'shorts' array.",
    );
  }

  const validationErrors = items.flatMap((item, index) =>
    validateBatchItem(item, index),
  );
  if (validationErrors.length > 0) {
    console.error("Batch validation failed:");
    validationErrors.forEach((error) => console.error(` - ${error}`));
    process.exit(1);
  }

  const retentionWarnings = items.flatMap((item, index) =>
    lintBatchItem(item, index),
  );
  if (retentionWarnings.length > 0) {
    console.warn("Retention warnings:");
    retentionWarnings.forEach((warning) => console.warn(` - ${warning}`));
  }

  fs.mkdirSync(args.outputDir, { recursive: true });
  const historyPath = path.join(args.outputDir, "history.json");
  const history = loadHistory(historyPath);
  const seenKeys = new Set(history.items.map((entry) => entry.topicKey));

  const queue = items.filter((item) => {
    const topicKey = item.topicKey || slugify(item.title);
    if (!args.force && seenKeys.has(topicKey)) {
      console.log(
        `Skipping already-rendered topicKey='${topicKey}' (${item.title})`,
      );
      return false;
    }
    return true;
  });

  if (args.dryRun) {
    console.log(
      `Dry run OK: ${items.length} item(s) validated, ${queue.length} queued for render -> ${args.outputDir}`,
    );
    process.exit(0);
  }

  const localBrollDir = process.env.LOCAL_BROLL_DIR
    ? path.resolve(REPO_ROOT, process.env.LOCAL_BROLL_DIR)
    : path.join(REPO_ROOT, "broll");
  const hasLocalBroll =
    fs.existsSync(localBrollDir) &&
    fs
      .readdirSync(localBrollDir)
      .some((fileName) => fileName.toLowerCase().endsWith(".mp4"));

  const needsBroll = queue.some((item) => {
    const visualMode = item.visualMode || item.config?.visualMode || "broll";
    return visualMode === "broll";
  });

  if (
    needsBroll &&
    !process.env.PIXABAY_API_KEY &&
    !process.env.PEXELS_API_KEY &&
    !hasLocalBroll
  ) {
    throw new Error(
      "No video source configured. Set PIXABAY_API_KEY (free instant key at https://pixabay.com/api/docs/), PEXELS_API_KEY, or place .mp4 clips in broll/.",
    );
  }

  if (queue.length === 0) {
    console.log(
      "Nothing new to render. Pass --force to re-render existing topicKeys.",
    );
    process.exit(0);
  }

  const port = process.env.PORT || "3123";
  const baseUrl = `http://localhost:${port}`;
  const { child, startedByScript } = await ensureServer(baseUrl);

  try {
    const dateStamp = new Date().toISOString().slice(0, 10);
    for (const item of queue) {
      const topicKey = item.topicKey || slugify(item.title);
      const slug = slugify(topicKey);
      const visualMode = item.visualMode || item.config?.visualMode || "broll";
      console.log(`Rendering '${item.title}' (${topicKey}) [${visualMode}]...`);
      const { videoId, videoBuffer, payload, captions } = await renderShort(
        baseUrl,
        item,
        args.pollIntervalMs,
        args.timeoutMs,
      );

      const mp4Name = `${dateStamp}_${slug}.mp4`;
      const metaName = `${dateStamp}_${slug}.meta.json`;
      const mp4Path = path.join(args.outputDir, mp4Name);
      const metaPath = path.join(args.outputDir, metaName);

      fs.writeFileSync(mp4Path, videoBuffer);
      const metadata = {
        topicKey,
        title: item.title,
        description: item.description || "",
        tags: item.tags || [],
        niche: item.niche || "",
        visualMode,
        hookOptions: item.hookOptions || [],
        selectedHook: item.selectedHook || "",
        script: item.scenes,
        captions,
        videoId,
        file: mp4Path,
        createdAt: new Date().toISOString(),
        renderPayload: payload,
      };
      fs.writeFileSync(
        metaPath,
        JSON.stringify(metadata, null, 2) + "\n",
        "utf-8",
      );

      const historyEntry = {
        topicKey,
        title: item.title,
        file: mp4Name,
        videoId,
        visualMode,
        createdAt: metadata.createdAt,
      };
      const existingIndex = history.items.findIndex(
        (entry) => entry.topicKey === topicKey,
      );
      if (existingIndex >= 0) {
        history.items[existingIndex] = historyEntry;
      } else {
        history.items.push(historyEntry);
      }
      saveHistory(historyPath, history);
      console.log(`Saved ${mp4Path} and ${metaPath}`);
    }
  } finally {
    if (startedByScript && child && !args.keepServer) {
      child.kill();
    }
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
