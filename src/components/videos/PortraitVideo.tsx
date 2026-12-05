import {
  AbsoluteFill,
  Loop,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
  Audio,
  OffthreadVideo,
} from "remotion";
import { z } from "zod";
import { loadFont } from "@remotion/google-fonts/BarlowCondensed";

import {
  calculateVolume,
  createCaptionPages,
  shortVideoSchema,
} from "../utils";
import { StickmanScene } from "./StickmanScene";
import { PaintExplainerScene } from "./PaintExplainerScene";
import { LowPoly3DScene } from "./LowPoly3DScene";
import { CutoutAnimScene } from "./CutoutAnimScene";
import { PhoneChatInsert } from "./PhoneChatInsert";

const { fontFamily } = loadFont(); // "Barlow Condensed"

export const PortraitVideo: React.FC<z.infer<typeof shortVideoSchema>> = ({
  scenes,
  music,
  config,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const captionBackgroundColor = config.captionBackgroundColor ?? "blue";
  const isPaint = config.visualMode === "paint";
  const isCutout = config.visualMode === "cutout";
  const isLowPoly = config.visualMode === "lowpoly3d";
  const isLightCanvas = isPaint || isCutout;

  const activeStyle = isLowPoly
    ? {
        backgroundColor: "#f59e0b",
        color: "#111827",
        WebkitTextFillColor: "#111827",
        WebkitTextStroke: "0px transparent",
        textShadow: "none",
        padding: "2px 10px",
        marginLeft: "-4px",
        marginRight: "-4px",
        borderRadius: "6px",
      }
    : isLightCanvas
      ? {
          backgroundColor: "#facc15",
          color: "#111111",
          WebkitTextFillColor: "#111111",
          WebkitTextStroke: "0px transparent",
          textShadow: "none",
          padding: "4px 14px",
          marginLeft: "-6px",
          marginRight: "-6px",
          borderRadius: "12px",
        }
      : {
          backgroundColor: captionBackgroundColor,
          padding: "10px",
          marginLeft: "-10px",
          marginRight: "-10px",
          borderRadius: "10px",
        };

  const captionPosition = config.captionPosition ?? "center";
  let captionStyle = {};
  if (isLowPoly) {
    captionStyle = { bottom: 430 };
  } else if (isLightCanvas) {
    captionStyle = { bottom: 320 };
  } else if (config.visualMode === "stickman") {
    captionStyle = { bottom: 300 };
  } else if (captionPosition === "top") {
    captionStyle = { top: 100 };
  } else if (captionPosition === "center") {
    captionStyle = { top: "50%", transform: "translateY(-50%)" };
  } else if (captionPosition === "bottom") {
    captionStyle = { bottom: 100 };
  }

  const [musicVolume, musicMuted] = calculateVolume(config.musicVolume);
  const captionFontSize = isLowPoly
    ? "3.45em"
    : isLightCanvas
      ? "5.4em"
      : config.visualMode === "stickman"
        ? "5.2em"
        : "6em";

  return (
    <AbsoluteFill style={{ backgroundColor: "white" }}>
      <Audio
        loop
        src={music.url}
        startFrom={music.start * fps}
        endAt={music.end * fps}
        volume={() => musicVolume}
        muted={musicMuted}
      />
      {config.masterAudioUrl && <Audio src={config.masterAudioUrl} />}

      {scenes.map((scene, i) => {
        const {
          captions,
          audio,
          video,
          imageUrl,
          sfxUrl,
          sfxCues,
          animation,
          lowpoly,
          cutout,
          phoneChat,
          onScreenText,
        } = scene;
        const sceneLightCanvas =
          isLightCanvas && !(phoneChat && (phoneChat.theme ?? "dark") === "dark");
        const pages = createCaptionPages({
          captions,
          lineMaxLength: isLowPoly ? 22 : isLightCanvas ? 18 : 20,
          lineCount: isLowPoly ? 2 : 1,
          maxDistanceMs: 1000,
        });

        // Calculate the start and end time of the scene
        const startSec = scenes.slice(0, i).reduce((acc, curr) => {
          return acc + curr.audio.duration;
        }, 0);
        const startFrame = Math.round(startSec * fps);
        const endFrame = Math.round((startSec + scene.audio.duration) * fps);
        const durationInFrames = Math.max(1, endFrame - startFrame);
        const sceneFrame = Math.max(0, frame - startFrame);
        const videoScale = interpolate(
          sceneFrame,
          [0, Math.max(1, durationInFrames - 1)],
          [1.02, 1.09],
          { extrapolateRight: "clamp" },
        );
        const videoPanX = interpolate(
          sceneFrame,
          [0, Math.max(1, durationInFrames - 1)],
          i % 2 === 0 ? [-10, 10] : [10, -10],
          { extrapolateRight: "clamp" },
        );
        const isAiVideo = config.visualMode === "aivideo";
        const sceneDurationSec = Math.max(0.5, scene.audio.duration);
        const aiPlaybackRate = isAiVideo
          ? Math.min(1, Math.max(0.7, 4.5 / sceneDurationSec))
          : 1;

        return (
          <Sequence
            from={startFrame}
            durationInFrames={durationInFrames}
            key={`scene-${i}`}
          >
            {phoneChat ? (
              <PhoneChatInsert
                direction={phoneChat}
                onScreenText={onScreenText}
                durationInFrames={durationInFrames}
              />
            ) : isLowPoly ? (
              <LowPoly3DScene
                direction={lowpoly}
                captions={captions}
                sceneIndex={i}
                durationInFrames={durationInFrames}
              />
            ) : isCutout ? (
              <CutoutAnimScene
                direction={cutout}
                captions={captions}
                onScreenText={onScreenText}
                sceneIndex={i}
                durationInFrames={durationInFrames}
              />
            ) : isPaint || imageUrl ? (
              <PaintExplainerScene
                imageUrl={imageUrl}
                captions={captions}
                onScreenText={onScreenText}
                sceneIndex={i}
                durationInFrames={durationInFrames}
              />
            ) : config.visualMode === "stickman" || animation ? (
              <StickmanScene
                animation={animation}
                captions={captions}
                onScreenText={onScreenText}
                sceneIndex={i}
                sceneCount={scenes.length}
                durationInFrames={durationInFrames}
              />
            ) : (
              <Loop durationInFrames={durationInFrames}>
                <OffthreadVideo
                  src={video}
                  muted
                  playbackRate={aiPlaybackRate}
                  style={{
                    width: "100%",
                    height: "100%",
                    objectFit: "cover",
                    transform: `translateX(${videoPanX}px) scale(${videoScale})`,
                  }}
                />
              </Loop>
            )}
            {!config.masterAudioUrl && audio.url && <Audio src={audio.url} />}
            {sfxUrl && <Audio src={sfxUrl} volume={0.18} />}
            {(sfxCues ?? []).map((cue, cueIdx) => {
              const cueFrame = Math.min(
                Math.max(0, durationInFrames - 1),
                Math.max(0, Math.round(cue.at * durationInFrames)),
              );
              return (
                <Sequence
                  key={`scene-${i}-sfx-${cueIdx}`}
                  from={cueFrame}
                  durationInFrames={Math.max(1, durationInFrames - cueFrame)}
                >
                  <Audio
                    src={cue.sfxUrl}
                    volume={() => cue.volume ?? 0.24}
                  />
                </Sequence>
              );
            })}
            {pages.map((page, j) => {
              const pageStart = Math.round((page.startMs / 1000) * fps);
              const pageEnd = Math.max(
                pageStart + 1,
                Math.round((page.endMs / 1000) * fps),
              );
              return (
                <Sequence
                  key={`scene-${i}-page-${j}`}
                  from={pageStart}
                  durationInFrames={pageEnd - pageStart}
                >
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      width: "100%",
                      ...captionStyle,
                    }}
                  >
                    {page.lines.map((line, k) => {
                      return (
                        <p
                          style={{
                            fontSize: captionFontSize,
                            fontFamily: fontFamily,
                            fontWeight: "black",
                            fontStyle: isLowPoly ? "italic" : "normal",
                            color: sceneLightCanvas ? "#111111" : "white",
                            WebkitTextStroke: sceneLightCanvas
                              ? "0px transparent"
                              : isLowPoly
                                ? "1px rgba(0,0,0,0.75)"
                                : "2px black",
                            WebkitTextFillColor: sceneLightCanvas
                              ? "#111111"
                              : "white",
                            textShadow: sceneLightCanvas
                              ? "0px 2px 0px rgba(255,255,255,0.9)"
                              : isLowPoly
                                ? "0px 3px 10px rgba(0,0,0,0.95)"
                                : "0px 0px 10px black",
                            textAlign: "center",
                            width: "100%",
                            // uppercase
                            textTransform: "uppercase",
                          }}
                          key={`scene-${i}-page-${j}-line-${k}`}
                        >
                          {line.texts.map((text, l) => {
                            const active =
                              frame >=
                                startFrame + (text.startMs / 1000) * fps &&
                              frame <= startFrame + (text.endMs / 1000) * fps;
                            return (
                              <>
                                <span
                                  style={{
                                    fontWeight: "bold",
                                    ...(active ? activeStyle : {}),
                                  }}
                                  key={`scene-${i}-page-${j}-line-${k}-text-${l}`}
                                >
                                  {text.text}
                                </span>
                                {l < line.texts.length - 1 ? " " : ""}
                              </>
                            );
                          })}
                        </p>
                      );
                    })}
                  </div>
                </Sequence>
              );
            })}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};
