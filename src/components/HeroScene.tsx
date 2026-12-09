"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { ContactShadows, Environment, Float, Lightformer, RoundedBox } from "@react-three/drei";
import { useEffect, useMemo, useRef } from "react";
import type { MotionValue } from "motion/react";
import * as THREE from "three";

export interface SceneSheet {
  id: string;
  title: string;
  count: number;
  animateIn: boolean;
}

export interface ScenePending {
  id: string;
  title: string;
}

const ACCENT = "#c6f24e";
const SHEET_W = 1.55;
const SHEET_H = 2.0;
const HOVER = { y: 1.55, z: 0.55, rx: 0.95 };

/* ---------- textures drawn on a canvas (no network needed) ---------- */
function paperTexture(title: string, count: number, seed: number): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 620;
  c.height = 800;
  const g = c.getContext("2d")!;
  g.fillStyle = "#f6f5f1";
  g.fillRect(0, 0, c.width, c.height);
  // subtle paper grain
  for (let i = 0; i < 1400; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.025})`;
    g.fillRect(Math.random() * c.width, Math.random() * c.height, 2, 2);
  }
  g.fillStyle = "#111";
  g.font = "700 30px Arial, sans-serif";
  const t = title.length > 30 ? title.slice(0, 29) + "…" : title;
  g.fillText(t, 44, 78);
  g.fillStyle = "#6b6b6b";
  g.font = "400 22px Arial, sans-serif";
  g.fillText(`${count} questions`, 44, 112);
  g.fillStyle = "#d32f2f";
  g.fillRect(c.width - 120, 50, 76, 36);
  g.fillStyle = "#fff";
  g.font = "800 22px Arial, sans-serif";
  g.fillText("PDF", c.width - 106, 76);
  // question rows with A-D bubbles
  let y = 170;
  for (let r = 0; r < 6; r++) {
    g.fillStyle = "#2b2b2b";
    g.font = "600 20px Arial, sans-serif";
    g.fillText(`Q${r + 1}.`, 44, y);
    g.fillStyle = "#c9c9c4";
    const w = 260 + ((seed * 37 + r * 53) % 200);
    g.fillRect(100, y - 14, w, 10);
    g.fillRect(100, y + 8, w * 0.6, 10);
    const correct = (seed + r * 3) % 4;
    for (let k = 0; k < 4; k++) {
      const cx = 120 + k * 110;
      g.beginPath();
      g.arc(cx, y + 50, 15, 0, Math.PI * 2);
      if (k === correct) {
        g.fillStyle = "#1f1f1f";
        g.fill();
      } else {
        g.strokeStyle = "#8d8d88";
        g.lineWidth = 2;
        g.stroke();
      }
      g.fillStyle = "#555";
      g.font = "500 17px Arial, sans-serif";
      g.fillText("ABCD"[k], cx + 24, y + 56);
    }
    y += 104;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function letterTexture(letter: string, fg: string, bg: string): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = fg;
  g.font = "700 150px Arial, sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(letter, 128, 140);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/* ---------- a sheet of paper ---------- */
function Sheet({ sheet, index }: { sheet: SceneSheet; index: number }) {
  const ref = useRef<THREE.Group>(null);
  const tex = useMemo(() => paperTexture(sheet.title, sheet.count, index + 3), [sheet.title, sheet.count, index]);
  useEffect(() => () => tex.dispose(), [tex]);

  const rest = useMemo(() => {
    const r = Math.sin(index * 12.9898) * 43758.5453;
    const rand = r - Math.floor(r);
    return { y: 0.1 + index * 0.028, rz: (rand - 0.5) * 0.22, x: (rand - 0.5) * 0.16, z: 0.05 + (rand - 0.5) * 0.12 };
  }, [index]);

  const started = useRef(false);
  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    if (!started.current) {
      started.current = true;
      if (sheet.animateIn) {
        g.position.set(0, HOVER.y, HOVER.z);
        g.rotation.set(HOVER.rx, 0, 0);
      } else {
        g.position.set(rest.x, rest.y, rest.z);
        g.rotation.set(0, rest.rz, 0);
      }
    }
    const d = Math.min(dt, 0.05);
    g.position.x = THREE.MathUtils.damp(g.position.x, rest.x, 6, d);
    g.position.y = THREE.MathUtils.damp(g.position.y, rest.y, 7, d);
    g.position.z = THREE.MathUtils.damp(g.position.z, rest.z, 6, d);
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, 0, 7, d);
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, rest.rz, 5, d);
  });

  return (
    <group ref={ref}>
      <mesh castShadow receiveShadow>
        <boxGeometry args={[SHEET_W, 0.012, SHEET_H]} />
        <meshStandardMaterial color="#e9e8e3" roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.0065} receiveShadow>
        <planeGeometry args={[SHEET_W, SHEET_H]} />
        <meshStandardMaterial map={tex} roughness={0.9} />
      </mesh>
    </group>
  );
}

/* ---------- the sheet currently being read ---------- */
function PendingSheet({ p }: { p: ScenePending }) {
  const ref = useRef<THREE.Group>(null);
  const bar = useRef<THREE.Mesh>(null);
  const tex = useMemo(() => paperTexture(p.title, 0, 7), [p.title]);
  useEffect(() => () => tex.dispose(), [tex]);
  const t0 = useRef<number | null>(null);

  useFrame((state, dt) => {
    const g = ref.current;
    if (!g) return;
    const t = state.clock.elapsedTime;
    if (t0.current === null) {
      t0.current = t;
      g.position.set(0, 3.2, 1.6);
      g.rotation.set(1.3, 0.6, 0);
    }
    const d = Math.min(dt, 0.05);
    g.position.x = THREE.MathUtils.damp(g.position.x, 0, 5, d);
    g.position.y = THREE.MathUtils.damp(g.position.y, HOVER.y + Math.sin(t * 2) * 0.05, 5, d);
    g.position.z = THREE.MathUtils.damp(g.position.z, HOVER.z, 5, d);
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, HOVER.rx, 5, d);
    g.rotation.y = THREE.MathUtils.damp(g.rotation.y, Math.sin(t * 1.3) * 0.06, 5, d);
    if (bar.current) bar.current.position.z = Math.sin(t * 3) * (SHEET_H / 2 - 0.05);
  });

  return (
    <group ref={ref}>
      <mesh castShadow>
        <boxGeometry args={[SHEET_W, 0.012, SHEET_H]} />
        <meshStandardMaterial color="#e9e8e3" roughness={0.95} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.0065}>
        <planeGeometry args={[SHEET_W, SHEET_H]} />
        <meshStandardMaterial map={tex} roughness={0.9} />
      </mesh>
      <mesh ref={bar} rotation-x={-Math.PI / 2} position-y={0.012}>
        <planeGeometry args={[SHEET_W + 0.06, 0.05]} />
        <meshBasicMaterial color={ACCENT} transparent opacity={0.9} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ---------- desk tray ---------- */
function Tray() {
  const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: "#3a3a40", metalness: 0.5, roughness: 0.35 }), []);
  const W = 2.2;
  const D = 2.6;
  const H = 0.38;
  const T = 0.07;
  return (
    <group>
      <RoundedBox args={[W, 0.08, D]} radius={0.035} smoothness={4} position-y={0.0} castShadow receiveShadow material={mat} />
      <RoundedBox args={[W, H, T]} radius={0.03} smoothness={4} position={[0, H / 2, -D / 2 + T / 2]} castShadow receiveShadow material={mat} />
      <RoundedBox args={[T, H, D]} radius={0.03} smoothness={4} position={[-W / 2 + T / 2, H / 2, 0]} castShadow receiveShadow material={mat} />
      <RoundedBox args={[T, H, D]} radius={0.03} smoothness={4} position={[W / 2 - T / 2, H / 2, 0]} castShadow receiveShadow material={mat} />
      {/* low front lip with a lime label strip */}
      <RoundedBox args={[W, 0.16, T]} radius={0.03} smoothness={4} position={[0, 0.08, D / 2 - T / 2]} castShadow receiveShadow material={mat} />
      <mesh position={[0, 0.09, D / 2 + 0.001]}>
        <planeGeometry args={[0.7, 0.06]} />
        <meshBasicMaterial color={ACCENT} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ---------- floating answer tokens ---------- */
function Token({ letter, correct, position, delay }: { letter: string; correct?: boolean; position: [number, number, number]; delay: number }) {
  const tex = useMemo(() => letterTexture(correct ? "✓" : letter, correct ? "#0d1203" : "#e4e4e7", correct ? ACCENT : "#2a2a2f"), [letter, correct]);
  useEffect(() => () => tex.dispose(), [tex]);
  return (
    <Float speed={1.4 + delay} rotationIntensity={0.6} floatIntensity={0.9} floatingRange={[-0.08, 0.12]}>
      <group position={position} rotation={[0.35, -0.4 + delay, 0.1]}>
        <RoundedBox args={[0.46, 0.46, 0.12]} radius={0.08} smoothness={4} castShadow>
          <meshStandardMaterial color={correct ? ACCENT : "#2a2a2f"} metalness={0.2} roughness={0.4} />
        </RoundedBox>
        <mesh position-z={0.061}>
          <planeGeometry args={[0.36, 0.36]} />
          <meshBasicMaterial map={tex} toneMapped={false} />
        </mesh>
      </group>
    </Float>
  );
}

function Rig({ children, scroll }: { children: React.ReactNode; scroll?: MotionValue<number> }) {
  const ref = useRef<THREE.Group>(null);
  const { camera, pointer } = useThree();
  useEffect(() => {
    camera.lookAt(0, 0.45, 0);
  }, [camera]);
  useFrame((_, dt) => {
    if (!ref.current) return;
    const d = Math.min(dt, 0.05);
    const s = scroll?.get() ?? 0;
    ref.current.rotation.y = THREE.MathUtils.damp(ref.current.rotation.y, -0.32 + pointer.x * 0.22 + s * 0.9, 3, d);
    ref.current.rotation.x = THREE.MathUtils.damp(ref.current.rotation.x, -pointer.y * 0.06 + s * 0.45, 3, d);
    ref.current.position.y = THREE.MathUtils.damp(ref.current.position.y, -s * 0.6, 4, d);
  });
  return <group ref={ref}>{children}</group>;
}

export default function HeroScene({ sheets, pending, scroll, active = true }: { sheets: SceneSheet[]; pending: ScenePending[]; scroll?: MotionValue<number>; active?: boolean }) {
  const shown = sheets.slice(-12);
  return (
    <Canvas frameloop={active ? "always" : "never"} shadows dpr={[1, 1.75]} performance={{ min: 0.6 }} camera={{ position: [0, 3.3, 5.4], fov: 34 }} gl={{ antialias: true, alpha: true }} style={{ touchAction: "pan-y" }}>
      <ambientLight intensity={0.5} />
      <pointLight position={[-3, 3, 3]} intensity={6} color="#ffffff" />
      <directionalLight position={[3, 6, 4]} intensity={1.6} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} />
      <Rig scroll={scroll}>
        <Tray />
        {shown.map((s, i) => (
          <Sheet key={s.id} sheet={s} index={i} />
        ))}
        {pending[0] && <PendingSheet key={pending[0].id} p={pending[0]} />}
        <Token letter="A" position={[-1.75, 1.35, 0.2]} delay={0} />
        <Token letter="B" correct position={[1.8, 1.65, -0.2]} delay={0.3} />
        <Token letter="C" position={[1.55, 0.55, 1.0]} delay={0.6} />
        <Token letter="D" position={[-1.45, 0.4, 1.15]} delay={0.9} />
      </Rig>
      <ContactShadows position={[0, -0.05, 0]} opacity={0.55} scale={9} blur={2.4} far={2.5} resolution={256} />
      <Environment resolution={256}>
        <group rotation={[-Math.PI / 3, 0, 1]}>
          <Lightformer form="circle" intensity={3} rotation-x={Math.PI / 2} position={[0, 5, -9]} scale={2} />
          <Lightformer form="circle" intensity={1.5} rotation-y={Math.PI / 2} position={[-5, 1, -1]} scale={2} />
          <Lightformer form="rect" intensity={1.2} rotation-y={-Math.PI / 2} position={[10, 1, 0]} scale={[10, 2, 1]} />
        </group>
      </Environment>
    </Canvas>
  );
}
