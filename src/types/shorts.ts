import z from "zod";
import {
  STICKMAN_ACTIONS,
  STICKMAN_CAMERAS,
  STICKMAN_FACINGS,
  STICKMAN_MOTIONS,
  STICKMAN_POSES,
  STICKMAN_PROPS,
  STICKMAN_SETTINGS,
  STICKMAN_VARIANTS,
} from "./stickman-enums.generated";

export enum MusicMoodEnum {
  sad = "sad",
  melancholic = "melancholic",
  happy = "happy",
  euphoric = "euphoric/high",
  excited = "excited",
  chill = "chill",
  uneasy = "uneasy",
  angry = "angry",
  dark = "dark",
  hopeful = "hopeful",
  contemplative = "contemplative",
  funny = "funny/quirky",
}

export enum CaptionPositionEnum {
  top = "top",
  center = "center",
  bottom = "bottom",
}

export const StickmanPoseEnum = z.enum(STICKMAN_POSES);

export const StickmanPropEnum = z.enum(STICKMAN_PROPS);

export const StickmanActionEnum = z.enum(STICKMAN_ACTIONS);

export const StickmanSettingEnum = z.enum(STICKMAN_SETTINGS);

export const StickmanFacingEnum = z.enum(STICKMAN_FACINGS);

export const StickmanCameraEnum = z.enum(STICKMAN_CAMERAS);

export const StickmanMotionEnum = z.enum(STICKMAN_MOTIONS);

export const StickmanVariantEnum = z.enum(STICKMAN_VARIANTS);

export const stickmanBeatSchema = z.object({
  at: z.number().min(0).max(1),
  pose: StickmanPoseEnum.optional(),
  prop: StickmanPropEnum.optional(),
  characterX: z.number().min(0).max(1).optional(),
  facing: StickmanFacingEnum.optional(),
  camera: StickmanCameraEnum.optional(),
});

export const stickmanPartnerSchema = z.object({
  pose: StickmanPoseEnum.optional(),
  prop: StickmanPropEnum.optional(),
  accent: z.string().optional(),
  characterX: z.number().min(0).max(1).optional(),
  facing: StickmanFacingEnum.optional(),
  variant: StickmanVariantEnum.optional(),
  label: z.string().max(24).optional(),
});

export const stickmanAnimationSchema = z.object({
  pose: StickmanPoseEnum.optional(),
  prop: StickmanPropEnum.optional(),
  accent: z.string().optional(),
  characterX: z.number().min(0).max(1).optional(),
  motion: StickmanMotionEnum.optional(),
  action: StickmanActionEnum.optional(),
  setting: StickmanSettingEnum.optional(),
  facing: StickmanFacingEnum.optional(),
  camera: StickmanCameraEnum.optional(),
  partner: stickmanPartnerSchema.optional(),
  beats: z.array(stickmanBeatSchema).max(8).optional(),
});

export type StickmanAnimation = z.infer<typeof stickmanAnimationSchema>;

export const phoneChatMessageSchema = z.object({
  side: z.enum(["sent", "received"]),
  text: z.string(),
  at: z.number().min(0).max(1).optional(),
  status: z.string().optional(),
  reaction: z.string().optional(),
});

export const phoneDraftSchema = z.object({
  text: z.string(),
  at: z.number().min(0).max(1),
  eraseAt: z.number().min(0).max(1).optional(),
});

export const phoneChatSchema = z.object({
  contactName: z.string().default("Alex"),
  subtitle: z.string().optional(),
  timeLabel: z.string().optional(),
  messages: z.array(phoneChatMessageSchema).max(6),
  typingDots: z
    .object({
      startAt: z.number().min(0).max(1),
      endAt: z.number().min(0).max(1),
      vanishFlash: z.boolean().optional(),
    })
    .optional(),
  draftText: z.string().optional(),
  draftAt: z.number().min(0).max(1).optional(),
  draftEraseAt: z.number().min(0).max(1).optional(),
  drafts: z.array(phoneDraftSchema).max(4).optional(),
  theme: z.enum(["dark", "light"]).optional(),
  punchZoomAt: z.number().min(0).max(1).optional(),
});
export type PhoneChatDirection = z.infer<typeof phoneChatSchema>;

export const sfxCueInputSchema = z.object({
  sfx: z.string(),
  at: z.number().min(0).max(1),
  volume: z.number().min(0).max(1).optional(),
});
export type SfxCueInput = z.infer<typeof sfxCueInputSchema>;

export const sfxCueResolvedSchema = z.object({
  sfxUrl: z.string(),
  at: z.number().min(0).max(1),
  volume: z.number().min(0).max(1).optional(),
});
export type SfxCueResolved = z.infer<typeof sfxCueResolvedSchema>;

export const lowPolyCharacterSchema = z.object({
  expr: z
    .enum([
      "angry",
      "annoyed",
      "worried",
      "confused",
      "smug",
      "shocked",
      "sleeping",
      "neutral",
    ])
    .optional(),
  pose: z
    .enum([
      "crossed",
      "gesture",
      "rest",
      "shrug",
      "hands_up",
      "sleeping",
      "phone",
      "phone_lookup",
    ])
    .optional(),
  lookAt: z.enum(["left", "right", "camera", "down", "up"]).optional(),
  talking: z.boolean().optional(),
});

export const lowPolyBeatSchema = z.object({
  at: z.number().min(0).max(1),
  camera: z.enum(["wide", "mid_wide", "close_right", "close_left"]).optional(),
  left: lowPolyCharacterSchema.optional(),
  right: lowPolyCharacterSchema.optional(),
});

export const lowPoly3DSchema = z.object({
  camera: z.enum(["wide", "mid_wide", "close_right", "close_left"]).optional(),
  left: lowPolyCharacterSchema.optional(),
  right: lowPolyCharacterSchema.optional(),
  beats: z.array(lowPolyBeatSchema).max(6).optional(),
});
export type LowPoly3DDirection = z.infer<typeof lowPoly3DSchema>;

export const cutoutBeatSchema = z.object({
  at: z.number().min(0).max(1),
  expr: z.enum(["talking", "panic", "shocked", "angry", "smug"]).optional(),
  pose: z
    .enum([
      "explain",
      "point",
      "panic",
      "crossed",
      "phone",
      "phone_lookup",
      "think",
      "facepalm",
      "shrug",
    ])
    .optional(),
  prop: z
    .enum(["none", "clock", "trophy", "phone", "brain", "heart", "speech"])
    .optional(),
  accentColor: z.string().optional(),
});

export const cutoutDirectionSchema = z.object({
  expr: z.enum(["talking", "panic", "shocked", "angry", "smug"]).optional(),
  pose: z
    .enum([
      "explain",
      "point",
      "panic",
      "crossed",
      "phone",
      "phone_lookup",
      "think",
      "facepalm",
      "shrug",
    ])
    .optional(),
  prop: z
    .enum(["none", "clock", "trophy", "phone", "brain", "heart", "speech"])
    .optional(),
  bgColor: z.string().optional(),
  accentColor: z.string().optional(),
  beats: z.array(cutoutBeatSchema).max(6).optional(),
});
export type CutoutDirection = z.infer<typeof cutoutDirectionSchema>;

export type Scene = {
  captions: Caption[];
  video: string;
  imageUrl?: string;
  sfxUrl?: string;
  sfxCues?: SfxCueResolved[];
  animation?: StickmanAnimation;
  lowpoly?: LowPoly3DDirection;
  cutout?: CutoutDirection;
  phoneChat?: PhoneChatDirection;
  onScreenText?: string;
  audio: {
    url: string;
    duration: number;
  };
};

export const sceneInput = z.object({
  text: z.string().describe("Text to be spoken in the video"),
  searchTerms: z
    .array(z.string())
    .default([])
    .describe(
      "Search term for video, 1 word, and at least 2-3 search terms should be provided for each scene. Make sure to match the overall context with the word - regardless what the video search result would be.",
    ),
  onScreenText: z
    .string()
    .optional()
    .describe("Short text to display for muted viewing"),
  animation: stickmanAnimationSchema
    .optional()
    .describe("Stick-figure animation direction for stickman visual mode"),
  lowpoly: lowPoly3DSchema
    .optional()
    .describe("3D camera and character acting direction for lowpoly3d mode"),
  cutout: cutoutDirectionSchema
    .optional()
    .describe("2D cutout character acting direction for cutout mode"),
  phoneChat: phoneChatSchema
    .optional()
    .describe("Full-frame animated phone/chat UI insert for texting scenes"),
  imagePrompt: z
    .string()
    .optional()
    .describe("Illustration prompt for paint visual mode"),
  imagePath: z
    .string()
    .optional()
    .describe("Optional local image file path for paint visual mode"),
  videoPrompt: z
    .string()
    .optional()
    .describe("Video generation prompt for aivideo visual mode"),
  videoPath: z
    .string()
    .optional()
    .describe("Optional local video clip path for aivideo visual mode"),
  sfx: z
    .string()
    .optional()
    .describe("Optional SFX file name in static/sfx for scene cut"),
  sfxCues: z
    .array(sfxCueInputSchema)
    .max(6)
    .optional()
    .describe("Optional timed SFX cues within the scene (normalized at 0..1)"),
  delivery: z
    .enum(["hook", "serious", "punch", "warm", "neutral"])
    .optional()
    .describe("Vocal delivery inflection for the scene"),
});
export type SceneInput = z.infer<typeof sceneInput>;

export enum VoiceEnum {
  af_heart = "af_heart",
  af_alloy = "af_alloy",
  af_aoede = "af_aoede",
  af_bella = "af_bella",
  af_jessica = "af_jessica",
  af_kore = "af_kore",
  af_nicole = "af_nicole",
  af_nova = "af_nova",
  af_river = "af_river",
  af_sarah = "af_sarah",
  af_sky = "af_sky",
  am_adam = "am_adam",
  am_echo = "am_echo",
  am_eric = "am_eric",
  am_fenrir = "am_fenrir",
  am_liam = "am_liam",
  am_michael = "am_michael",
  am_onyx = "am_onyx",
  am_puck = "am_puck",
  am_santa = "am_santa",
  bf_emma = "bf_emma",
  bf_isabella = "bf_isabella",
  bm_george = "bm_george",
  bm_lewis = "bm_lewis",
  bf_alice = "bf_alice",
  bf_lily = "bf_lily",
  bm_daniel = "bm_daniel",
  bm_fable = "bm_fable",
  en_US_AndrewNeural = "en-US-AndrewNeural",
  en_US_AvaNeural = "en-US-AvaNeural",
  en_US_AndrewMultilingualNeural = "en-US-AndrewMultilingualNeural",
  en_US_BrianMultilingualNeural = "en-US-BrianMultilingualNeural",
  en_US_AvaMultilingualNeural = "en-US-AvaMultilingualNeural",
  en_US_EmmaMultilingualNeural = "en-US-EmmaMultilingualNeural",
  en_US_AriaNeural = "en-US-AriaNeural",
  en_US_GuyNeural = "en-US-GuyNeural",
  en_GB_RyanNeural = "en-GB-RyanNeural",
  en_GB_SoniaNeural = "en-GB-SoniaNeural",
  chatterbox = "chatterbox",
  chatterbox_calm = "chatterbox_calm",
  chatterbox_expressive = "chatterbox_expressive",
}

export enum OrientationEnum {
  landscape = "landscape",
  portrait = "portrait",
}

export enum MusicVolumeEnum {
  muted = "muted",
  low = "low",
  medium = "medium",
  high = "high",
}

export const renderConfig = z.object({
  paddingBack: z
    .number()
    .optional()
    .describe(
      "For how long the video should be playing after the speech is done, in milliseconds. 1500 is a good value.",
    ),
  music: z
    .nativeEnum(MusicMoodEnum)
    .optional()
    .describe("Music tag to be used to find the right music for the video"),
  captionPosition: z
    .nativeEnum(CaptionPositionEnum)
    .optional()
    .describe("Position of the caption in the video"),
  captionBackgroundColor: z
    .string()
    .optional()
    .describe(
      "Background color of the caption, a valid css color, default is blue",
    ),
  voice: z
    .nativeEnum(VoiceEnum)
    .optional()
    .describe("Voice to be used for the speech, default is af_heart"),
  voiceSpeed: z
    .number()
    .min(0.7)
    .max(1.4)
    .optional()
    .describe("Kokoro speech speed multiplier, default is 1"),
  orientation: z
    .nativeEnum(OrientationEnum)
    .optional()
    .describe("Orientation of the video, default is portrait"),
  musicVolume: z
    .nativeEnum(MusicVolumeEnum)
    .optional()
    .describe("Volume of the music, default is high"),
  visualMode: z
    .enum(["broll", "stickman", "paint", "lowpoly3d", "cutout", "aivideo"])
    .optional()
    .describe(
      "Visual source: broll, stickman, paint, lowpoly3d, cutout, or aivideo",
    ),
  audioPath: z
    .string()
    .optional()
    .describe("Optional local voiceover audio file path to use instead of TTS"),
  voicePromptPath: z
    .string()
    .optional()
    .describe("Optional 5-15s reference audio clip for Chatterbox zero-shot voice cloning"),
});
export type RenderConfig = z.infer<typeof renderConfig>;

export type Voices = `${VoiceEnum}`;

export type Video = {
  id: string;
  url: string;
  width: number;
  height: number;
};
export type Caption = {
  text: string;
  startMs: number;
  endMs: number;
};

export type CaptionLine = {
  texts: Caption[];
};
export type CaptionPage = {
  startMs: number;
  endMs: number;
  lines: CaptionLine[];
};

export const createShortInput = z.object({
  scenes: z.array(sceneInput).describe("Each scene to be created"),
  config: renderConfig.describe("Configuration for rendering the video"),
});
export type CreateShortInput = z.infer<typeof createShortInput>;

export type VideoStatus = "processing" | "ready" | "failed";

export type Music = {
  file: string;
  start: number;
  end: number;
  mood: string;
};
export type MusicForVideo = Music & {
  url: string;
};

export type MusicTag = `${MusicMoodEnum}`;

export type kokoroModelPrecision = "fp32" | "fp16" | "q8" | "q4" | "q4f16";

export type whisperModels =
  | "tiny"
  | "tiny.en"
  | "base"
  | "base.en"
  | "small"
  | "small.en"
  | "medium"
  | "medium.en"
  | "large-v1"
  | "large-v2"
  | "large-v3"
  | "large-v3-turbo";
