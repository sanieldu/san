import { Color, Vector3 } from "three";

/**
 * The five moments of the day. Scrolling blends from each one to the next,
 * so there is a single camera path and a single change of light.
 *
 * pos:   where the camera is [x, height, z]. The shoreline runs near z = 0, sea is negative z.
 * pitch: degrees looking up (+) or down (-). yaw: degrees looking right (+) or left (-).
 */
const MOMENTS = {
  morning: {
    pos: [0, 9, 4], pitch: 5, yaw: 0,
    skyTop: "#cfe6f1", skyMid: "#e4f1f7", skyLow: "#f7fbfc",
    deep: "#5fa9c4", shallow: "#a9dbe4", light: "#ffffff",
    sun: [0.42, 0.3, -1], disc: 0, glint: 0.35, haze: 0.85, waves: 0.75, surf: 0.1, day: 1,
  },
  midday: {
    pos: [-1, 3, -1], pitch: 4, yaw: 3,
    skyTop: "#a9d5e8", skyMid: "#c4e3f0", skyLow: "#e6f2f7",
    deep: "#17709a", shallow: "#6fcbd6", light: "#ffffff",
    sun: [0.3, 1.2, -1], disc: 0, glint: 0.5, haze: 0.35, waves: 1, surf: 0.25, day: 1,
  },
  afternoon: {
    pos: [3, 7.5, 19], pitch: -14, yaw: -5,
    skyTop: "#b9dcea", skyMid: "#d3e8f1", skyLow: "#eef6f8",
    deep: "#1f7ba3", shallow: "#7fd0d9", light: "#fffaf2",
    sun: [0.8, 0.8, -1], disc: 0, glint: 0.4, haze: 0.4, waves: 1, surf: 1, day: 1,
  },
  golden: {
    pos: [1, 4.5, 5], pitch: -1, yaw: 0,
    skyTop: "#a5cbdd", skyMid: "#f3ded6", skyLow: "#f6ab99",
    deep: "#2b6a8a", shallow: "#6ea9bb", light: "#ff7a5e",
    sun: [0.17, 0.075, -1], disc: 1, glint: 1.2, haze: 0.3, waves: 0.8, surf: 0, day: 0.85,
  },
  dusk: {
    pos: [0, 5.5, 2], pitch: 8, yaw: 0,
    skyTop: "#0b2a45", skyMid: "#143a56", skyLow: "#2f5d79",
    deep: "#0a2438", shallow: "#164560", light: "#9cc4d8",
    sun: [0.42, 0.25, -1], disc: 0, glint: 0.12, haze: 0.25, waves: 0.35, surf: 0, day: 0.3,
  },
} as const;

const COLORS = ["skyTop", "skyMid", "skyLow", "deep", "shallow", "light"] as const;
const NUMBERS = ["pitch", "yaw", "disc", "glint", "haze", "waves", "surf", "day"] as const;

const make = (m: (typeof MOMENTS)[keyof typeof MOMENTS]) => ({
  pos: new Vector3(...m.pos),
  sun: new Vector3(...m.sun).normalize(),
  ...(Object.fromEntries(COLORS.map((k) => [k, new Color(m[k])])) as Record<(typeof COLORS)[number], Color>),
  ...(Object.fromEntries(NUMBERS.map((k) => [k, m[k]])) as Record<(typeof NUMBERS)[number], number>),
});

const KEYS = Object.values(MOMENTS).map(make);
export type Moment = ReturnType<typeof make>;
export const newMoment = (): Moment => make(MOMENTS.morning);

/** Writes the blended moment for t (0 = morning, 4 = dusk) into `out`. */
export function blend(t: number, out: Moment) {
  const i = Math.min(3, Math.max(0, Math.floor(t)));
  const f = Math.min(1, Math.max(0, t - i));
  const a = KEYS[i];
  const b = KEYS[i + 1];
  out.pos.lerpVectors(a.pos, b.pos, f);
  out.sun.lerpVectors(a.sun, b.sun, f).normalize();
  for (const k of COLORS) out[k].lerpColors(a[k], b[k], f);
  for (const k of NUMBERS) out[k] = a[k] + (b[k] - a[k]) * f;
  return out;
}
