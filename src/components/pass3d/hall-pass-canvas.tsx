"use client";

import { Environment, Lightformer, RoundedBox, Text, useTexture } from "@react-three/drei";
import { Canvas, type ThreeEvent, useFrame, useThree } from "@react-three/fiber";
import {
  BallCollider,
  CuboidCollider,
  Physics,
  RigidBody,
  type RapierRigidBody,
  useRopeJoint,
  useSphericalJoint
} from "@react-three/rapier";
import { MeshLineGeometry, MeshLineMaterial } from "meshline";
import { useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import type { PassView } from "@/lib/pass-types";

type HallPassCanvasProps = {
  displayCode: string;
  now: number;
  pass?: PassView;
  qrDataUrl?: string;
};

type DragOffset = THREE.Vector3 | false;

const scratchVector = new THREE.Vector3();
const scratchDirection = new THREE.Vector3();

export default function HallPassCanvas({ displayCode, now, pass, qrDataUrl }: HallPassCanvasProps) {
  return (
    <Canvas
      camera={{ fov: 35, position: [0, 0.25, 9.2] }}
      dpr={[1, 1.75]}
      fallback={<div className="p-6 text-sm">3D preview unavailable.</div>}
      gl={{ alpha: true, antialias: true }}
    >
      <color args={["#050505"]} attach="background" />
      <ambientLight intensity={0.65} />
      <directionalLight color="#ffffff" intensity={3.6} position={[3.2, 4.2, 4.8]} />
      <directionalLight color="#d6d6d0" intensity={1.4} position={[-3, -1.5, 3]} />
      <Environment background={false} blur={0.7}>
        <Lightformer
          color="white"
          intensity={3}
          position={[0, -2, 6]}
          rotation={[0, 0, Math.PI / 4]}
          scale={[8, 0.18, 1]}
        />
        <Lightformer
          color="white"
          intensity={5}
          position={[-3.5, 1.4, 5]}
          rotation={[0, 0, -Math.PI / 5]}
          scale={[5, 0.14, 1]}
        />
        <Lightformer
          color="#8c8c86"
          intensity={3}
          position={[4, 2.2, 4]}
          rotation={[0, 0, Math.PI / 6]}
          scale={[5, 0.2, 1]}
        />
      </Environment>
      <Physics gravity={[0, -24, 0]} interpolate timeStep={1 / 60}>
        <BadgeRig displayCode={displayCode} now={now} pass={pass} qrDataUrl={qrDataUrl} />
      </Physics>
    </Canvas>
  );
}

function BadgeRig({ displayCode, now, pass, qrDataUrl }: HallPassCanvasProps) {
  const bandRef = useRef<THREE.Mesh>(null);
  const fixedRef = useRef<RapierRigidBody>(null!);
  const jointOneRef = useRef<RapierRigidBody>(null!);
  const jointTwoRef = useRef<RapierRigidBody>(null!);
  const jointThreeRef = useRef<RapierRigidBody>(null!);
  const cardRef = useRef<RapierRigidBody>(null!);
  const { size } = useThree();
  const [hovered, setHovered] = useState(false);
  const [dragged, setDragged] = useState<DragOffset>(false);
  const curveRef = useRef(createLanyardCurve());
  const lineGeometry = useMemo(() => new MeshLineGeometry(), []);
  const lineMaterial = useMemo(() => {
    const material = new MeshLineMaterial({
        color: new THREE.Color("#141414"),
        lineWidth: 0.14,
        resolution: new THREE.Vector2(size.width, size.height)
      });
    material.depthTest = false;
    return material;
  }, [size.height, size.width]);

  useRopeJoint(fixedRef, jointOneRef, [
    [0, 0, 0],
    [0, 0, 0],
    0.74
  ]);
  useRopeJoint(jointOneRef, jointTwoRef, [
    [0, 0, 0],
    [0, 0, 0],
    0.74
  ]);
  useRopeJoint(jointTwoRef, jointThreeRef, [
    [0, 0, 0],
    [0, 0, 0],
    0.74
  ]);
  useSphericalJoint(jointThreeRef, cardRef, [
    [0, 0, 0],
    [0, 1.38, 0]
  ]);

  useEffect(() => {
    lineMaterial.resolution.set(size.width, size.height);
  }, [lineMaterial, size.height, size.width]);

  useEffect(() => {
    if (!hovered) return;
    document.body.style.cursor = dragged ? "grabbing" : "grab";
    return () => {
      document.body.style.cursor = "auto";
    };
  }, [dragged, hovered]);

  useFrame((state, delta) => {
    const card = cardRef.current;
    const fixed = fixedRef.current;
    const jointOne = jointOneRef.current;
    const jointTwo = jointTwoRef.current;
    const jointThree = jointThreeRef.current;

    if (!card || !fixed || !jointOne || !jointTwo || !jointThree) return;

    if (dragged) {
      scratchVector.set(state.pointer.x, state.pointer.y, 0.5).unproject(state.camera);
      scratchDirection.copy(scratchVector).sub(state.camera.position).normalize();
      scratchVector.add(scratchDirection.multiplyScalar(state.camera.position.length()));
      [card, jointOne, jointTwo, jointThree, fixed].forEach((body) => body.wakeUp());
      card.setNextKinematicTranslation({
        x: scratchVector.x - dragged.x,
        y: scratchVector.y - dragged.y,
        z: scratchVector.z - dragged.z
      });
    }

    const jointOnePosition = getSmoothedJointPosition(jointOne, delta);
    const jointTwoPosition = getSmoothedJointPosition(jointTwo, delta);

    const curve = curveRef.current;
    if (!curve) return;

    curve.points[0].copy(vectorFromBody(jointThree));
    curve.points[1].copy(jointTwoPosition);
    curve.points[2].copy(jointOnePosition);
    curve.points[3].copy(vectorFromBody(fixed));
    lineGeometry.setPoints(curve.getPoints(36));

    const angularVelocity = card.angvel();
    const rotation = card.rotation();
    card.setAngvel(
      {
        x: angularVelocity.x,
        y: angularVelocity.y - rotation.y * 0.25,
        z: angularVelocity.z
      },
      true
    );
  });

  function handlePointerDown(event: ThreeEvent<PointerEvent>) {
    const card = cardRef.current;
    if (!card) return;

    event.stopPropagation();
    (event.target as HTMLElement | null)?.setPointerCapture(event.pointerId);
    const cardPosition = vectorFromBody(card);
    setDragged(new THREE.Vector3().copy(event.point).sub(cardPosition));
  }

  function handlePointerUp(event: ThreeEvent<PointerEvent>) {
    event.stopPropagation();
    (event.target as HTMLElement | null)?.releasePointerCapture(event.pointerId);
    setDragged(false);
  }

  const segmentProps = {
    angularDamping: 2,
    canSleep: true,
    colliders: false as const,
    linearDamping: 2,
    type: "dynamic" as const
  };

  return (
    <group position={[0, 0.75, 0]}>
      <RigidBody ref={fixedRef} colliders={false} position={[0, 2.25, 0]} type="fixed" />
      <RigidBody ref={jointOneRef} {...segmentProps} position={[-0.65, 1.55, 0]}>
        <BallCollider args={[0.08]} />
      </RigidBody>
      <RigidBody ref={jointTwoRef} {...segmentProps} position={[0.2, 0.95, 0]}>
        <BallCollider args={[0.08]} />
      </RigidBody>
      <RigidBody ref={jointThreeRef} {...segmentProps} position={[0.45, 0.2, 0]}>
        <BallCollider args={[0.08]} />
      </RigidBody>

      <mesh ref={bandRef} renderOrder={10}>
        <primitive attach="geometry" object={lineGeometry} />
        <primitive attach="material" object={lineMaterial} />
      </mesh>

      <RigidBody
        ref={cardRef}
        angularDamping={3.5}
        colliders={false}
        linearDamping={3.5}
        position={[0, -1.08, 0]}
        type={dragged ? "kinematicPosition" : "dynamic"}
      >
        <CuboidCollider args={[1.08, 1.48, 0.09]} />
        <group
          onPointerDown={handlePointerDown}
          onPointerOut={() => setHovered(false)}
          onPointerOver={() => setHovered(true)}
          onPointerUp={handlePointerUp}
          position={[0, 0, 0]}
        >
          <BadgeCard displayCode={displayCode} now={now} pass={pass} qrDataUrl={qrDataUrl} />
        </group>
      </RigidBody>
    </group>
  );
}

function BadgeCard({ displayCode, now, pass, qrDataUrl }: HallPassCanvasProps) {
  const remaining =
    pass?.dueAt && ["active", "overdue"].includes(pass.status)
      ? Math.max(0, pass.dueAt - now)
      : undefined;
  const status = pass?.status ?? "ready";
  const statusColor =
    status === "overdue" ? "#ff5a4f" : status === "active" ? "#d7ff55" : "#f2f2ec";
  const minutes =
    formatDuration(remaining ?? (pass?.durationSecs ?? 0) * 1000);
  const studentName = pass?.studentName ?? "Not issued";

  return (
    <group scale={1.04}>
      <mesh position={[0, 1.58, 0.08]}>
        <torusGeometry args={[0.28, 0.035, 16, 48]} />
        <meshStandardMaterial color="#050505" metalness={0.9} roughness={0.18} />
      </mesh>
      <mesh position={[0, 1.37, 0.09]}>
        <cylinderGeometry args={[0.06, 0.075, 0.34, 24]} />
        <meshStandardMaterial color="#050505" metalness={0.85} roughness={0.2} />
      </mesh>
      <mesh position={[0, 1.2, 0.1]}>
        <torusGeometry args={[0.16, 0.026, 12, 36]} />
        <meshStandardMaterial color="#070707" metalness={0.85} roughness={0.2} />
      </mesh>

      <RoundedBox args={[2.24, 2.96, 0.18]} radius={0.11} smoothness={12}>
        <meshPhysicalMaterial
          clearcoat={1}
          clearcoatRoughness={0.16}
          color="#030303"
          metalness={0.35}
          roughness={0.34}
        />
      </RoundedBox>
      <mesh position={[0.06, -0.08, 0.112]}>
        <boxGeometry args={[1.52, 2.26, 0.01]} />
        <meshBasicMaterial color="#111111" opacity={0.22} transparent />
      </mesh>
      {qrDataUrl && <BadgeQr dataUrl={qrDataUrl} />}

      <BadgeText color="#f6f6f2" fontSize={0.12} position={[-0.88, -1.19, 0.15]}>
        Hallio Pass
      </BadgeText>
      <BadgeText color="#8b8b84" fontSize={0.07} position={[-0.86, 0.9, 0.15]}>
        PASS CODE
      </BadgeText>
      <BadgeText color={statusColor} fontSize={0.3} position={[-0.86, 0.58, 0.15]}>
        {displayCode}
      </BadgeText>
      <BadgeText
        color="#f4f4ef"
        fontSize={studentName.length > 13 ? 0.17 : 0.2}
        maxWidth={0.98}
        position={[-0.86, -0.48, 0.15]}
      >
        {studentName}
      </BadgeText>
      <BadgeText color="#f4f4ef" fontSize={0.085} position={[-0.86, -0.86, 0.15]}>
        {pass ? `${pass.destination} @ ${pass.schoolStudentId}` : "Issue @ Hallio"}
      </BadgeText>
      <BadgeText color="#8b8b84" fontSize={0.065} position={[-0.86, -0.98, 0.15]}>
        {status.toUpperCase()}
      </BadgeText>
      <BadgeText color="#f4f4ef" fontSize={0.085} position={[0.62, -0.98, 0.15]}>
        {pass ? `${Math.round(pass.durationSecs / 60)} MIN` : "SECURE"}
      </BadgeText>
      <BadgeText color="#8b8b84" fontSize={0.065} position={[0.62, 1.12, 0.15]}>
        TIME
      </BadgeText>
      <BadgeText color="#f4f4ef" fontSize={0.16} position={[0.62, 0.93, 0.15]}>
        {minutes}
      </BadgeText>
    </group>
  );
}

function BadgeQr({ dataUrl }: { dataUrl: string }) {
  const texture = useTexture(dataUrl);

  return (
    <RoundedBox args={[0.68, 0.68, 0.012]} position={[0.66, -0.57, 0.15]} radius={0.055} smoothness={8}>
      <meshBasicMaterial map={texture} toneMapped={false} />
    </RoundedBox>
  );
}

function formatDuration(milliseconds: number) {
  const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${String(Math.floor(totalSeconds / 60)).padStart(2, "0")}:${String(totalSeconds % 60).padStart(2, "0")}`;
}

function BadgeText({
  children,
  color,
  fontSize,
  maxWidth = 1.35,
  position
}: {
  children: string;
  color: string;
  fontSize: number;
  maxWidth?: number;
  position: [number, number, number];
}) {
  return (
    <Text
      anchorX="left"
      anchorY="middle"
      color={color}
      fontSize={fontSize}
      fontWeight={700}
      maxWidth={maxWidth}
      overflowWrap="normal"
      position={position}
    >
      {children}
    </Text>
  );
}

function vectorFromBody(body: RapierRigidBody) {
  const position = body.translation();
  return new THREE.Vector3(position.x, position.y, position.z);
}

function createLanyardCurve() {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3()
  ]);
  curve.curveType = "chordal";
  return curve;
}

function getSmoothedJointPosition(body: RapierRigidBody, delta: number) {
  const current = vectorFromBody(body);
  const bodyWithSmoothing = body as RapierRigidBody & { lerped?: THREE.Vector3 };

  if (!bodyWithSmoothing.lerped) {
    bodyWithSmoothing.lerped = current.clone();
  }

  const distance = bodyWithSmoothing.lerped.distanceTo(current);
  const clampedDistance = Math.max(0.1, Math.min(1, distance));
  bodyWithSmoothing.lerped.lerp(current, delta * (10 + clampedDistance * 40));

  return bodyWithSmoothing.lerped;
}
