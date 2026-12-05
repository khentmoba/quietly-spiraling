import React, { useEffect, useRef } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import type { Caption, LowPoly3DDirection } from "../../types/shorts";
import { getSpeechActingState, type SpeechActingState } from "./actingMotion";

type CharacterRig = {
  root: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  leftEye: THREE.Mesh;
  rightEye: THREE.Mesh;
  leftBrow: THREE.Mesh;
  rightBrow: THREE.Mesh;
  mouth: THREE.Mesh;
  leftShoulder: THREE.Group;
  leftForearm: THREE.Group;
  rightShoulder: THREE.Group;
  rightForearm: THREE.Group;
  phone: THREE.Group;
};

function makeFlatMat(
  color: number,
  roughness = 0.82,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness: 0.04,
    flatShading: true,
  });
}

function buildCharacter(opts: {
  shirtColor: number;
  skinColor?: number;
  hasHair?: boolean;
  hairColor?: number;
  hasGlasses?: boolean;
  hasBeanie?: boolean;
  beanieColor?: number;
}): CharacterRig {
  const skinMat = makeFlatMat(opts.skinColor ?? 0xf3be95, 0.78);
  const shirtMat = makeFlatMat(opts.shirtColor, 0.85);
  const darkMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.4,
    metalness: 0.05,
  });

  const root = new THREE.Group();
  const torso = new THREE.Group();
  root.add(torso);

  const chest = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.5, 0.92, 7),
    shirtMat,
  );
  chest.position.y = 0.45;
  chest.scale.set(1.18, 1, 0.78);
  chest.castShadow = true;
  chest.receiveShadow = true;
  torso.add(chest);

  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15, 0.17, 0.24, 6),
    skinMat,
  );
  neck.position.y = 0.96;
  neck.castShadow = true;
  torso.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 1.46, 0.02);
  torso.add(head);

  const skull = new THREE.Mesh(new THREE.IcosahedronGeometry(0.5, 1), skinMat);
  skull.scale.set(0.98, 1.04, 0.96);
  skull.castShadow = true;
  skull.receiveShadow = true;
  head.add(skull);

  const earGeo = new THREE.IcosahedronGeometry(0.11, 0);
  const leftEar = new THREE.Mesh(earGeo, skinMat);
  leftEar.position.set(-0.47, -0.02, -0.02);
  leftEar.scale.set(0.6, 1.1, 0.8);
  head.add(leftEar);
  const rightEar = leftEar.clone();
  rightEar.position.x = 0.47;
  head.add(rightEar);

  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 5), skinMat);
  nose.position.set(0, -0.04, 0.48);
  nose.rotation.x = Math.PI * 0.42;
  head.add(nose);

  const eyeGeo = new THREE.SphereGeometry(0.055, 8, 8);
  const leftEye = new THREE.Mesh(eyeGeo, darkMat);
  leftEye.position.set(-0.17, 0.04, 0.44);
  leftEye.scale.set(0.95, 1.15, 0.7);
  head.add(leftEye);

  const rightEye = new THREE.Mesh(eyeGeo, darkMat);
  rightEye.position.set(0.17, 0.04, 0.44);
  rightEye.scale.set(0.95, 1.15, 0.7);
  head.add(rightEye);

  const browGeo = new THREE.BoxGeometry(0.17, 0.045, 0.05);
  const leftBrow = new THREE.Mesh(browGeo, darkMat);
  leftBrow.position.set(-0.17, 0.17, 0.45);
  head.add(leftBrow);

  const rightBrow = new THREE.Mesh(browGeo, darkMat);
  rightBrow.position.set(0.17, 0.17, 0.45);
  head.add(rightBrow);

  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.04, 0.04),
    darkMat,
  );
  mouth.position.set(0, -0.19, 0.45);
  head.add(mouth);

  if (opts.hasHair) {
    const hairMat = makeFlatMat(opts.hairColor ?? 0x1e293b, 0.85);
    const topHair = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.44, 0),
      hairMat,
    );
    topHair.position.set(0, 0.34, -0.04);
    topHair.scale.set(1.22, 0.72, 1.15);
    topHair.castShadow = true;
    head.add(topHair);

    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 5), hairMat);
    tuft.position.set(0.14, 0.56, 0.16);
    tuft.rotation.z = -0.35;
    tuft.rotation.x = 0.2;
    head.add(tuft);

    const tuft2 = new THREE.Mesh(
      new THREE.ConeGeometry(0.15, 0.28, 5),
      hairMat,
    );
    tuft2.position.set(-0.14, 0.54, 0.12);
    tuft2.rotation.z = 0.28;
    head.add(tuft2);
  }

  if (opts.hasBeanie) {
    const beanieMat = makeFlatMat(opts.beanieColor ?? 0xe11d48, 0.88);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.54, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55),
      beanieMat,
    );
    dome.position.set(0, 0.08, -0.02);
    dome.rotation.x = -0.15;
    dome.castShadow = true;
    head.add(dome);

    const cuff = new THREE.Mesh(
      new THREE.TorusGeometry(0.5, 0.085, 6, 10),
      beanieMat,
    );
    cuff.position.set(0, 0.18, -0.01);
    cuff.rotation.x = Math.PI / 2 - 0.15;
    cuff.castShadow = true;
    head.add(cuff);

    const pom = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.13, 0),
      beanieMat,
    );
    pom.position.set(0, 0.64, -0.1);
    head.add(pom);
  }

  if (opts.hasGlasses) {
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.3,
      metalness: 0.4,
    });
    const rimGeo = new THREE.TorusGeometry(0.125, 0.022, 6, 10);
    const leftRim = new THREE.Mesh(rimGeo, frameMat);
    leftRim.position.set(-0.17, 0.04, 0.47);
    head.add(leftRim);
    const rightRim = new THREE.Mesh(rimGeo, frameMat);
    rightRim.position.set(0.17, 0.04, 0.47);
    head.add(rightRim);
    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 0.024, 0.024),
      frameMat,
    );
    bridge.position.set(0, 0.05, 0.47);
    head.add(bridge);
  }

  const buildArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.52, 0.76, 0.02);
    torso.add(shoulder);

    const sleeve = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.16, 0.32, 6),
      shirtMat,
    );
    sleeve.position.y = -0.14;
    sleeve.castShadow = true;
    shoulder.add(sleeve);

    const upperArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.11, 0.34, 6),
      skinMat,
    );
    upperArm.position.y = -0.36;
    upperArm.castShadow = true;
    shoulder.add(upperArm);

    const forearm = new THREE.Group();
    forearm.position.set(0, -0.5, 0);
    shoulder.add(forearm);

    const lowerArm = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.095, 0.42, 6),
      skinMat,
    );
    lowerArm.position.y = -0.18;
    lowerArm.castShadow = true;
    forearm.add(lowerArm);

    const hand = new THREE.Mesh(
      new THREE.IcosahedronGeometry(0.13, 0),
      skinMat,
    );
    hand.position.y = -0.42;
    hand.scale.set(1.1, 0.72, 1.25);
    hand.castShadow = true;
    forearm.add(hand);

    return { shoulder, forearm };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  const phone = new THREE.Group();
  phone.position.set(-0.04, -0.46, 0.14);
  phone.rotation.set(-0.65, 0.18, 0.05);
  const phoneBody = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.42, 0.035),
    makeFlatMat(0x0f172a, 0.45),
  );
  phone.add(phoneBody);
  const phoneScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 0.36),
    new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x38bdf8,
      emissiveIntensity: 1.35,
      roughness: 0.2,
    }),
  );
  phoneScreen.position.z = 0.02;
  phone.add(phoneScreen);
  const phoneGlow = new THREE.PointLight(0x38bdf8, 1.4, 2.2);
  phoneGlow.position.set(0, 0.05, 0.25);
  phone.add(phoneGlow);
  phone.visible = false;
  rightArm.forearm.add(phone);

  return {
    root,
    torso,
    head,
    leftEye,
    rightEye,
    leftBrow,
    rightBrow,
    mouth,
    leftShoulder: leftArm.shoulder,
    leftForearm: leftArm.forearm,
    rightShoulder: rightArm.shoulder,
    rightForearm: rightArm.forearm,
    phone,
  };
}

function buildLivingRoom(): THREE.Group {
  const group = new THREE.Group();

  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 12),
    makeFlatMat(0x2d4a4d, 0.92),
  );
  wall.position.set(0, 3.6, -2.0);
  wall.receiveShadow = true;
  group.add(wall);

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 16),
    makeFlatMat(0x8c6d53, 0.9),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, -1.1, 2.5);
  floor.receiveShadow = true;
  group.add(floor);

  const frameOuter = new THREE.Mesh(
    new THREE.BoxGeometry(1.6, 1.15, 0.08),
    makeFlatMat(0x1f2937, 0.7),
  );
  frameOuter.position.set(0, 2.75, -1.94);
  group.add(frameOuter);

  const poster = new THREE.Mesh(
    new THREE.PlaneGeometry(1.4, 0.95),
    makeFlatMat(0xf59e0b, 0.85),
  );
  poster.position.set(0, 2.75, -1.89);
  group.add(poster);

  const sofaMat = makeFlatMat(0x374151, 0.88);
  const sofaDarkMat = makeFlatMat(0x27303d, 0.9);
  const woodMat = makeFlatMat(0xa16228, 0.78);

  const sofaBack = new THREE.Mesh(
    new THREE.BoxGeometry(4.5, 1.95, 0.55),
    sofaMat,
  );
  sofaBack.position.set(0, 0.65, -1.55);
  sofaBack.castShadow = true;
  sofaBack.receiveShadow = true;
  group.add(sofaBack);

  const sofaSeat = new THREE.Mesh(
    new THREE.BoxGeometry(4.5, 0.75, 1.9),
    sofaDarkMat,
  );
  sofaSeat.position.set(0, -0.35, -0.65);
  sofaSeat.castShadow = true;
  sofaSeat.receiveShadow = true;
  group.add(sofaSeat);

  const makeArmrest = (x: number) => {
    const arm = new THREE.Mesh(
      new THREE.BoxGeometry(0.48, 1.35, 1.95),
      sofaMat,
    );
    arm.position.set(x, 0.05, -0.62);
    arm.castShadow = true;
    arm.receiveShadow = true;
    return arm;
  };
  group.add(makeArmrest(-2.22));
  group.add(makeArmrest(2.22));

  const pillowMat = makeFlatMat(0xeab308, 0.86);
  const leftPillow = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.68, 0.28),
    pillowMat,
  );
  leftPillow.position.set(-1.72, 0.48, -1.12);
  leftPillow.rotation.set(-0.2, 0.35, 0.14);
  leftPillow.castShadow = true;
  group.add(leftPillow);

  const rightPillow = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.68, 0.28),
    pillowMat,
  );
  rightPillow.position.set(1.72, 0.48, -1.12);
  rightPillow.rotation.set(-0.2, -0.35, -0.14);
  rightPillow.castShadow = true;
  group.add(rightPillow);

  const tableTop = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.18, 1.45),
    woodMat,
  );
  tableTop.position.set(0, -0.22, 1.55);
  tableTop.castShadow = true;
  tableTop.receiveShadow = true;
  group.add(tableTop);

  const legGeo = new THREE.BoxGeometry(0.16, 0.85, 0.16);
  for (const [lx, lz] of [
    [-1.45, 0.95],
    [1.45, 0.95],
    [-1.45, 2.15],
    [1.45, 2.15],
  ]) {
    const leg = new THREE.Mesh(legGeo, woodMat);
    leg.position.set(lx, -0.68, lz);
    group.add(leg);
  }

  const bowl = new THREE.Mesh(
    new THREE.CylinderGeometry(0.38, 0.24, 0.34, 8),
    makeFlatMat(0xdc2626, 0.7),
  );
  bowl.position.set(-0.45, 0.04, 1.48);
  bowl.castShadow = true;
  group.add(bowl);

  const popcorn = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.32, 0),
    makeFlatMat(0xfef08a, 0.9),
  );
  popcorn.position.set(-0.45, 0.24, 1.48);
  popcorn.scale.set(1.05, 0.55, 1.05);
  group.add(popcorn);

  const remote = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.06, 0.48),
    makeFlatMat(0x111827, 0.5),
  );
  remote.position.set(0.58, -0.1, 1.52);
  remote.rotation.y = -0.28;
  group.add(remote);

  return group;
}

function applyCharacterActing(
  rig: CharacterRig,
  side: "left" | "right",
  time: number,
  phase: number,
  progress: number,
  speech: SpeechActingState,
  opts?: {
    expr?: string;
    pose?: string;
    lookAt?: string;
    talking?: boolean;
  },
) {
  const expr = opts?.expr ?? (side === "left" ? "annoyed" : "worried");
  const pose = opts?.pose ?? (side === "left" ? "crossed" : "rest");
  const lookAt = opts?.lookAt ?? (side === "left" ? "right" : "left");
  const talking = Boolean(opts?.talking);
  const isPhonePose = pose === "phone" || pose === "phone_lookup";
  const phoneLookupPhase = pose === "phone_lookup" && progress >= 0.54;
  rig.phone.visible = isPhonePose;

  const breath = Math.sin(time * 1.9 + phase) * 0.014;
  const talkBounce = talking ? speech.wordPop * 0.042 : 0;
  const leanNorm = speech.bodyLeanOffset * 0.015;
  const tiltNorm = speech.headTiltOffset * 0.015;
  const nodNorm = speech.headNodOffset * 0.016;
  rig.torso.position.y = breath + talkBounce;
  rig.torso.rotation.z =
    talking ? leanNorm : -leanNorm * 0.35;
  rig.torso.rotation.x =
    (isPhonePose && !phoneLookupPhase
      ? 0.16
      : talking
        ? 0.04 + speech.wordPop * 0.05
        : 0.01 + progress * 0.03);

  const blinkCycle = (time + phase * 1.3) % 3.2;
  const isBlinking = blinkCycle > 3.06;
  const eyeScaleY =
    expr === "sleeping"
      ? 0.14
      : isBlinking
        ? 0.12
        : expr === "shocked"
          ? 1.35
          : 1.15;
  rig.leftEye.scale.y = eyeScaleY;
  rig.rightEye.scale.y = eyeScaleY;

  const targetYaw = lookAt === "right" ? 0.42 : lookAt === "left" ? -0.42 : 0;
  const talkNod = talking
    ? nodNorm + speech.wordPop * 0.07
    : -nodNorm * 0.35;
  const idleSway = talking
    ? speech.eyeShiftX * 0.024
    : -speech.eyeShiftX * 0.012;
  rig.head.rotation.y =
    isPhonePose && !phoneLookupPhase ? 0.08 + idleSway * 0.35 : targetYaw + idleSway;
  rig.head.rotation.x =
    (isPhonePose && !phoneLookupPhase
      ? 0.36
      : expr === "sleeping"
        ? -0.18
        : lookAt === "down"
          ? 0.2
          : lookAt === "up"
            ? -0.18
            : 0.04) + (isPhonePose && !phoneLookupPhase ? talkNod * 0.35 : talkNod);
  rig.head.rotation.z =
    (expr === "confused" ? 0.1 : expr === "sleeping" ? 0.14 : 0) +
    (talking ? tiltNorm : -tiltNorm * 0.32);

  if (expr === "angry" || expr === "annoyed") {
    rig.leftBrow.rotation.z = -0.32;
    rig.rightBrow.rotation.z = 0.32;
    rig.leftBrow.position.y = 0.15;
    rig.rightBrow.position.y = 0.15;
  } else if (expr === "worried") {
    rig.leftBrow.rotation.z = 0.26;
    rig.rightBrow.rotation.z = -0.26;
    rig.leftBrow.position.y = 0.18;
    rig.rightBrow.position.y = 0.18;
  } else if (expr === "confused") {
    rig.leftBrow.rotation.z = 0.18;
    rig.rightBrow.rotation.z = -0.12;
    rig.leftBrow.position.y = 0.21;
    rig.rightBrow.position.y = 0.15;
  } else if (expr === "shocked") {
    rig.leftBrow.rotation.z = 0.12;
    rig.rightBrow.rotation.z = -0.12;
    rig.leftBrow.position.y = 0.24;
    rig.rightBrow.position.y = 0.24;
  } else if (expr === "smug") {
    rig.leftBrow.rotation.z = -0.06;
    rig.rightBrow.rotation.z = 0.18;
    rig.leftBrow.position.y = 0.17;
    rig.rightBrow.position.y = 0.21;
  } else {
    rig.leftBrow.rotation.z = 0;
    rig.rightBrow.rotation.z = 0;
    rig.leftBrow.position.y = 0.17;
    rig.rightBrow.position.y = 0.17;
  }

  const talkOpen = talking ? 0.55 + speech.mouthOpen * 2.6 : 1;
  const talkWidth = talking
    ? speech.viseme === "round"
      ? 0.72
      : speech.viseme === "narrow"
        ? 1.28
        : speech.viseme === "wide"
          ? 1.15
          : 0.96
    : 1.0;
  if (expr === "shocked") {
    rig.mouth.scale.set(talking ? 0.85 * talkWidth : 0.75, talking ? talkOpen + 0.6 : 2.4, 1);
  } else if (expr === "smug") {
    rig.mouth.scale.set(1.1 * talkWidth, talking ? talkOpen : 1.0, 1);
    rig.mouth.rotation.z = 0.14;
  } else {
    rig.mouth.scale.set(talkWidth, talking ? talkOpen : 0.85, 1);
    rig.mouth.rotation.z = expr === "angry" ? -0.08 : 0;
  }

  const gest = talking
    ? speech.rightArmY * -0.011 + speech.wordPop * 0.14
    : speech.leftArmX * 0.003;
  const counterGest = talking
    ? speech.leftArmX * 0.01
    : speech.rightArmX * -0.003;
  if (pose === "crossed") {
    rig.leftShoulder.rotation.set(-0.65 + counterGest * 0.3, 0.3, 0.35);
    rig.leftForearm.rotation.set(-0.3, 0, 1.35);
    rig.rightShoulder.rotation.set(-0.65 - counterGest * 0.3, -0.3, -0.35);
    rig.rightForearm.rotation.set(-0.3, 0, -1.35);
  } else if (pose === "gesture") {
    if (side === "right") {
      rig.leftShoulder.rotation.set(-0.75 + gest, 0.15, 0.25);
      rig.leftForearm.rotation.set(-0.7 - gest * 0.85, 0, 0.2);
      rig.rightShoulder.rotation.set(-0.42 + counterGest, 0, -0.14);
      rig.rightForearm.rotation.set(-0.58 - counterGest * 0.6, 0, 0.15);
    } else {
      rig.rightShoulder.rotation.set(-0.85 + gest, -0.2, -0.35);
      rig.rightForearm.rotation.set(-0.6 - gest * 0.85, 0, -0.15);
      rig.leftShoulder.rotation.set(-0.42 + counterGest, 0, 0.14);
      rig.leftForearm.rotation.set(-0.58 - counterGest * 0.6, 0, -0.15);
    }
  } else if (pose === "shrug" || pose === "hands_up") {
    rig.leftShoulder.rotation.set(-0.82 + gest * 0.85, 0.1, 0.48);
    rig.leftForearm.rotation.set(-0.78 - counterGest * 0.5, 0, -0.2);
    rig.rightShoulder.rotation.set(-0.82 - gest * 0.85, -0.1, -0.48);
    rig.rightForearm.rotation.set(-0.78 + counterGest * 0.5, 0, 0.2);
  } else if (pose === "sleeping") {
    rig.leftShoulder.rotation.set(-0.2, 0, 0.14);
    rig.leftForearm.rotation.set(-0.4, 0, 0.1);
    rig.rightShoulder.rotation.set(-0.2, 0, -0.14);
    rig.rightForearm.rotation.set(-0.4, 0, -0.1);
  } else if (pose === "phone" || pose === "phone_lookup") {
    const lift = Math.min(1, progress / 0.18);
    const tap = !phoneLookupPhase ? speech.wordPop * 0.14 : 0;
    rig.rightShoulder.rotation.set(-0.35 - lift * 0.52, -0.25 * lift, -0.15);
    rig.rightForearm.rotation.set(-0.45 - lift * 0.35, 0.15 * lift, -0.15);
    rig.leftShoulder.rotation.set(
      phoneLookupPhase ? -0.58 + gest * 0.5 : -0.72 + tap,
      0.38,
      0.25,
    );
    rig.leftForearm.rotation.set(
      phoneLookupPhase ? -0.68 : -0.82 - tap * 1.2,
      0,
      0.45,
    );
  } else {
    rig.leftShoulder.rotation.set(-0.38 + gest * 0.45, 0, 0.16);
    rig.leftForearm.rotation.set(-0.62 - gest * 0.35, 0, 0.12);
    rig.rightShoulder.rotation.set(-0.38 - gest * 0.45, 0, -0.16);
    rig.rightForearm.rotation.set(-0.62 + gest * 0.35, 0, -0.12);
  }
}

function getCameraPreset(
  preset: string,
  isPortrait: boolean,
  progress: number,
  sceneIndex: number,
): {
  pos: [number, number, number];
  target: [number, number, number];
  fov: number;
} {
  const dir = sceneIndex % 2 === 0 ? 1 : -1;
  const orbitX = (progress - 0.5) * 0.36 * dir;
  const liftY = (progress - 0.5) * 0.1;
  const dolly = progress * 0.52;

  if (preset === "close_right") {
    return {
      pos: [0.95 + orbitX * 0.6, 1.85 + liftY, (isPortrait ? 3.6 : 2.7) - dolly * 0.75],
      target: [0.92, 0.92, -0.75],
      fov: isPortrait ? 38 : 34,
    };
  }
  if (preset === "close_left") {
    return {
      pos: [-0.95 + orbitX * 0.6, 1.85 + liftY, (isPortrait ? 3.6 : 2.7) - dolly * 0.75],
      target: [-0.92, 0.92, -0.75],
      fov: isPortrait ? 38 : 34,
    };
  }
  if (preset === "mid_wide") {
    return {
      pos: [orbitX, 2.35 + liftY, (isPortrait ? 5.65 : 4.25) - dolly],
      target: [0, 0.68, -0.35],
      fov: isPortrait ? 42 : 36,
    };
  }
  return {
    pos: [orbitX, 2.75 + liftY, (isPortrait ? 6.9 : 5.05) - dolly],
    target: [0, 0.32, 0.25],
    fov: isPortrait ? 44 : 38,
  };
}

type LowPoly3DSceneProps = {
  direction?: LowPoly3DDirection;
  captions?: Caption[];
  sceneIndex: number;
  durationInFrames?: number;
};

export const LowPoly3DScene: React.FC<LowPoly3DSceneProps> = ({
  direction,
  captions,
  sceneIndex,
  durationInFrames = 90,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();

  const stateRef = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    leftChar: CharacterRig;
    rightChar: CharacterRig;
  } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance",
    });
    renderer.setSize(width, height, false);
    renderer.setPixelRatio(1);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2d4a4d);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 50);

    const hemi = new THREE.HemisphereLight(0xfef3c7, 0x334155, 1.15);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.1);
    keyLight.position.set(-3.2, 6.4, 4.8);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.width = 1024;
    keyLight.shadow.mapSize.height = 1024;
    keyLight.shadow.camera.near = 1;
    keyLight.shadow.camera.far = 20;
    keyLight.shadow.camera.left = -5;
    keyLight.shadow.camera.right = 5;
    keyLight.shadow.camera.top = 5;
    keyLight.shadow.camera.bottom = -5;
    keyLight.shadow.bias = -0.001;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xbfdbfe, 0.55);
    rimLight.position.set(4.5, 3.5, -1.2);
    scene.add(rimLight);

    scene.add(buildLivingRoom());

    const leftChar = buildCharacter({
      shirtColor: 0x10b981,
      hasHair: true,
      hairColor: 0x1e293b,
      hasGlasses: true,
    });
    leftChar.root.position.set(-0.92, 0.08, -0.78);
    scene.add(leftChar.root);

    const rightChar = buildCharacter({
      shirtColor: 0x2563eb,
      hasHair: false,
      hasBeanie: true,
      beanieColor: 0xe11d48,
    });
    rightChar.root.position.set(0.92, 0.08, -0.78);
    scene.add(rightChar.root);

    stateRef.current = { renderer, scene, camera, leftChar, rightChar };

    return () => {
      renderer.dispose();
      stateRef.current = null;
    };
  }, [width, height]);

  useEffect(() => {
    const state = stateRef.current;
    if (!state) return;

    const time = frame / fps;
    const progress = Math.min(1, frame / Math.max(1, durationInFrames - 1));
    let activeCamera = direction?.camera;
    let activeLeft = direction?.left;
    let activeRight = direction?.right;
    if (direction?.beats && direction.beats.length > 0) {
      const sorted = [...direction.beats].sort((a, b) => a.at - b.at);
      for (const beat of sorted) {
        if (progress >= beat.at) {
          if (beat.camera) activeCamera = beat.camera;
          if (beat.left) activeLeft = { ...activeLeft, ...beat.left };
          if (beat.right) activeRight = { ...activeRight, ...beat.right };
        }
      }
    }
    const isPortrait = height > width;
    const defaultCamera =
      sceneIndex % 3 === 0
        ? "wide"
        : sceneIndex % 3 === 1
          ? "close_right"
          : "close_left";
    const cam = getCameraPreset(
      activeCamera ?? defaultCamera,
      isPortrait,
      progress,
      sceneIndex,
    );

    state.camera.fov = cam.fov;
    state.camera.aspect = width / height;
    state.camera.position.set(cam.pos[0], cam.pos[1], cam.pos[2]);
    state.camera.lookAt(cam.target[0], cam.target[1], cam.target[2]);
    state.camera.updateProjectionMatrix();

    const speech = getSpeechActingState(captions, time, sceneIndex);
    const isSpeakingNow = speech.isSpeaking;

    applyCharacterActing(
      state.leftChar,
      "left",
      time,
      0.4,
      progress,
      speech,
      activeLeft
        ? {
            ...activeLeft,
            talking: Boolean(activeLeft.talking) && isSpeakingNow,
          }
        : undefined,
    );
    applyCharacterActing(
      state.rightChar,
      "right",
      time,
      1.9,
      progress,
      speech,
      activeRight
        ? {
            ...activeRight,
            talking: Boolean(activeRight.talking) && isSpeakingNow,
          }
        : undefined,
    );

    state.renderer.render(state.scene, state.camera);
  }, [frame, fps, width, height, direction, captions, sceneIndex, durationInFrames]);

  return (
    <AbsoluteFill style={{ backgroundColor: "#2d4a4d" }}>
      <canvas
        ref={canvasRef}
        width={width}
        height={height}
        style={{ width: "100%", height: "100%", display: "block" }}
      />
    </AbsoluteFill>
  );
};
