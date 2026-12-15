import React, { useEffect, useRef, useState } from 'react';
import {
  Image,
  PanResponder,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as ScreenOrientation from 'expo-screen-orientation';
import { ExpoWebGLRenderingContext, GLView } from 'expo-gl';
import * as THREE from 'three';
import { mobileApi } from '../api';
import { FORMATIONS } from '../formations';
import { RIVAL_REAL_PLAYERS } from '../realPlayers';
import { mobileSound } from '../sound';
import type { ClubState, HairStyle, MatchMode } from '../types';

interface Match3DScreenProps {
  clubState: ClubState;
  mode: MatchMode;
  opponentName: string;
  onExit: () => void;
  onMatchRecorded: () => Promise<void>;
}

interface SimPlayer {
  id: number;
  name: string;
  shirtNumber: number;
  ovr: number;
  pac: number;
  sho: number;
  dri: number;
  specialAbility: string | null;
  team: 'home' | 'away';
  role: string;
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  vx: number;
  vz: number;
  facingX: number;
  facingZ: number;
  cooldown: number;
  stamina: number;
  kickTimer: number;
  mesh: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
}

const PITCH_W = 68;
const PITCH_L = 105;
const HALF_W = PITCH_W / 2;
const HALF_L = PITCH_L / 2;
const GOAL_HALF_W = 3.66;
const GOAL_H = 2.44;
const MATCH_DURATION_SEC = 90;

const SKIN_TONES = [0xf1c27d, 0xe0ac69, 0xc68642, 0x7c4a26, 0xffdbac];
const HAIR_COLORS = [0x1e1b18, 0x4a3520, 0x2c221e, 0x8d6e63, 0x111827];

interface MeshBuildOpts {
  primaryHex: string;
  secondaryHex: string;
  index: number;
  isGk?: boolean;
  skinToneIdx?: number;
  hairStyle?: HairStyle;
  hasBeard?: boolean;
}

function buildPlayerMesh(opts: MeshBuildOpts) {
  const {
    primaryHex,
    secondaryHex,
    index,
    isGk = false,
    skinToneIdx,
    hairStyle = 'short',
    hasBeard = false,
  } = opts;
  const group = new THREE.Group();

  const jerseyColor = isGk ? '#10b981' : primaryHex;
  const trimColor = isGk ? '#064e3b' : secondaryHex;
  const skinColor = SKIN_TONES[(skinToneIdx ?? index) % SKIN_TONES.length];
  const hairColor = HAIR_COLORS[index % HAIR_COLORS.length];

  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.65 });
  const jerseyMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.55 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.55 });
  const sockMat = new THREE.MeshStandardMaterial({ color: jerseyColor, roughness: 0.6 });
  const bootMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35 });
  const studMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.4 });
  const gloveMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.5 });

  // Ground Shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.42, 16),
    new THREE.MeshBasicMaterial({ color: 0x041208, transparent: true, opacity: 0.38 })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Articulated Legs (pivot at hip y = 0.82)
  const makeLeg = (xOffset: number) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOffset, 0.82, 0);

    // Shorts leg
    const shorts = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.1, 0.22, 10), trimMat);
    shorts.position.y = -0.09;
    legPivot.add(shorts);

    // Thigh (skin)
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.074, 0.24, 10), skinMat);
    thigh.position.y = -0.28;
    legPivot.add(thigh);

    // Sock / Shin
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.062, 0.34, 10), sockMat);
    sock.position.y = -0.55;
    legPivot.add(sock);

    // Sock stripe
    const sockBand = new THREE.Mesh(new THREE.CylinderGeometry(0.077, 0.076, 0.05, 10), trimMat);
    sockBand.position.y = -0.41;
    legPivot.add(sockBand);

    // Cleat / Boot
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.145, 0.1, 0.27), bootMat);
    boot.position.set(0, -0.76, 0.05);
    legPivot.add(boot);

    const toeCap = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 8), studMat);
    toeCap.scale.set(1, 0.65, 1.15);
    toeCap.position.set(0, -0.76, 0.16);
    legPivot.add(toeCap);

    return legPivot;
  };

  const leftLeg = makeLeg(-0.13);
  const rightLeg = makeLeg(0.13);
  group.add(leftLeg);
  group.add(rightLeg);

  // Pelvis / Shorts Waist
  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.16, 12), trimMat);
  pelvis.position.y = 0.84;
  group.add(pelvis);

  // Athletic Tapered Torso (chest wider than waist)
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.195, 0.54, 12), jerseyMat);
  torso.position.y = 1.18;
  group.add(torso);

  // Chest Stripe
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.52, 0.38), trimMat);
  stripe.position.y = 1.18;
  group.add(stripe);

  // Collar
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 8, 16), trimMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 1.45;
  group.add(collar);

  // Articulated Arms (pivot at shoulder y = 1.4)
  const makeArm = (xOffset: number) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOffset, 1.4, 0);

    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 10), jerseyMat);
    armPivot.add(shoulder);

    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.082, 0.072, 0.18, 10), jerseyMat);
    sleeve.position.y = -0.09;
    armPivot.add(sleeve);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.052, 0.32, 10), skinMat);
    forearm.position.y = -0.32;
    armPivot.add(forearm);

    const hand = new THREE.Mesh(
      new THREE.SphereGeometry(isGk ? 0.075 : 0.055, 8, 8),
      isGk ? gloveMat : skinMat
    );
    hand.position.y = -0.5;
    armPivot.add(hand);

    return armPivot;
  };

  const leftArm = makeArm(-0.31);
  const rightArm = makeArm(0.31);
  group.add(leftArm);
  group.add(rightArm);

  // Neck
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.085, 0.14, 10), skinMat);
  neck.position.y = 1.5;
  group.add(neck);

  // Sculpted Head + Ears + Hair + Facial Features
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.205, 16, 16), skinMat);
  head.position.y = 1.71;
  group.add(head);

  [-0.2, 0.2].forEach((earX) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), skinMat);
    ear.position.set(earX, 1.7, 0);
    group.add(ear);
  });

  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.75 });
  if (hairStyle === 'curly') {
    const afro = new THREE.Mesh(new THREE.SphereGeometry(0.23, 12, 10), hairMat);
    afro.position.set(0, 1.77, -0.02);
    group.add(afro);
  } else if (hairStyle === 'long') {
    const topHair = new THREE.Mesh(
      new THREE.SphereGeometry(0.215, 12, 10, 0, Math.PI * 2, 0, Math.PI * 0.6),
      hairMat
    );
    topHair.position.y = 1.73;
    group.add(topHair);
    const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.24, 10), hairMat);
    backHair.position.set(0, 1.62, -0.11);
    group.add(backHair);
  } else if (hairStyle !== 'bald') {
    const capRadius = hairStyle === 'fade' ? 0.21 : 0.218;
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(capRadius, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.54),
      hairMat
    );
    hair.position.y = 1.74;
    group.add(hair);
  }

  if (hasBeard) {
    const beard = new THREE.Mesh(
      new THREE.SphereGeometry(0.195, 12, 8, 0, Math.PI * 2, Math.PI * 0.56, Math.PI * 0.44),
      hairMat
    );
    beard.position.set(0, 1.69, 0.02);
    group.add(beard);
  }

  // Eyes, Eyebrows, Nose, Mouth
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x0f172a });
  const browMat = new THREE.MeshBasicMaterial({ color: hairColor });
  [-0.072, 0.072].forEach((ex) => {
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.015, 0.018), browMat);
    brow.position.set(ex, 1.76, 0.186);
    group.add(brow);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), eyeWhiteMat);
    eye.position.set(ex, 1.725, 0.182);
    group.add(eye);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.016, 6, 6), pupilMat);
    pupil.position.set(ex, 1.725, 0.205);
    group.add(pupil);
  });

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.05, 0.035), skinMat);
  nose.position.set(0, 1.685, 0.2);
  group.add(nose);

  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.018, 0.018),
    new THREE.MeshBasicMaterial({ color: 0x7f1d1d })
  );
  mouth.position.set(0, 1.625, 0.19);
  group.add(mouth);

  // Realistic footballer scale for clear mobile visibility
  group.scale.set(1.32, 1.32, 1.32);

  return { group, leftLeg, rightLeg, leftArm, rightArm };
}

function buildGoal(zPos: number, facingSign: number) {
  const goal = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
  const postGeo = new THREE.CylinderGeometry(0.08, 0.08, GOAL_H, 8);

  const leftPost = new THREE.Mesh(postGeo, postMat);
  leftPost.position.set(-GOAL_HALF_W, GOAL_H / 2, 0);
  goal.add(leftPost);

  const rightPost = new THREE.Mesh(postGeo, postMat);
  rightPost.position.set(GOAL_HALF_W, GOAL_H / 2, 0);
  goal.add(rightPost);

  const crossbar = new THREE.Mesh(
    new THREE.CylinderGeometry(0.08, 0.08, GOAL_HALF_W * 2 + 0.16, 8),
    postMat
  );
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, GOAL_H, 0);
  goal.add(crossbar);

  const net = new THREE.Mesh(
    new THREE.BoxGeometry(GOAL_HALF_W * 2, GOAL_H, 2.2),
    new THREE.MeshBasicMaterial({ color: 0xe2e8f0, wireframe: true, transparent: true, opacity: 0.35 })
  );
  net.position.set(0, GOAL_H / 2, facingSign * 1.1);
  goal.add(net);

  goal.position.set(0, 0, zPos);
  return goal;
}

export const Match3DScreen: React.FC<Match3DScreenProps> = ({
  clubState,
  mode,
  opponentName,
  onExit,
  onMatchRecorded,
}) => {
  const insets = useSafeAreaInsets();
  const [isLandscapeReady, setIsLandscapeReady] = useState(false);
  const [homeScore, setHomeScore] = useState(0);
  const [awayScore, setAwayScore] = useState(0);
  const [minute, setMinute] = useState(0);
  const [paused, setPaused] = useState(false);
  const [muted, setMuted] = useState(false);
  const [showHud, setShowHud] = useState(true);
  const [cameraMode, setCameraMode] = useState<'broadcast' | 'full' | 'pro' | 'close'>('full');
  const [zoomScale, setZoomScale] = useState(1.0);
  const [banner, setBanner] = useState<string | null>('KICK-OFF!');
  const [announcement, setAnnouncement] = useState<string>(
    `Welcome to ${clubState.club.stadium_name}! ${clubState.club.name} vs ${opponentName}`
  );
  const [activeInfo, setActiveInfo] = useState<{
    name: string;
    role: string;
    num: number;
    ovr: number;
  }>({
    name: clubState.starters[9]?.name || 'Striker',
    role: clubState.starters[9]?.position || 'ST',
    num: clubState.starters[9]?.shirt_number ?? 10,
    ovr: clubState.starters[9]?.ovr ?? 86,
  });
  const [activeStamina, setActiveStamina] = useState(100);
  const [hasPossession, setHasPossession] = useState(false);
  const [fullTime, setFullTime] = useState(false);
  const [rewards, setRewards] = useState<{ coins: number; gems: number; xp: number } | null>(null);
  const [dirPressed, setDirPressed] = useState({
    up: false,
    down: false,
    left: false,
    right: false,
  });

  const dirRef = useRef({ up: false, down: false, left: false, right: false });
  const joyRef = useRef({ x: 0, y: 0 });
  const sprintRef = useRef(false);
  const skillBoostRef = useRef(0);
  const pausedRef = useRef(false);
  const camRef = useRef<'broadcast' | 'full' | 'pro' | 'close'>('full');
  const zoomRef = useRef(1.0);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartZoomRef = useRef<number>(1.0);
  const lastTapRef = useRef<number>(0);
  const actionsRef = useRef<{
    pass: () => void;
    shoot: () => void;
    tackle: () => void;
    skillOrSwitch: () => void;
  }>({
    pass: () => {},
    shoot: () => {},
    tackle: () => {},
    skillOrSwitch: () => {},
  });
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const animRef = useRef<number>(0);

  // Auto-rotate to Landscape when entering 3D Match, restore Portrait on exit
  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
    return () => {
      mobileSound.stopCrowd();
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
    };
  }, []);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    camRef.current = cameraMode;
  }, [cameraMode]);

  useEffect(() => {
    zoomRef.current = zoomScale;
  }, [zoomScale]);

  useEffect(() => {
    return () => {
      if (animRef.current) cancelAnimationFrame(animRef.current);
    };
  }, []);

  const fieldPanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: (_, gs) => gs.numberActiveTouches >= 2,
      onPanResponderGrant: (evt) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          const dx = touches[0].pageX - touches[1].pageX;
          const dy = touches[0].pageY - touches[1].pageY;
          pinchStartDistRef.current = Math.hypot(dx, dy);
          pinchStartZoomRef.current = zoomRef.current;
        } else if (touches.length === 1) {
          const now = Date.now();
          if (now - lastTapRef.current < 280) {
            // Double-tap toggles between Full Field (1.05) and Zoomed-In (0.65)
            const next = zoomRef.current < 0.85 ? 1.05 : 0.65;
            zoomRef.current = next;
            setZoomScale(next);
            lastTapRef.current = 0;
          } else {
            lastTapRef.current = now;
          }
        }
      },
      onPanResponderMove: (evt) => {
        const touches = evt.nativeEvent.touches;
        if (touches.length >= 2) {
          const dx = touches[0].pageX - touches[1].pageX;
          const dy = touches[0].pageY - touches[1].pageY;
          const dist = Math.hypot(dx, dy);
          if (pinchStartDistRef.current === null) {
            pinchStartDistRef.current = dist;
            pinchStartZoomRef.current = zoomRef.current;
          } else if (dist > 10) {
            // Pinch out (dist > start) -> smaller zoomScale (zoom in); pinch in -> larger zoomScale (zoom out)
            const ratio = pinchStartDistRef.current / dist;
            const next = Math.min(1.7, Math.max(0.5, Number((pinchStartZoomRef.current * ratio).toFixed(2))));
            zoomRef.current = next;
            setZoomScale(next);
          }
        }
      },
      onPanResponderRelease: () => {
        pinchStartDistRef.current = null;
      },
      onPanResponderTerminate: () => {
        pinchStartDistRef.current = null;
      },
    })
  ).current;

  const setDirection = (dir: 'up' | 'down' | 'left' | 'right', pressed: boolean) => {
    dirRef.current[dir] = pressed;
    setDirPressed((prev) => (prev[dir] === pressed ? prev : { ...prev, [dir]: pressed }));
    const { up, down, left, right } = dirRef.current;
    joyRef.current = {
      x: (right ? 1 : 0) - (left ? 1 : 0),
      y: (down ? 1 : 0) - (up ? 1 : 0),
    };
  };

  const onContextCreate = async (gl: ExpoWebGLRenderingContext) => {
    let bufW = gl.drawingBufferWidth;
    let bufH = gl.drawingBufferHeight;

    const renderer = new THREE.WebGLRenderer({
      canvas: {
        width: bufW,
        height: bufH,
        style: {},
        addEventListener: () => {},
        removeEventListener: () => {},
        clientHeight: bufH,
      } as unknown as HTMLCanvasElement,
      context: gl,
    });
    renderer.setPixelRatio(1);
    renderer.setSize(bufW, bufH, false);
    rendererRef.current = renderer;

    const isSunset = clubState.club.equipped_stadium_theme === 'theme_sunset';
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(isSunset ? 0x2b192e : 0x071324);

    const camera = new THREE.PerspectiveCamera(52, bufW / Math.max(bufH, 1), 0.5, 320);
    camera.position.set(38, 22, 0);
    cameraRef.current = camera;

    scene.add(new THREE.AmbientLight(isSunset ? 0xffd7ba : 0xcbd5e1, 0.85));
    const dirLight = new THREE.DirectionalLight(isSunset ? 0xff9e64 : 0xffffff, 1.25);
    dirLight.position.set(35, 55, 25);
    scene.add(dirLight);

    // Pitch + Mowed Stripes
    const pitch = new THREE.Mesh(
      new THREE.PlaneGeometry(PITCH_W, PITCH_L),
      new THREE.MeshStandardMaterial({ color: 0x1e6b34, roughness: 0.9 })
    );
    pitch.rotation.x = -Math.PI / 2;
    scene.add(pitch);

    for (let i = -5; i <= 5; i += 2) {
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(PITCH_W, PITCH_L / 12),
        new THREE.MeshStandardMaterial({ color: 0x23783b, roughness: 0.9 })
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(0, 0.01, (i * PITCH_L) / 12);
      scene.add(stripe);
    }

    // Full Real-World FIFA Pitch Markings (touchlines, goal lines, penalty boxes, 6-yard boxes)
    const lineMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const addLine = (w: number, d: number, x: number, z: number) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), lineMat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(x, 0.02, z);
      scene.add(m);
    };
    addLine(PITCH_W, 0.35, 0, 0); // Halfway line
    addLine(PITCH_W, 0.35, 0, -HALF_L); // Home goal line
    addLine(PITCH_W, 0.35, 0, HALF_L); // Away goal line
    addLine(0.35, PITCH_L, -HALF_W, 0); // Left touchline
    addLine(0.35, PITCH_L, HALF_W, 0); // Right touchline
    // Penalty boxes (40.3m x 16.5m)
    [-1, 1].forEach((s) => {
      const gz = s * HALF_L;
      const boxZ = gz - s * 16.5;
      addLine(40.3, 0.35, 0, boxZ);
      addLine(0.35, 16.5, -20.15, (gz + boxZ) / 2);
      addLine(0.35, 16.5, 20.15, (gz + boxZ) / 2);
      // 6-yard box (18.3m x 5.5m)
      const sixZ = gz - s * 5.5;
      addLine(18.3, 0.3, 0, sixZ);
      addLine(0.3, 5.5, -9.15, (gz + sixZ) / 2);
      addLine(0.3, 5.5, 9.15, (gz + sixZ) / 2);
    });

    const circle = new THREE.Mesh(new THREE.RingGeometry(8.9, 9.2, 32), lineMat);
    circle.rotation.x = -Math.PI / 2;
    circle.position.y = 0.02;
    scene.add(circle);

    // 4 Stadium Floodlight Towers
    const towerMat = new THREE.MeshStandardMaterial({ color: 0x475569 });
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xfffbeb });
    [
      [-HALF_W - 11, -HALF_L - 11],
      [HALF_W + 11, -HALF_L - 11],
      [-HALF_W - 11, HALF_L + 11],
      [HALF_W + 11, HALF_L + 11],
    ].forEach(([tx, tz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 24, 8), towerMat);
      pole.position.set(tx, 12, tz);
      scene.add(pole);
      const lamp = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.8, 1.2), lampMat);
      lamp.position.set(tx, 24, tz);
      lamp.lookAt(0, 0, 0);
      scene.add(lamp);
    });

    // Goals
    scene.add(buildGoal(-HALF_L, -1));
    scene.add(buildGoal(HALF_L, 1));

    // Tiered Stadium Stands & Perimeter Ad Boards
    const standMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
    const tierMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
    const adMat = new THREE.MeshBasicMaterial({ color: 0xf26419 });
    [
      // Left & Right Sideline Tiers
      [-HALF_W - 6.5, 1.5, 0, 4, 3, PITCH_L + 10, standMat],
      [-HALF_W - 10.5, 3.2, 0, 4, 6.4, PITCH_L + 14, tierMat],
      [-HALF_W - 14.5, 5.0, 0, 4, 10.0, PITCH_L + 18, standMat],
      [HALF_W + 6.5, 1.5, 0, 4, 3, PITCH_L + 10, standMat],
      [HALF_W + 10.5, 3.2, 0, 4, 6.4, PITCH_L + 14, tierMat],
      [HALF_W + 14.5, 5.0, 0, 4, 10.0, PITCH_L + 18, standMat],
      // North & South Goal-End Tiers
      [0, 1.5, -HALF_L - 6.5, PITCH_W + 12, 3, 4, standMat],
      [0, 3.2, -HALF_L - 10.5, PITCH_W + 16, 6.4, 4, tierMat],
      [0, 5.0, -HALF_L - 14.5, PITCH_W + 20, 10.0, 4, standMat],
      [0, 1.5, HALF_L + 6.5, PITCH_W + 12, 3, 4, standMat],
      [0, 3.2, HALF_L + 10.5, PITCH_W + 16, 6.4, 4, tierMat],
      [0, 5.0, HALF_L + 14.5, PITCH_W + 20, 10.0, 4, standMat],
    ].forEach(([x, y, z, w, h, d, mat]) => {
      const stand = new THREE.Mesh(
        new THREE.BoxGeometry(w as number, h as number, d as number),
        mat as THREE.Material
      );
      stand.position.set(x as number, y as number, z as number);
      scene.add(stand);
    });

    // Pitch-side perimeter boards
    [
      [-HALF_W - 3.6, 0.55, 0, 0.3, 1.1, PITCH_L],
      [HALF_W + 3.6, 0.55, 0, 0.3, 1.1, PITCH_L],
    ].forEach(([x, y, z, w, h, d]) => {
      const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), adMat);
      board.position.set(x, y, z);
      scene.add(board);
    });

    // Dense Real-Time Humanoid Stadium Audience (3 Tiers around all 4 sides)
    const crowdPositions: { x: number; y: number; z: number; phase: number }[] = [];
    const sideTiers = [
      { offset: 6.5, y: 3.5 },
      { offset: 10.5, y: 6.9 },
      { offset: 14.5, y: 10.5 },
    ];
    for (const tier of sideTiers) {
      for (let z = -HALF_L; z <= HALF_L; z += 1.9) {
        crowdPositions.push({ x: -HALF_W - tier.offset, y: tier.y, z, phase: z * 0.14 + tier.offset });
        crowdPositions.push({ x: HALF_W + tier.offset, y: tier.y, z, phase: z * 0.14 + tier.offset + 1.2 });
      }
      for (let x = -HALF_W; x <= HALF_W; x += 2.0) {
        crowdPositions.push({ x, y: tier.y, z: -HALF_L - tier.offset, phase: x * 0.14 + tier.offset });
        crowdPositions.push({ x, y: tier.y, z: HALF_L + tier.offset, phase: x * 0.14 + tier.offset + 2.0 });
      }
    }

    const crowdBodyMesh = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.28, 0.34, 1.05, 7),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 }),
      crowdPositions.length
    );
    const crowdHeadMesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.21, 7, 7),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 }),
      crowdPositions.length
    );
    const crowdPalette = [
      new THREE.Color(clubState.club.primary_color),
      new THREE.Color(clubState.club.secondary_color),
      new THREE.Color('#f26419'),
      new THREE.Color('#f8fafc'),
      new THREE.Color('#38bdf8'),
      new THREE.Color('#dc2626'),
    ];
    const dummy = new THREE.Object3D();
    crowdPositions.forEach((pos, idx) => {
      dummy.position.set(pos.x, pos.y, pos.z);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      crowdBodyMesh.setMatrixAt(idx, dummy.matrix);
      crowdBodyMesh.setColorAt(idx, crowdPalette[idx % crowdPalette.length]);

      dummy.position.set(pos.x, pos.y + 0.72, pos.z);
      dummy.updateMatrix();
      crowdHeadMesh.setMatrixAt(idx, dummy.matrix);
      crowdHeadMesh.setColorAt(idx, new THREE.Color(SKIN_TONES[idx % SKIN_TONES.length]));
    });
    crowdBodyMesh.instanceMatrix.needsUpdate = true;
    crowdHeadMesh.instanceMatrix.needsUpdate = true;
    if (crowdBodyMesh.instanceColor) crowdBodyMesh.instanceColor.needsUpdate = true;
    if (crowdHeadMesh.instanceColor) crowdHeadMesh.instanceColor.needsUpdate = true;
    scene.add(crowdBodyMesh);
    scene.add(crowdHeadMesh);
    let crowdCheerBoost = 0;

    // 3D Goal Celebration Confetti System
    const CONFETTI_COUNT = 120;
    const confettiParticles: { x: number; y: number; z: number; vx: number; vy: number; vz: number; rot: number }[] = [];
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      confettiParticles.push({ x: 0, y: -20, z: 0, vx: 0, vy: 0, vz: 0, rot: Math.random() * 6.28 });
    }
    const confettiMesh = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.35, 0.08, 0.35),
      new THREE.MeshBasicMaterial({ color: 0xffffff }),
      CONFETTI_COUNT
    );
    for (let i = 0; i < CONFETTI_COUNT; i++) {
      confettiMesh.setColorAt(i, crowdPalette[i % crowdPalette.length]);
      dummy.position.set(0, -20, 0);
      dummy.updateMatrix();
      confettiMesh.setMatrixAt(i, dummy.matrix);
    }
    confettiMesh.instanceMatrix.needsUpdate = true;
    if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
    scene.add(confettiMesh);
    let confettiTimer = 0;

    const triggerConfetti = (goalZ: number) => {
      confettiTimer = 3.2;
      for (const cp of confettiParticles) {
        cp.x = (Math.random() - 0.5) * 32;
        cp.y = 4 + Math.random() * 8;
        cp.z = THREE.MathUtils.clamp(goalZ * 0.7 + (Math.random() - 0.5) * 26, -HALF_L, HALF_L);
        cp.vx = (Math.random() - 0.5) * 7;
        cp.vy = 4 + Math.random() * 7;
        cp.vz = (Math.random() - 0.5) * 7;
      }
    };

    // Ball + Ground Shadow
    const ballMesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.3, 16, 16),
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })
    );
    ballMesh.position.set(0, 0.3, 0);
    scene.add(ballMesh);

    const ballShadow = new THREE.Mesh(
      new THREE.CircleGeometry(0.32, 14),
      new THREE.MeshBasicMaterial({ color: 0x041208, transparent: true, opacity: 0.42 })
    );
    ballShadow.rotation.x = -Math.PI / 2;
    ballShadow.position.set(0, 0.03, 0);
    scene.add(ballShadow);

    const ball = { x: 0, y: 0.3, z: 0, vx: 0, vy: 0, vz: 0, owner: null as SimPlayer | null };

    // Active Ring
    const activeRing = new THREE.Mesh(
      new THREE.RingGeometry(0.7, 0.96, 24),
      new THREE.MeshBasicMaterial({ color: 0xf26419, side: THREE.DoubleSide })
    );
    activeRing.rotation.x = -Math.PI / 2;
    activeRing.position.y = 0.04;
    scene.add(activeRing);

    // Spawn 22 Real Players
    const formationCoords = FORMATIONS[clubState.club.formation];
    const simPlayers: SimPlayer[] = [];

    const syncActiveHud = (p: SimPlayer) => {
      setActiveInfo({
        name: p.name,
        role: p.role,
        num: p.shirtNumber,
        ovr: p.ovr,
      });
    };

    const spawnTeam = (team: 'home' | 'away') => {
      const isHome = team === 'home';
      const primary = isHome ? clubState.club.primary_color : '#dc2626';
      const secondary = isHome ? clubState.club.secondary_color : '#f8fafc';

      for (let i = 0; i < 11; i++) {
        const slot = formationCoords[i];
        const pData = isHome ? clubState.starters[i] : RIVAL_REAL_PLAYERS[i];
        const baseX = slot.x * (HALF_W - 4);
        const baseZ = isHome ? -HALF_L + slot.z * PITCH_L : HALF_L - slot.z * PITCH_L;
        const { group, leftLeg, rightLeg, leftArm, rightArm } = buildPlayerMesh({
          primaryHex: primary,
          secondaryHex: secondary,
          index: i + (isHome ? 0 : 11),
          isGk: slot.label === 'GK',
          skinToneIdx: pData?.skin_tone,
          hairStyle: pData?.hair_style,
          hasBeard: pData?.has_beard,
        });
        group.position.set(baseX, 0, baseZ);
        scene.add(group);

        simPlayers.push({
          id: pData?.id ?? 1000 + i,
          name: pData?.name ?? `Player #${i + 1}`,
          shirtNumber: pData?.shirt_number ?? i + 1,
          ovr: pData?.ovr ?? 82,
          pac: pData?.pac ?? 80,
          sho: pData?.sho ?? 78,
          dri: pData?.dri ?? 80,
          specialAbility: pData?.special_ability ?? null,
          team,
          role: slot.label,
          baseX,
          baseZ,
          x: baseX,
          z: baseZ,
          vx: 0,
          vz: 0,
          facingX: 0,
          facingZ: isHome ? 1 : -1,
          cooldown: 0,
          stamina: 100,
          kickTimer: 0,
          mesh: group,
          leftLeg,
          rightLeg,
          leftArm,
          rightArm,
        });
      }
    };

    spawnTeam('home');
    spawnTeam('away');

    let controlled = simPlayers[9];
    syncActiveHud(controlled);
    setTimeout(() => setBanner(null), 1500);
    mobileSound.startCrowd();
    mobileSound.playWhistle();

    const announceEvent = (displayMsg: string, speechMsg?: string, urgent = false) => {
      setAnnouncement(displayMsg);
      mobileSound.announce(speechMsg ?? displayMsg, urgent);
    };

    announceEvent(
      `KICK-OFF at ${clubState.club.stadium_name}! ${clubState.club.name} vs ${opponentName}`,
      `Welcome to ${clubState.club.stadium_name}! ${clubState.club.name} versus ${opponentName}. Kick off!`,
      true
    );

    const stats = {
      homeGoals: 0,
      awayGoals: 0,
      shots: 0,
      passes: 0,
      tackles: 0,
      homePoss: 1,
      totalPoss: 2,
      scorers: [] as number[],
      elapsed: 0,
      halfTimeAnnounced: false,
      recorded: false,
    };

    const resetPositions = () => {
      ball.x = 0;
      ball.y = 0.3;
      ball.z = 0;
      ball.vx = 0;
      ball.vy = 0;
      ball.vz = 0;
      ball.owner = null;
      simPlayers.forEach((p) => {
        p.x = p.baseX * 0.75;
        p.z = p.baseZ * 0.75;
        p.vx = 0;
        p.vz = 0;
      });
      controlled = simPlayers[9];
      controlled.x = 0;
      controlled.z = -1.6;
      syncActiveHud(controlled);
      setHasPossession(false);
    };

    actionsRef.current = {
      pass: () => {
        if (pausedRef.current || ball.owner !== controlled) return;
        let best: SimPlayer | null = null;
        let bestScore = -Infinity;
        for (const p of simPlayers) {
          if (p.team !== 'home' || p === controlled) continue;
          const dx = p.x - controlled.x;
          const dz = p.z - controlled.z;
          const d = Math.hypot(dx, dz);
          if (d < 2 || d > 52) continue;
          const dot = (dx / d) * controlled.facingX + (dz / d) * controlled.facingZ;
          const score = dot * 32 - d * 0.3;
          if (score > bestScore) {
            bestScore = score;
            best = p;
          }
        }
        const tx = best ? best.x + best.vx * 0.25 : controlled.x + controlled.facingX * 16;
        const tz = best ? best.z + best.vz * 0.25 : controlled.z + controlled.facingZ * 16;
        const dx = tx - ball.x;
        const dz = tz - ball.z;
        const dist = Math.max(Math.hypot(dx, dz), 0.1);
        const speed = controlled.specialAbility === 'Precision Pass' ? 29 : 25;
        ball.owner = null;
        controlled.cooldown = 0.35;
        controlled.kickTimer = 0.28;
        ball.vx = (dx / dist) * speed;
        ball.vz = (dz / dist) * speed;
        ball.vy = 1.8;
        stats.passes += 1;
        setHasPossession(false);
        mobileSound.playKick();
        if (best) {
          announceEvent(`${controlled.name} passes to ${best.name}!`);
        }
        if (best && best.role !== 'GK') {
          controlled = best;
          syncActiveHud(best);
        }
      },
      shoot: () => {
        if (pausedRef.current || ball.owner !== controlled) return;
        // Aim left/right inside goalposts using joystick X
        const aimX = THREE.MathUtils.clamp(joyRef.current.x * 3.4, -3.3, 3.3);
        const dx = aimX - ball.x;
        const dz = HALF_L - ball.z;
        const dist = Math.max(Math.hypot(dx, dz), 0.1);
        const boost = controlled.specialAbility === 'Power Shot' ? 1.22 : 1.0;
        const speed = (28 + (controlled.sho / 99) * 11) * boost;
        ball.owner = null;
        controlled.cooldown = 0.4;
        controlled.kickTimer = 0.32;
        ball.vx = (dx / dist) * speed;
        ball.vz = (dz / dist) * speed;
        ball.vy = 4.4;
        stats.shots += 1;
        setHasPossession(false);
        mobileSound.playKick();
        announceEvent(`${controlled.name} unleashes a shot!`, `${controlled.name} shoots!`, true);
      },
      tackle: () => {
        if (pausedRef.current || ball.owner === controlled) return;
        const d = Math.hypot(ball.x - controlled.x, ball.z - controlled.z);
        if (d < 3.1 && controlled.cooldown <= 0) {
          ball.owner = controlled;
          controlled.cooldown = 0.45;
          controlled.kickTimer = 0.22;
          stats.tackles += 1;
          setHasPossession(true);
          mobileSound.playKick();
          announceEvent(`Great tackle by ${controlled.name}!`);
          return;
        }
        let closest: SimPlayer | null = null;
        let minD = Infinity;
        for (const p of simPlayers) {
          if (p.team !== 'home' || p.role === 'GK' || p === controlled) continue;
          const dist = Math.hypot(p.x - ball.x, p.z - ball.z);
          if (dist < minD) {
            minD = dist;
            closest = p;
          }
        }
        if (closest) {
          controlled = closest;
          syncActiveHud(closest);
        }
      },
      skillOrSwitch: () => {
        if (pausedRef.current) return;
        if (ball.owner === controlled) {
          // Skill burst dribble past defenders
          if (controlled.stamina >= 15) {
            skillBoostRef.current = 0.55;
            controlled.stamina = Math.max(0, controlled.stamina - 15);
            controlled.cooldown = 0.15;
          }
          return;
        }
        // Switch to closest outfield teammate to the ball
        let closest: SimPlayer | null = null;
        let minD = Infinity;
        for (const p of simPlayers) {
          if (p.team !== 'home' || p.role === 'GK' || p === controlled) continue;
          const dist = Math.hypot(p.x - ball.x, p.z - ball.z);
          if (dist < minD) {
            minD = dist;
            closest = p;
          }
        }
        if (closest) {
          controlled = closest;
          syncActiveHud(closest);
        }
      },
    };

    const finishMatch = async () => {
      if (stats.recorded) return;
      stats.recorded = true;
      mobileSound.playWhistle();
      mobileSound.stopCrowd();
      announceEvent(
        `FULL TIME! ${clubState.club.name} ${stats.homeGoals} - ${stats.awayGoals} ${opponentName}`,
        `Full time! Final score: ${clubState.club.name} ${stats.homeGoals}, ${opponentName} ${stats.awayGoals}.`,
        true
      );
      setPaused(true);
      setFullTime(true);
      const poss = Math.round((stats.homePoss / Math.max(stats.totalPoss, 1)) * 100);
      try {
        const res = await mobileApi.recordMatch({
          mode,
          opponent_name: opponentName,
          goals_for: stats.homeGoals,
          goals_against: stats.awayGoals,
          possession: poss,
          shots: stats.shots,
          passes_completed: stats.passes,
          tackles_won: stats.tackles,
          scorer_ids: stats.scorers,
        });
        setRewards({ coins: res.coins_earned, gems: res.gems_earned, xp: res.xp_gained });
        await onMatchRecorded();
      } catch {
        // offline fallback
      }
    };

    let last = Date.now();
    const renderLoop = () => {
      animRef.current = requestAnimationFrame(renderLoop);

      // Keep WebGL viewport & camera aspect synced to full physical GLView buffer (handles portrait -> landscape rotation)
      if (gl.drawingBufferWidth !== bufW || gl.drawingBufferHeight !== bufH) {
        bufW = gl.drawingBufferWidth;
        bufH = gl.drawingBufferHeight;
        if (bufW > 0 && bufH > 0) {
          camera.aspect = bufW / bufH;
          camera.updateProjectionMatrix();
          renderer.setSize(bufW, bufH, false);
        }
      }

      const now = Date.now();
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;

      if (!pausedRef.current) {
        stats.elapsed += dt;
        const currentMin = Math.min(90, Math.floor((stats.elapsed / MATCH_DURATION_SEC) * 90));
        setMinute(currentMin);
        if (currentMin >= 45 && !stats.halfTimeAnnounced) {
          stats.halfTimeAnnounced = true;
          announceEvent(
            `HALF-TIME: ${clubState.club.short_code} ${stats.homeGoals} - ${stats.awayGoals} ${opponentName.slice(0, 3).toUpperCase()}`,
            `Half time! ${clubState.club.name} ${stats.homeGoals}, ${opponentName} ${stats.awayGoals}.`,
            true
          );
        }
        if (stats.elapsed >= MATCH_DURATION_SEC) {
          finishMatch();
        }

        // Joystick controls: joy.x -> +Z (left/right on broadcast), joy.y -> +X (up/down)
        const jx = joyRef.current.x;
        const jy = joyRef.current.y;
        const jLen = Math.hypot(jx, jy);
        if (skillBoostRef.current > 0) skillBoostRef.current = Math.max(0, skillBoostRef.current - dt);
        const isSprinting = sprintRef.current && controlled.stamina > 2 && jLen > 0.1;
        if (isSprinting) {
          controlled.stamina = Math.max(0, controlled.stamina - 18 * dt);
        } else {
          controlled.stamina = Math.min(100, controlled.stamina + 12 * dt);
        }
        setActiveStamina(Math.round(controlled.stamina));

        const speedBurst = controlled.specialAbility === 'Speed Burst' ? 1.15 : 1.0;
        const skillMult = skillBoostRef.current > 0 ? 1.38 : 1.0;
        const spd =
          (8.6 + (controlled.pac / 99) * 4.8) *
          (isSprinting ? 1.28 * speedBurst : 1.0) *
          skillMult;

        if (jLen > 0.08) {
          controlled.vx = (jy / jLen) * spd;
          controlled.vz = (jx / jLen) * spd;
          controlled.facingX = jy / jLen;
          controlled.facingZ = jx / jLen;
        } else {
          controlled.vx *= 0.8;
          controlled.vz *= 0.8;
        }

        const homeHasBall = ball.owner?.team === 'home';

        for (const p of simPlayers) {
          if (p.cooldown > 0) p.cooldown -= dt;
          if (p.kickTimer > 0) p.kickTimer = Math.max(0, p.kickTimer - dt);
          if (p === controlled) continue;

          if (p.role === 'GK') {
            const tx = THREE.MathUtils.clamp(ball.x * 0.78, -GOAL_HALF_W - 0.6, GOAL_HALF_W + 0.6);
            const tz = p.team === 'home' ? -HALF_L + 2.2 : HALF_L - 2.2;
            p.vx = (tx - p.x) * 7.2;
            p.vz = (tz - p.z) * 7.2;
            // GK intercept/save radius
            if (!ball.owner && p.cooldown <= 0 && Math.hypot(ball.x - p.x, ball.z - p.z) < 2.3 && ball.y < GOAL_H + 0.5) {
              ball.owner = p;
            }
            if (ball.owner === p) {
              ball.owner = null;
              p.cooldown = 0.7;
              p.kickTimer = 0.25;
              ball.vx = (Math.random() - 0.5) * 10;
              ball.vz = p.team === 'home' ? 23 : -23;
              ball.vy = 3.6;
              mobileSound.playKick();
            }
            continue;
          }

          const distBall = Math.hypot(ball.x - p.x, ball.z - p.z);
          if (ball.owner === p && p.team === 'away') {
            if (p.z - -HALF_L < 22 && Math.random() < 0.045) {
              ball.owner = null;
              p.cooldown = 0.8;
              p.kickTimer = 0.28;
              ball.vx = ((Math.random() - 0.5) * 6.5 - ball.x) * 0.9;
              ball.vz = -22;
              ball.vy = 3.0;
              mobileSound.playKick();
            } else {
              p.vx = Math.sin(now * 0.002 + p.id) * 2.8;
              p.vz = -8.0;
            }
          } else if (p.team === 'away' && distBall < 15 && ball.owner?.team !== 'away') {
            const dx = ball.x - p.x;
            const dz = ball.z - p.z;
            const d = Math.max(Math.hypot(dx, dz), 0.1);
            p.vx = (dx / d) * 9.0;
            p.vz = (dz / d) * 9.0;
          } else if (p.team === 'home' && homeHasBall) {
            // Teammates make forward attacking support runs into open space
            const attackPush = p.role === 'ST' || p.role === 'LW' || p.role === 'RW' ? 15 : 9;
            const tx = THREE.MathUtils.clamp(p.baseX + ball.x * 0.22, -HALF_W + 3, HALF_W - 3);
            const tz = THREE.MathUtils.clamp(p.baseZ + ball.z * 0.35 + attackPush, -HALF_L + 6, HALF_L - 5);
            p.vx = (tx - p.x) * 2.4;
            p.vz = (tz - p.z) * 2.4;
          } else {
            const tx = THREE.MathUtils.clamp(p.baseX + ball.x * 0.25, -HALF_W + 2, HALF_W - 2);
            const tz = THREE.MathUtils.clamp(p.baseZ + ball.z * 0.35, -HALF_L + 3, HALF_L - 3);
            p.vx = (tx - p.x) * 2.0;
            p.vz = (tz - p.z) * 2.0;
          }
        }

        for (const p of simPlayers) {
          p.x = THREE.MathUtils.clamp(p.x + p.vx * dt, -HALF_W - 1, HALF_W + 1);
          p.z = THREE.MathUtils.clamp(p.z + p.vz * dt, -HALF_L - 1, HALF_L + 1);
          p.mesh.position.set(p.x, 0, p.z);
          const moveSpd = Math.hypot(p.vx, p.vz);
          if (moveSpd > 0.5) {
            p.mesh.rotation.y = Math.atan2(p.vx, p.vz);
            const swing = Math.sin(now * 0.016 + p.id) * Math.min(0.75, 0.25 + moveSpd * 0.045);
            p.leftLeg.rotation.x = swing;
            p.rightLeg.rotation.x = p.kickTimer > 0 ? -0.95 : -swing;
            p.leftArm.rotation.x = -swing * 0.7;
            p.rightArm.rotation.x = swing * 0.7;
          } else {
            p.leftLeg.rotation.x *= 0.85;
            p.rightLeg.rotation.x = p.kickTimer > 0 ? -0.95 : p.rightLeg.rotation.x * 0.85;
            p.leftArm.rotation.x *= 0.85;
            p.rightArm.rotation.x *= 0.85;
          }

          // Pickup loose ball: only controlled player, GKs, or away team (prevents AI teammates hijacking control)
          if (!ball.owner && p.cooldown <= 0 && (p === controlled || p.role === 'GK' || p.team === 'away')) {
            if (Math.hypot(ball.x - p.x, ball.z - p.z) < 1.3 && ball.y < 1.8) {
              ball.owner = p;
              p.cooldown = 0.85;
              setHasPossession(p === controlled);
            }
          } else if (ball.owner && ball.owner.team !== p.team && p.cooldown <= 0 && ball.owner.cooldown <= 0) {
            if (Math.hypot(ball.x - p.x, ball.z - p.z) < 0.85) {
              ball.owner.cooldown = 1.1;
              ball.owner = p;
              p.cooldown = 0.9;
              if (p.team === 'home' && p.role !== 'GK') {
                controlled = p;
                syncActiveHud(p);
                setHasPossession(true);
              } else {
                setHasPossession(false);
              }
            }
          }
        }

        if (ball.owner) {
          stats.totalPoss += 1;
          if (ball.owner.team === 'home') stats.homePoss += 1;
          ball.x = ball.owner.x + Math.sin(ball.owner.mesh.rotation.y) * 0.9;
          ball.z = ball.owner.z + Math.cos(ball.owner.mesh.rotation.y) * 0.9;
          ball.y = 0.3;
          ballMesh.rotation.x += Math.hypot(ball.owner.vx, ball.owner.vz) * dt * 2.5;
        } else {
          ball.vy -= 18 * dt;
          ball.x += ball.vx * dt;
          ball.y += ball.vy * dt;
          ball.z += ball.vz * dt;
          ballMesh.rotation.x += ball.vz * dt * 2.2;
          ballMesh.rotation.z -= ball.vx * dt * 2.2;
          if (ball.y <= 0.3) {
            ball.y = 0.3;
            ball.vy = Math.abs(ball.vy) > 1.2 ? -ball.vy * 0.5 : 0;
            ball.vx *= 0.97;
            ball.vz *= 0.97;
          }

          if (ball.z > HALF_L && Math.abs(ball.x) < GOAL_HALF_W && ball.y < GOAL_H) {
            stats.homeGoals += 1;
            stats.scorers.push(controlled.id);
            setHomeScore(stats.homeGoals);
            crowdCheerBoost = 3.2;
            triggerConfetti(HALF_L);
            mobileSound.playGoalCheer();
            setBanner(`GOAL! ${controlled.name.toUpperCase()} (#${controlled.shirtNumber})!`);
            announceEvent(
              `GOAL! ${clubState.club.name} scores! #${controlled.shirtNumber} ${controlled.name}!`,
              `Goal! ${clubState.club.name} scores! Scored by ${controlled.name}, number ${controlled.shirtNumber}! What a goal!`,
              true
            );
            setTimeout(() => setBanner(null), 2200);
            resetPositions();
          } else if (ball.z < -HALF_L && Math.abs(ball.x) < GOAL_HALF_W && ball.y < GOAL_H) {
            stats.awayGoals += 1;
            setAwayScore(stats.awayGoals);
            crowdCheerBoost = 2.2;
            triggerConfetti(-HALF_L);
            mobileSound.playGoalCheer();
            setBanner(`GOAL! ${opponentName} SCORES!`);
            announceEvent(
              `GOAL! ${opponentName} scores!`,
              `Goal! ${opponentName} finds the back of the net!`,
              true
            );
            setTimeout(() => setBanner(null), 2200);
            resetPositions();
          } else if (Math.abs(ball.x) > HALF_W || Math.abs(ball.z) > HALF_L) {
            ball.x = THREE.MathUtils.clamp(ball.x, -HALF_W + 2, HALF_W - 2);
            ball.z = THREE.MathUtils.clamp(ball.z, -HALF_L + 4, HALF_L - 4);
            ball.vx = 0;
            ball.vz = 0;
            ball.vy = 0;
          }
        }

        ballMesh.position.set(ball.x, ball.y, ball.z);
        ballShadow.position.set(ball.x, 0.03, ball.z);
        const shadowScale = Math.max(0.5, 1.0 - (ball.y - 0.3) * 0.12);
        ballShadow.scale.set(shadowScale, shadowScale, 1);
        activeRing.position.set(controlled.x, 0.04, controlled.z);

        // Animate 3D Stadium Audience (Mexican wave & goal celebration jump)
        if (crowdCheerBoost > 0) crowdCheerBoost = Math.max(0, crowdCheerBoost - dt);
        const isCelebrating = crowdCheerBoost > 0;
        const cheerAmp = isCelebrating ? 0.65 : 0.16;
        const cheerSpeed = isCelebrating ? 0.016 : 0.0045;
        for (let i = 0; i < crowdPositions.length; i++) {
          const cp = crowdPositions[i];
          const wave = Math.abs(Math.sin(now * cheerSpeed + cp.phase)) * cheerAmp;
          const jumpScale = isCelebrating ? 1.0 + wave * 0.35 : 1.0;
          dummy.position.set(cp.x, cp.y + wave, cp.z);
          dummy.scale.set(1, jumpScale, 1);
          dummy.rotation.set(0, 0, 0);
          dummy.updateMatrix();
          crowdBodyMesh.setMatrixAt(i, dummy.matrix);

          dummy.position.set(cp.x, cp.y + wave + 0.72 * jumpScale, cp.z);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          crowdHeadMesh.setMatrixAt(i, dummy.matrix);
        }
        crowdBodyMesh.instanceMatrix.needsUpdate = true;
        crowdHeadMesh.instanceMatrix.needsUpdate = true;

        // Animate 3D Goal Celebration Confetti
        if (confettiTimer > 0) {
          confettiTimer = Math.max(0, confettiTimer - dt);
          for (let i = 0; i < CONFETTI_COUNT; i++) {
            const cp = confettiParticles[i];
            cp.vy -= 5.5 * dt;
            cp.x += cp.vx * dt;
            cp.y += cp.vy * dt;
            cp.z += cp.vz * dt;
            cp.rot += dt * 6;
            if (cp.y < 0.05) cp.y = 0.05;
            dummy.position.set(cp.x, cp.y, cp.z);
            dummy.rotation.set(cp.rot, cp.rot * 0.7, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();
            confettiMesh.setMatrixAt(i, dummy.matrix);
          }
          confettiMesh.instanceMatrix.needsUpdate = true;
        } else {
          for (let i = 0; i < CONFETTI_COUNT; i++) {
            dummy.position.set(0, -20, 0);
            dummy.updateMatrix();
            confettiMesh.setMatrixAt(i, dummy.matrix);
          }
          confettiMesh.instanceMatrix.needsUpdate = true;
        }
      }

      const zf = zoomRef.current;
      if (camRef.current === 'full') {
        // Full-pitch horizontal view showing both goals & entire stadium
        camera.position.lerp(new THREE.Vector3(64 * zf, 40 * zf, ball.z * 0.12), 0.08);
        camera.lookAt(0, 0, ball.z * 0.25);
      } else if (camRef.current === 'broadcast') {
        camera.position.lerp(
          new THREE.Vector3(38 * zf, 21 * zf, THREE.MathUtils.clamp(ball.z * 0.55, -24, 24)),
          0.08
        );
        camera.lookAt(ball.x * 0.3, 0, ball.z * 0.72);
      } else if (camRef.current === 'pro') {
        camera.position.lerp(new THREE.Vector3(ball.x * 0.5, 14 * zf, ball.z - 20 * zf), 0.08);
        camera.lookAt(ball.x * 0.4, 0, ball.z + 12);
      } else {
        camera.position.lerp(new THREE.Vector3(controlled.x + 3.2, 2.8, controlled.z - 5.5), 0.1);
        camera.lookAt(controlled.x, 1.4, controlled.z + 2);
      }

      renderer.render(scene, camera);
      gl.endFrameEXP();
    };

    renderLoop();
  };

  return (
    <View
      style={styles.container}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > height && !isLandscapeReady) {
          setIsLandscapeReady(true);
        }
      }}
    >
      <StatusBar hidden />
      {isLandscapeReady ? (
        <View style={styles.glView} {...fieldPanResponder.panHandlers}>
          <GLView style={styles.glView} onContextCreate={onContextCreate} />
        </View>
      ) : (
        <View style={[styles.glView, { alignItems: 'center', justifyContent: 'center' }]}>
          <Text style={{ color: '#f26419', fontWeight: '900', fontSize: 14 }}>
            Loading Full-Screen Landscape Pitch...
          </Text>
        </View>
      )}

      {/* Top Scoreboard (toggleable) */}
      {showHud ? (
        <View
          style={[
            styles.topBar,
            {
              top: Math.max(insets.top, 8) + 4,
              left: Math.max(insets.left, 14),
              right: Math.max(insets.right, 14),
            },
          ]}
        >
          <TouchableOpacity style={styles.smallBtn} onPress={onExit}>
            <Text style={styles.smallBtnText}>Exit</Text>
          </TouchableOpacity>

          <View style={styles.scoreboard}>
            <Text style={styles.teamCode}>{clubState.club.short_code}</Text>
            <Text style={styles.scoreText}>
              {homeScore} - {awayScore}
            </Text>
            <Text style={styles.teamCode}>{opponentName.slice(0, 3).toUpperCase()}</Text>
            <Text style={styles.minuteText}>{minute}&apos;</Text>
          </View>

          <View style={styles.topRight}>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => {
                const next = !muted;
                setMuted(next);
                mobileSound.setMuted(next);
              }}
            >
              <Text style={styles.smallBtnText}>{muted ? 'Muted' : 'Sound'}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => setZoomScale((z) => Math.max(0.65, Number((z - 0.15).toFixed(2))))}
            >
              <Text style={styles.smallBtnText}>Zoom +</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() => setZoomScale((z) => Math.min(1.55, Number((z + 0.15).toFixed(2))))}
            >
              <Text style={styles.smallBtnText}>Zoom -</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.smallBtn} onPress={() => setShowHud(false)}>
              <Text style={styles.smallBtnText}>Hide</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.smallBtn}
              onPress={() =>
                setCameraMode((c) =>
                  c === 'full' ? 'broadcast' : c === 'broadcast' ? 'pro' : c === 'pro' ? 'close' : 'full'
                )
              }
            >
              <Text style={styles.smallBtnText}>
                {cameraMode === 'full'
                  ? 'Full'
                  : cameraMode === 'broadcast'
                  ? 'Cam'
                  : cameraMode === 'pro'
                  ? 'Pro'
                  : 'Close'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.pauseBtn} onPress={() => setPaused((p) => !p)}>
              <Text style={styles.pauseText}>{paused ? 'Play' : 'Pause'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <TouchableOpacity
          style={[styles.showHudBtn, { top: Math.max(insets.top, 8) + 4, right: Math.max(insets.right, 14) }]}
          onPress={() => setShowHud(true)}
        >
          <Text style={styles.smallBtnText}>Menu</Text>
        </TouchableOpacity>
      )}

      {showHud && (
        <View style={[styles.announcerBar, { top: Math.max(insets.top, 8) + 46 }]}>
          <Text style={styles.announcerBadge}>PA LIVE</Text>
          <Text style={styles.announcerText} numberOfLines={1}>
            {announcement}
          </Text>
        </View>
      )}

      {banner && (
        <View style={[styles.banner, { top: Math.max(insets.top, 8) + 76 }]}>
          <Text style={styles.bannerText}>{banner}</Text>
        </View>
      )}

      {/* Active Real Player HUD (Name, Position, Shirt #, OVR & Stamina) */}
      {showHud && (
        <View
          style={[
            styles.activeTag,
            {
              bottom: Math.max(insets.bottom, 12) + 146,
              left: Math.max(insets.left, 16),
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            },
          ]}
        >
          <Image
            source={require('../../assets/player_face.jpg')}
            style={{ width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: '#f26419' }}
          />
          <View style={{ gap: 2 }}>
            <Text style={styles.activeTagText}>
              #{activeInfo.num} {activeInfo.name} · {activeInfo.role} ({activeInfo.ovr})
            </Text>
            <View style={{ width: 110, height: 4, backgroundColor: '#1e293b', borderRadius: 2, overflow: 'hidden' }}>
              <View
                style={{
                  width: `${activeStamina}%`,
                  height: '100%',
                  backgroundColor: activeStamina > 30 ? '#34d399' : '#f87171',
                }}
              />
            </View>
          </View>
        </View>
      )}

      {/* Bottom Touch Controls: Virtual Joystick + Action Buttons */}
      <View
        style={[
          styles.controlsRow,
          {
            bottom: Math.max(insets.bottom, 12) + 6,
            left: Math.max(insets.left, 18),
            right: Math.max(insets.right, 18),
          },
        ]}
        pointerEvents="box-none"
      >
        {/* 4-Way Directional Arrow Controls (Front / Back / Left / Right) */}
        <View style={styles.dpadWrap}>
          <View style={styles.dpadRow}>
            <TouchableOpacity
              activeOpacity={0.75}
              style={[styles.arrowBtn, dirPressed.up && styles.arrowBtnActive]}
              onPressIn={() => setDirection('up', true)}
              onPressOut={() => setDirection('up', false)}
            >
              <Text style={[styles.arrowText, dirPressed.up && styles.arrowTextActive]}>▲</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.dpadRow}>
            <TouchableOpacity
              activeOpacity={0.75}
              style={[styles.arrowBtn, dirPressed.left && styles.arrowBtnActive]}
              onPressIn={() => setDirection('left', true)}
              onPressOut={() => setDirection('left', false)}
            >
              <Text style={[styles.arrowText, dirPressed.left && styles.arrowTextActive]}>◀</Text>
            </TouchableOpacity>
            <View style={styles.dpadCenter} />
            <TouchableOpacity
              activeOpacity={0.75}
              style={[styles.arrowBtn, dirPressed.right && styles.arrowBtnActive]}
              onPressIn={() => setDirection('right', true)}
              onPressOut={() => setDirection('right', false)}
            >
              <Text style={[styles.arrowText, dirPressed.right && styles.arrowTextActive]}>▶</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.dpadRow}>
            <TouchableOpacity
              activeOpacity={0.75}
              style={[styles.arrowBtn, dirPressed.down && styles.arrowBtnActive]}
              onPressIn={() => setDirection('down', true)}
              onPressOut={() => setDirection('down', false)}
            >
              <Text style={[styles.arrowText, dirPressed.down && styles.arrowTextActive]}>▼</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.actionGrid}>
          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: '#1e293b' }]}
            onPressIn={() => {
              sprintRef.current = true;
            }}
            onPressOut={() => {
              sprintRef.current = false;
            }}
          >
            <Text style={styles.actionText}>SPRINT</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: '#2563eb' }]}
            onPress={() => actionsRef.current.pass()}
          >
            <Text style={styles.actionText}>PASS</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: hasPossession ? '#7c3aed' : '#0284c7' }]}
            onPress={() => actionsRef.current.skillOrSwitch()}
          >
            <Text style={styles.actionText}>{hasPossession ? 'SKILL' : 'SWITCH'}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: '#059669' }]}
            onPress={() => actionsRef.current.tackle()}
          >
            <Text style={styles.actionText}>TACKLE</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionBtn, { backgroundColor: '#f26419' }]}
            onPress={() => actionsRef.current.shoot()}
          >
            <Text style={[styles.actionText, { color: '#06152b' }]}>SHOOT</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Full Time Modal */}
      {fullTime && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalLabel}>FULL TIME</Text>
            <Text style={styles.modalScore}>
              {clubState.club.short_code} {homeScore} - {awayScore} {opponentName.slice(0, 3).toUpperCase()}
            </Text>
            {rewards && (
              <Text style={styles.modalRewards}>
                +{rewards.coins} Coins · +{rewards.gems} Gems · +{rewards.xp} Season XP
              </Text>
            )}
            <TouchableOpacity style={styles.modalBtn} onPress={onExit}>
              <Text style={styles.modalBtnText}>Return to Club Hub</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#06152b' },
  glView: { flex: 1 },
  topBar: {
    position: 'absolute',
    top: 42,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  scoreboard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(6,21,43,0.9)',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    gap: 8,
  },
  teamCode: { color: '#fff', fontWeight: '900', fontSize: 13 },
  scoreText: { color: '#f26419', fontWeight: '900', fontSize: 17 },
  minuteText: { color: '#34d399', fontWeight: '800', fontSize: 12, marginLeft: 4 },
  topRight: { flexDirection: 'row', gap: 6 },
  smallBtn: {
    backgroundColor: 'rgba(15,23,42,0.88)',
    borderWidth: 1,
    borderColor: '#475569',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  smallBtnText: { color: '#fff', fontWeight: '700', fontSize: 12 },
  pauseBtn: {
    backgroundColor: '#f26419',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  pauseText: { color: '#06152b', fontWeight: '900', fontSize: 12 },
  showHudBtn: {
    position: 'absolute',
    backgroundColor: 'rgba(15,23,42,0.75)',
    borderWidth: 1,
    borderColor: '#475569',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  announcerBar: {
    position: 'absolute',
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: 'rgba(6,21,43,0.86)',
    borderWidth: 1,
    borderColor: '#334155',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 4,
    maxWidth: '75%',
  },
  announcerBadge: {
    color: '#06152b',
    backgroundColor: '#34d399',
    fontWeight: '900',
    fontSize: 9,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
  },
  announcerText: { color: '#f8fafc', fontSize: 11, fontWeight: '700', flexShrink: 1 },
  banner: {
    position: 'absolute',
    top: 100,
    alignSelf: 'center',
    backgroundColor: '#f26419',
    paddingHorizontal: 22,
    paddingVertical: 8,
    borderRadius: 14,
  },
  bannerText: { color: '#06152b', fontWeight: '900', fontSize: 18 },
  activeTag: {
    position: 'absolute',
    bottom: 155,
    left: 16,
    backgroundColor: 'rgba(6,21,43,0.85)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#334155',
  },
  activeTagText: { color: '#f8fafc', fontSize: 11, fontWeight: '700' },
  controlsRow: {
    position: 'absolute',
    bottom: 24,
    left: 18,
    right: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  dpadWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  dpadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  dpadCenter: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    borderWidth: 1,
    borderColor: 'rgba(242, 100, 25, 0.4)',
  },
  arrowBtn: {
    width: 46,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.82)',
    borderWidth: 2,
    borderColor: '#f26419',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowBtnActive: {
    backgroundColor: '#f26419',
  },
  arrowText: {
    color: '#f26419',
    fontSize: 18,
    fontWeight: '900',
  },
  arrowTextActive: {
    color: '#06152b',
  },
  actionGrid: {
    width: 236,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    justifyContent: 'flex-end',
  },
  actionBtn: {
    width: 72,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  actionText: { color: '#fff', fontWeight: '900', fontSize: 11 },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(6,21,43,0.88)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    width: '100%',
    maxWidth: 340,
    backgroundColor: '#0f172a',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#f26419',
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  modalLabel: { color: '#f26419', fontWeight: '900', fontSize: 12, letterSpacing: 1.5 },
  modalScore: { color: '#fff', fontWeight: '900', fontSize: 24 },
  modalRewards: { color: '#fbbf24', fontWeight: '700', fontSize: 13 },
  modalBtn: {
    marginTop: 8,
    width: '100%',
    backgroundColor: '#f26419',
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
  },
  modalBtnText: { color: '#06152b', fontWeight: '900', fontSize: 14 },
});
