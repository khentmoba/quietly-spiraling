import type { Caption } from "../../types/shorts";

export type Viseme = "closed" | "narrow" | "mid" | "wide" | "round";

export type SpeechActingState = {
  isSpeaking: boolean;
  wordIndex: number;
  phraseIndex: number;
  wordProgress: number;
  wordPop: number;
  viseme: Viseme;
  mouthOpen: number;
  headTiltOffset: number;
  headNodOffset: number;
  bodyLeanOffset: number;
  leftArmX: number;
  leftArmY: number;
  rightArmX: number;
  rightArmY: number;
  browLift: number;
  eyeShiftX: number;
};

const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

const smoothstep = (value: number) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

const seeded = (index: number, salt: number): number => {
  const x = Math.sin((index + 1) * 127.1 + salt * 311.7) * 43758.5453123;
  return (x - Math.floor(x)) * 2 - 1;
};

const visemeForWord = (word: string, progress: number): { viseme: Viseme; open: number } => {
  const letters = word.toLowerCase().replace(/[^a-z]/g, "");
  if (!letters) return { viseme: "mid", open: 0.45 };
  const charIdx = Math.min(
    letters.length - 1,
    Math.floor(clamp(progress, 0, 0.999) * letters.length),
  );
  const ch = letters[charIdx];
  if (ch === "m" || ch === "b" || ch === "p") {
    return { viseme: "closed", open: 0.08 };
  }
  if (ch === "o" || ch === "u" || ch === "w") {
    return { viseme: "round", open: 0.82 };
  }
  if (ch === "a" || ch === "y") {
    return { viseme: "wide", open: 0.95 };
  }
  if (ch === "e" || ch === "i") {
    return { viseme: "narrow", open: 0.62 };
  }
  return { viseme: "mid", open: 0.48 };
};

const phrasePoseTarget = (phraseIdx: number, sceneIndex: number) => {
  const base = phraseIdx + sceneIndex * 13;
  return {
    headTilt: seeded(base, 1) * 7.5,
    headNod: seeded(base, 2) * 5.5,
    bodyLean: seeded(base, 3) * 4.5,
    leftArmX: seeded(base, 4) * 26,
    leftArmY: -Math.abs(seeded(base, 5)) * 34,
    rightArmX: seeded(base, 6) * 26,
    rightArmY: -Math.abs(seeded(base, 7)) * 34,
    browLift: Math.max(0, seeded(base, 8)) * 5,
    eyeShiftX: seeded(base, 9) * 5.5,
  };
};

export function getSpeechActingState(
  captions: Caption[] | undefined,
  timeSec: number,
  sceneIndex: number,
): SpeechActingState {
  const nowMs = timeSec * 1000;
  const list = captions ?? [];

  let activeIdx = -1;
  let lastIdx = -1;
  for (let i = 0; i < list.length; i++) {
    const cap = list[i];
    if (nowMs >= cap.startMs - 30 && nowMs <= cap.endMs + 30) {
      activeIdx = i;
      lastIdx = i;
      break;
    }
    if (nowMs > cap.endMs) {
      lastIdx = i;
    }
  }

  const isSpeaking = list.length === 0 ? true : activeIdx >= 0;
  const wordIndex =
    list.length === 0 ? Math.floor(timeSec * 2.6) : Math.max(0, lastIdx);
  const phraseIndex = Math.floor(wordIndex / 3);

  let wordProgress = 0;
  let wordPop = 0;
  let viseme: Viseme = "closed";
  let mouthOpen = 0;

  if (list.length === 0) {
    wordProgress = (timeSec * 2.6) % 1;
    wordPop = Math.exp(-wordProgress * 4.5);
    const synthWords = ["what", "brain", "stop", "look", "wait", "real"];
    const v = visemeForWord(
      synthWords[(wordIndex + sceneIndex) % synthWords.length],
      wordProgress,
    );
    viseme = v.viseme;
    mouthOpen = v.open;
  } else if (activeIdx >= 0) {
    const cap = list[activeIdx];
    const dur = Math.max(80, cap.endMs - cap.startMs);
    wordProgress = clamp((nowMs - cap.startMs) / dur, 0, 1);
    wordPop = Math.exp(-wordProgress * 5.2);
    const v = visemeForWord(cap.text, wordProgress);
    viseme = v.viseme;
    mouthOpen = v.open;
  }

  const phraseStartIdx = phraseIndex * 3;
  const phraseStartMs =
    list.length > 0 && list[phraseStartIdx]
      ? list[phraseStartIdx].startMs
      : phraseIndex * 1150;
  const phraseElapsedSec = Math.max(0, (nowMs - phraseStartMs) / 1000);
  const blend = smoothstep(phraseElapsedSec / 0.28);

  const prevTarget = phrasePoseTarget(Math.max(0, phraseIndex - 1), sceneIndex);
  const currTarget = phrasePoseTarget(phraseIndex, sceneIndex);
  const mix = (a: number, b: number) => a + (b - a) * blend;

  const emphasis = isSpeaking ? 0.72 + wordPop * 0.45 : 0.28;

  return {
    isSpeaking,
    wordIndex,
    phraseIndex,
    wordProgress,
    wordPop,
    viseme,
    mouthOpen,
    headTiltOffset: mix(prevTarget.headTilt, currTarget.headTilt) * emphasis,
    headNodOffset: mix(prevTarget.headNod, currTarget.headNod) * emphasis,
    bodyLeanOffset: mix(prevTarget.bodyLean, currTarget.bodyLean) * emphasis,
    leftArmX: mix(prevTarget.leftArmX, currTarget.leftArmX) * emphasis,
    leftArmY: mix(prevTarget.leftArmY, currTarget.leftArmY) * emphasis,
    rightArmX: mix(prevTarget.rightArmX, currTarget.rightArmX) * emphasis,
    rightArmY: mix(prevTarget.rightArmY, currTarget.rightArmY) * emphasis,
    browLift: mix(prevTarget.browLift, currTarget.browLift) * (isSpeaking ? 1 : 0.2),
    eyeShiftX: mix(prevTarget.eyeShiftX, currTarget.eyeShiftX),
  };
}
