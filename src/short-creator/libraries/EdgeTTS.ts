import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { Kokoro } from "./Kokoro";
import { FFMpeg } from "./FFmpeg";
import { logger } from "../../config";

export const EDGE_VOICES = new Set<string>([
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
]);

export type VoiceDelivery = "hook" | "serious" | "punch" | "warm" | "neutral";

const DELIVERY_PROSODY: Record<
  VoiceDelivery,
  { rateDelta: number; pitchHz: number }
> = {
  hook: { rateDelta: 5, pitchHz: 5 },
  punch: { rateDelta: 3, pitchHz: 3 },
  serious: { rateDelta: -4, pitchHz: -5 },
  warm: { rateDelta: -2, pitchHz: 1 },
  neutral: { rateDelta: 0, pitchHz: 0 },
};

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export class EdgeTTS {
  constructor(private ffmpeg: FFMpeg) {}

  static isEdgeVoice(voice: string): boolean {
    return EDGE_VOICES.has(voice);
  }

  async generate(
    text: string,
    voice: string,
    speed = 1,
    delivery: VoiceDelivery = "neutral",
  ): Promise<{
    audio: ArrayBuffer;
    audioLength: number;
  }> {
    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(
        voice,
        OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3,
      );
      const prosody = DELIVERY_PROSODY[delivery] ?? DELIVERY_PROSODY.neutral;
      const ratePct = Math.round((speed - 1) * 100) + prosody.rateDelta;
      const rate = `${ratePct >= 0 ? "+" : ""}${ratePct}%`;
      const pitch = `${prosody.pitchHz >= 0 ? "+" : ""}${prosody.pitchHz}Hz`;
      const { audioStream } = tts.toStream(escapeXml(text), { rate, pitch });

      const chunks: Buffer[] = [];
      for await (const chunk of audioStream) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      const mp3Buffer = Buffer.concat(chunks);
      const wavBuffer = await this.ffmpeg.decodeToWav(
        mp3Buffer.buffer.slice(
          mp3Buffer.byteOffset,
          mp3Buffer.byteOffset + mp3Buffer.byteLength,
        ),
      );
      const trimmedAudio = Kokoro.trimSilence(wavBuffer, 0.008, 0.14);
      const audioLength = Kokoro.wavDuration(trimmedAudio);
      logger.debug(
        { text, voice, speed, audioLength },
        "Audio generated with EdgeTTS",
      );
      return {
        audio: trimmedAudio,
        audioLength,
      };
    } finally {
      tts.close();
    }
  }
}
