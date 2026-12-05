import { KokoroTTS, TextSplitterStream } from "kokoro-js";
import {
  VoiceEnum,
  type kokoroModelPrecision,
  type Voices,
} from "../../types/shorts";
import { KOKORO_MODEL, logger } from "../../config";

export class Kokoro {
  constructor(private tts: KokoroTTS) {}

  async generate(
    text: string,
    voice: Voices,
    speed = 1,
  ): Promise<{
    audio: ArrayBuffer;
    audioLength: number;
  }> {
    const splitter = new TextSplitterStream();
    const stream = this.tts.stream(splitter, {
      voice: voice as NonNullable<Parameters<KokoroTTS["stream"]>[1]>["voice"],
      speed,
    });
    splitter.push(text);
    splitter.close();

    const output = [];
    for await (const audio of stream) {
      output.push(audio);
    }

    const audioBuffers: ArrayBuffer[] = [];
    let audioLength = 0;
    for (const audio of output) {
      audioBuffers.push(Kokoro.trimSilence(audio.audio.toWav()));
      audioLength += audio.audio.audio.length / audio.audio.sampling_rate;
    }

    const mergedAudioBuffer = Kokoro.trimSilence(
      Kokoro.concatWavBuffers(audioBuffers),
    );
    audioLength = Kokoro.wavDuration(mergedAudioBuffer);
    logger.debug(
      { text, voice, speed, audioLength },
      "Audio generated with Kokoro",
    );

    return {
      audio: mergedAudioBuffer,
      audioLength: audioLength,
    };
  }

  static concatWavBuffers(buffers: ArrayBuffer[]): ArrayBuffer {
    const header = Buffer.from(buffers[0].slice(0, 44));
    let totalDataLength = 0;

    const dataParts = buffers.map((buf) => {
      const b = Buffer.from(buf);
      const data = b.slice(44);
      totalDataLength += data.length;
      return data;
    });

    header.writeUInt32LE(36 + totalDataLength, 4);
    header.writeUInt32LE(totalDataLength, 40);

    return Buffer.concat([header, ...dataParts]);
  }

  static trimSilence(
    buffer: ArrayBuffer,
    threshold = 0.008,
    paddingSeconds = 0.14,
  ): ArrayBuffer {
    const source = Buffer.from(buffer);
    if (source.length <= 44) return buffer;

    const audioFormat = source.readUInt16LE(20);
    const channels = source.readUInt16LE(22);
    const sampleRate = source.readUInt32LE(24);
    const bitsPerSample = source.readUInt16LE(34);
    const bytesPerSample = bitsPerSample / 8;
    if (
      channels < 1 ||
      sampleRate < 1 ||
      (audioFormat !== 1 && audioFormat !== 3) ||
      (bitsPerSample !== 16 && bitsPerSample !== 32)
    ) {
      return buffer;
    }

    const frameSize = channels * bytesPerSample;
    const data = source.subarray(44);
    const frameCount = Math.floor(data.length / frameSize);
    if (frameCount === 0) return buffer;

    const peakAt = (frame: number) => {
      let peak = 0;
      for (let channel = 0; channel < channels; channel++) {
        const offset = frame * frameSize + channel * bytesPerSample;
        const sample =
          audioFormat === 3 && bitsPerSample === 32
            ? Math.abs(data.readFloatLE(offset))
            : bitsPerSample === 32
              ? Math.abs(data.readInt32LE(offset)) / 2147483648
              : Math.abs(data.readInt16LE(offset)) / 32768;
        peak = Math.max(peak, sample);
      }
      return peak;
    };

    let first = 0;
    while (first < frameCount && peakAt(first) < threshold) first++;
    let last = frameCount - 1;
    while (last > first && peakAt(last) < threshold) last--;
    if (first > last) return buffer;

    const paddingFrames = Math.floor(sampleRate * paddingSeconds);
    first = Math.max(0, first - paddingFrames);
    last = Math.min(frameCount - 1, last + paddingFrames);

    const trimmedData = data.subarray(
      first * frameSize,
      (last + 1) * frameSize,
    );
    const header = Buffer.from(source.subarray(0, 44));
    header.writeUInt32LE(36 + trimmedData.length, 4);
    header.writeUInt32LE(trimmedData.length, 40);
    return Buffer.concat([header, trimmedData]);
  }

  static wavDuration(buffer: ArrayBuffer): number {
    const source = Buffer.from(buffer);
    if (source.length <= 44) return 0;
    const channels = source.readUInt16LE(22);
    const sampleRate = source.readUInt32LE(24);
    const bitsPerSample = source.readUInt16LE(34);
    const bytesPerFrame = channels * (bitsPerSample / 8);
    if (channels < 1 || sampleRate < 1 || bytesPerFrame < 1) return 0;
    return (source.length - 44) / bytesPerFrame / sampleRate;
  }

  static async init(dtype: kokoroModelPrecision): Promise<Kokoro> {
    const tts = await KokoroTTS.from_pretrained(KOKORO_MODEL, {
      dtype,
      device: "cpu", // only "cpu" is supported in node
    });

    return new Kokoro(tts);
  }

  listAvailableVoices(): Voices[] {
    const voices = Object.values(VoiceEnum) as Voices[];
    return voices;
  }
}
