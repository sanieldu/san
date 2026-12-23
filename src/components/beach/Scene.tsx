"use client";

import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { type RefObject, useEffect, useMemo, useRef } from "react";
import {
  Color, DoubleSide, type Group, LatheGeometry, MeshLambertMaterial, type PerspectiveCamera,
  Plane, ShaderMaterial, Vector2, Vector3, Vector4, type AmbientLight, type DirectionalLight,
} from "three";
import { blend, newMoment } from "./day";
import { readDay } from "./scroll";
import { fragmentShader, vertexShader } from "./shader";

const RINGS = 4;
const RAD = Math.PI / 180;

/** What the buoy's button tells the scene. pull runs from 0 (floating) to 1 (held under). */
export type BuoyInput = { pull: number };

type Props = {
  lite: boolean;
  buoy: RefObject<BuoyInput>;
  button: RefObject<HTMLButtonElement | null>;
  onReady: () => void;
};

function World({ lite, buoy, button, onReady }: Props) {
  const now = useMemo(newMoment, []);
  const s = useRef({ t: -1, time: 20, y: 0, v: 0, tilt: 0, tiltV: 0, frames: 0, ring: 0, under: false });
  const group = useRef<Group>(null);
  const sunLight = useRef<DirectionalLight>(null);
  const ambient = useRef<AmbientLight>(null);
  const point = useMemo(() => new Vector3(), []);
  const camera = useThree((x) => x.camera) as PerspectiveCamera;

  const sea = useMemo(
    () =>
      new ShaderMaterial({
        vertexShader, fragmentShader, depthTest: false, depthWrite: false,
        defines: { OCTAVES: lite ? 4 : 6, RINGS },
        uniforms: {
          uTime: { value: 0 }, uTan: { value: 1 }, uAspect: { value: 1 }, uPixel: { value: 0.001 },
          uCam: { value: now.pos }, uSunDir: { value: now.sun },
          uRight: { value: new Vector3() }, uUp: { value: new Vector3() }, uForward: { value: new Vector3() },
          uSkyTop: { value: now.skyTop }, uSkyMid: { value: now.skyMid }, uSkyLow: { value: now.skyLow },
          uDeep: { value: now.deep }, uShallow: { value: now.shallow }, uLight: { value: now.light },
          uSand: { value: new Color("#e8e2d6") }, uFoam: { value: new Color("#f7fbfc") },
          uDisc: { value: 0 }, uGlint: { value: 0 }, uHaze: { value: 0 }, uWaves: { value: 1 }, uDay: { value: 1 }, uSurf: { value: 1 },
          uBuoy: { value: new Vector3() }, uCoral: { value: new Color("#e85c46") },
          uRings: { value: Array.from({ length: RINGS }, () => new Vector4(0, 0, 0, 0)) },
        },
      }),
    [lite, now],
  );

  const parts = useMemo(() => {
    const waterline = [new Plane(new Vector3(0, 1, 0), 0)];
    const shape = (pts: number[][]) => new LatheGeometry(pts.map(([x, y]) => new Vector2(x, y)), 40);
    const paint = (color: string, extra = {}) =>
      new MeshLambertMaterial({ color, side: DoubleSide, clippingPlanes: waterline, ...extra });
    return {
      base: shape([[0, -0.7], [0.7, -0.55], [0.95, -0.15], [0.96, 0.2], [0.9, 0.55]]),
      top: shape([[0.9, 0.55], [0.78, 1.0], [0.55, 1.45], [0.28, 1.75], [0.2, 1.8]]),
      cap: shape([[0.2, 1.8], [0.2, 2.1], [0, 2.1]]),
      white: paint("#f7fbfc"), coral: paint("#e85c46"), navy: paint("#0c2338"),
    };
  }, []);

  useEffect(() => () => {
    sea.dispose();
    Object.values(parts).forEach((p) => p.dispose());
  }, [sea, parts]);

  useFrame(({ gl, size }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const st = s.current;
    const u = sea.uniforms;
    st.time += dt;

    // Follow the scroll with a short glide
    const target = readDay();
    st.t = st.t < 0 ? target : st.t + (target - st.t) * (1 - Math.exp(-dt * 7));
    blend(st.t, now);

    // Camera
    const portrait = size.width < size.height;
    const fov = portrait ? 58 : 45;
    if (camera.fov !== fov) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(now.pos);
    camera.position.x += Math.sin(st.time * 0.11) * 0.25;
    camera.position.y += Math.sin(st.time * 0.17) * 0.08;
    camera.rotation.set(now.pitch * RAD, -now.yaw * RAD, 0, "YXZ");
    camera.updateMatrixWorld();
    camera.matrixWorld.extractBasis(u.uRight.value, u.uUp.value, u.uForward.value);
    u.uForward.value.negate();
    u.uCam.value = camera.position;
    u.uTan.value = Math.tan((fov / 2) * RAD);
    u.uAspect.value = size.width / size.height;
    u.uPixel.value = (2 * u.uTan.value) / (size.height * gl.getPixelRatio());
    u.uTime.value = st.time;
    u.uDisc.value = now.disc;
    u.uGlint.value = now.glint;
    u.uHaze.value = now.haze;
    u.uWaves.value = now.waves;
    u.uDay.value = now.day;
    u.uSurf.value = now.surf;
    sunLight.current?.position.set(now.sun.x * 10 + 6, now.sun.y * 10 + 6, 8);
    sunLight.current?.color.set("#ffffff").lerp(now.light, 0.4);
    if (sunLight.current) sunLight.current.intensity = 2.2 * now.day;
    if (ambient.current) ambient.current.intensity = 0.5 + 1.2 * now.day;

    // Buoy: a spring that wants to float
    const rings: Vector4[] = u.uRings.value;
    for (const r of rings) if (r.w > 0) { r.z += dt; if (r.z > 7) r.w = 0; }
    const x = portrait ? 5.6 : 14;
    const z = -34;
    const rest = Math.sin(st.time * 0.9) * 0.12 * now.waves;
    const want = rest - buoy.current.pull * 2.5;
    const stiff = buoy.current.pull > 0 ? 160 : 46;
    const damp = buoy.current.pull > 0 ? 22 : 2.6;
    st.v += ((want - st.y) * stiff - st.v * damp) * dt;
    st.y += st.v * dt;
    st.tiltV += (-st.tilt * 26 - st.tiltV * 1.8) * dt;
    st.tilt += st.tiltV * dt;
    const under = st.y < -0.9;
    if (under !== st.under) {
      st.under = under;
      rings[st.ring++ % RINGS].set(x, z, 0, under ? 0.35 : 0.8);
      if (!under) st.tiltV += st.v * 0.16;
    }
    if (group.current) {
      group.current.position.set(x, st.y, z);
      u.uBuoy.value.copy(group.current.position);
      group.current.rotation.set(Math.sin(st.time * 0.7) * 0.05, 0, st.tilt + Math.sin(st.time * 0.8) * 0.07 * now.waves);
    }
    // Keep the real HTML button on top of the drawn buoy
    if (button.current) {
      point.set(x, 0.6, z).project(camera);
      const visible = Math.abs(point.x) < 1 && Math.abs(point.y) < 1;
      button.current.style.visibility = visible ? "visible" : "hidden";
      button.current.style.transform =
        `translate(${((point.x + 1) / 2) * size.width}px, ${((1 - point.y) / 2) * size.height}px) translate(-50%, -50%)`;
    }

    if (++st.frames === 2) onReady();
  });

  return (
    <>
      <ambientLight ref={ambient} />
      <directionalLight ref={sunLight} />
      <mesh material={sea} frustumCulled={false} renderOrder={-1}>
        <planeGeometry args={[2, 2]} />
      </mesh>
      <group ref={group} scale={0.75}>
        <mesh geometry={parts.base} material={parts.white} />
        <mesh geometry={parts.top} material={parts.coral} />
        <mesh geometry={parts.cap} material={parts.navy} />
      </group>
    </>
  );
}

export default function Scene({ running, ...props }: Props & { running: boolean }) {
  return (
    <Canvas
      flat
      dpr={[1, props.lite ? 1.5 : 2]}
      frameloop={running ? "always" : "never"}
      camera={{ fov: 45, near: 0.1, far: 400 }}
      gl={{ antialias: !props.lite, alpha: false, powerPreference: "low-power" }}
      onCreated={({ gl }) => { gl.localClippingEnabled = true; }}
      events={undefined}
    >
      <World {...props} />
    </Canvas>
  );
}
