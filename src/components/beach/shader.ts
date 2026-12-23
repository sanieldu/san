export const vertexShader = /* glsl */ `
  varying vec2 vNdc;
  void main() {
    vNdc = position.xy;
    gl_Position = vec4(position.xy, 1.0, 1.0);
  }
`;

/**
 * Sky, sea, foam and sand in one pass. Each pixel shoots a line from the camera:
 * upwards it hits sky, downwards it hits the flat beach, where "sea" (metres
 * from the shoreline) decides whether that spot is water, foam or sand.
 */
export const fragmentShader = /* glsl */ `
  precision highp float;
  varying vec2 vNdc;
  uniform float uTime, uTan, uAspect, uPixel;
  uniform vec3 uCam, uRight, uUp, uForward, uSunDir;
  uniform vec3 uSkyTop, uSkyMid, uSkyLow, uDeep, uShallow, uLight, uSand, uFoam;
  uniform float uDisc, uGlint, uHaze, uWaves, uDay, uSurf;
  uniform vec3 uBuoy, uCoral; // x, height, z
  uniform vec4 uRings[RINGS]; // x, z, age in seconds, strength

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  // Smooth noise: x = value 0..1, yz = slope
  vec3 noised(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    vec2 du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    float a = hash(i), b = hash(i + vec2(1, 0)), c = hash(i + vec2(0, 1)), d = hash(i + vec2(1, 1));
    float k = a - b - c + d;
    return vec3(a + (b - a) * u.x + (c - a) * u.y + k * u.x * u.y,
                du * (vec2(b - a, c - a) + k * u.yx));
  }

  float noise(vec2 p) { return noised(p).x; }

  vec3 sky(vec3 d) {
    float y = max(d.y, 0.0);
    vec3 c = mix(uSkyLow, uSkyMid, 1.0 - exp(-y * 9.0));
    return mix(c, uSkyTop, smoothstep(0.0, 0.62, y));
  }

  // Slope of the water surface. "foot" is how many metres one pixel covers, so
  // waves too small to see fade out instead of shimmering.
  vec2 slope(vec2 p, float foot, out float lost) {
    vec2 g = vec2(0.0);
    float freq = 0.16, amp = 0.62, total = 0.0, kept = 0.0;
    for (int i = 0; i < OCTAVES; i++) {
      float fi = float(i);
      float ang = sin(fi * 2.4) * 0.55;
      float c = cos(ang), s = sin(ang);
      vec2 ax = vec2(c, -s), az = vec2(s, c);
      vec2 q = vec2(dot(p, ax) * freq * 0.42, dot(p, az) * freq - uTime * (0.16 + 0.1 * fi));
      q += fi * 17.3;
      vec3 n = noised(q);
      float keep = 1.0 - smoothstep(0.25, 0.9, foot * freq);
      g += amp * keep * freq * (n.y * 0.42 * ax + n.z * az);
      total += amp * freq; kept += amp * freq * keep;
      freq *= 2.03; amp *= 0.47;
    }
    lost = 1.0 - kept / total;
    return g;
  }

  // Lacy web used for foam
  float lace(vec2 p) {
    vec2 w = vec2(noise(p * 0.7 + 4.0), noise(p * 0.7 + 9.0)) * 1.4;
    float a = 1.0 - abs(noise(p * 1.9 + w) * 2.0 - 1.0);
    float b = 1.0 - abs(noise(p * 4.9 - w) * 2.0 - 1.0);
    float c = noise(p * 13.0 + w);
    return a * 0.5 + b * 0.36 + c * 0.14;
  }

  float shoreline(float x) {
    return 2.4 * sin(x * 0.09 + 0.4) + 0.9 * sin(x * 0.23 + 2.0) - x * 0.16;
  }

  void main() {
    vec3 dir = normalize(uForward + vNdc.x * uTan * uAspect * uRight + vNdc.y * uTan * uUp);
    vec3 col;

    vec3 above = sky(dir);
    float sunDot = dot(dir, uSunDir);
    above = mix(above, uLight, 0.16 * uDisc * smoothstep(0.9, 1.0, sunDot));
    above = mix(above, uLight, uDisc * smoothstep(0.99925 - uPixel * 0.04, 0.99925 + uPixel * 0.04, sunDot));

    float down = -dir.y;
    if (down < 0.0005) {
      col = above;
    } else {
      float dist = uCam.y / down;
      vec2 p = uCam.xz + dir.xz * dist;
      float foot = dist * uPixel / sqrt(down);
      float shore = shoreline(p.x) - p.y; // metres out to sea, negative on the sand

      // Each wave slides up the sand and back
      float reach = 1.5 * sin(uTime * 0.5 + noise(vec2(p.x * 0.07, 1.0)) * 4.0) + 0.7 * noise(vec2(p.x * 0.5, uTime * 0.12));
      float edge = shore + reach;

      // Water
      float lost;
      vec2 g = slope(p, foot, lost) * uWaves;
      float calmEdge = smoothstep(0.0, 6.0, edge);
      g *= mix(0.25, 1.0, calmEdge);

      // Low waves rolling in towards the beach
      float warp = noise(vec2(p.x * 0.09, 3.0)) * 1.1 + noise(vec2(p.x * 0.35, 7.0)) * 0.22;
      float near = smoothstep(26.0, 7.0, shore) * smoothstep(0.5, 3.0, shore);
      float roll = shore * 0.125 + uTime * 0.085 + warp;
      float ph = fract(roll);
      float crest = smoothstep(0.0, 0.035, ph) * (1.0 - smoothstep(0.05, 0.5, ph));
      float face = smoothstep(0.88, 1.0, ph) + (1.0 - smoothstep(0.0, 0.05, ph));
      g.y += near * uSurf * (crest * 0.1 - face * 0.2);

      for (int i = 0; i < RINGS; i++) {
        vec4 r = uRings[i];
        if (r.w <= 0.0) continue;
        vec2 v = p - r.xy;
        float len = length(v) + 0.001;
        float front = len - r.z * 2.2;
        float env = exp(-front * front * 0.35) * exp(-r.z * 0.55) * r.w * (1.0 - smoothstep(0.2, 0.9, foot));
        g += v / len * cos(front * 3.2) * env;
      }

      vec3 n = normalize(vec3(-g.x, 1.0, -g.y));
      vec3 view = -dir;
      float facing = max(dot(n, view), 0.0);
      float fres = 0.02 + 0.98 * pow(1.0 - facing, 5.0);
      fres = mix(fres, min(fres, 0.55), lost); // rough distant water mirrors less
      vec3 refl = reflect(dir, n);
      refl.y = abs(refl.y) + lost * 0.08;
      refl = normalize(refl);

      float clear = exp(-max(edge, 0.0) * 0.16);
      vec3 body = mix(uDeep, uShallow, exp(-max(edge, 0.0) * 0.035));
      body *= 1.0 + dot(g, vec2(0.25, 0.8)) * 0.55;
      vec3 sandLit = uSand * mix(vec3(0.45, 0.6, 0.8), vec3(1.0), uDay);
      vec3 seabed = sandLit * vec3(0.8, 0.95, 0.96);
      body = mix(body, seabed, clear * 0.8);

      vec3 mirror = sky(refl);
      // The buoy's reflection: does the mirrored line pass through it?
      vec2 toBuoy = uBuoy.xz - p;
      vec2 flatRefl = normalize(refl.xz);
      float along = dot(toBuoy, flatRefl);
      float hit = along * refl.y / length(refl.xz) - uBuoy.y;
      float side = length(toBuoy - along * flatRefl);
      float wide = mix(0.72, 0.2, smoothstep(0.4, 1.4, hit));
      float seen = step(0.0, along) * (1.0 - smoothstep(5.0, 15.0, along)) * (1.0 - smoothstep(wide * 0.8, wide * 1.1, side)) * (1.0 - smoothstep(1.3, 1.5, hit));
      vec3 paint = mix(uFoam, uCoral, smoothstep(0.35, 0.45, hit)) * mix(0.35, 0.95, uDay);
      vec3 water = mix(body, mirror, clamp(fres, 0.0, 1.0));
      water = mix(water, paint, seen * 0.5);
      water *= 1.0 - 0.35 * (1.0 - smoothstep(0.6, 1.3, length(toBuoy))) * step(-0.8, uBuoy.y);
      float spark = max(dot(refl, uSunDir), 0.0);
      water += uLight * uGlint * (pow(spark, mix(420.0, 90.0, lost)) * mix(1.0, 0.35, lost) + 0.12 * pow(spark, 24.0) * uDisc);

      // Foam: the edge of the water, plus thin lines on the rolling waves
      float detail = 1.0 - smoothstep(0.15, 0.7, foot);
      float web = mix(0.55, lace(p + vec2(0.0, uTime * 0.18)), detail);
      float lip = smoothstep(0.0, 0.1, edge) * (1.0 - smoothstep(0.12, 0.45, edge));
      float trail = smoothstep(0.0, 0.2, edge) * (1.0 - smoothstep(0.4, 4.6, edge)) * smoothstep(0.56, 0.78, web);
      float rolling = near * uSurf * crest * smoothstep(0.5, 0.74, web + crest * 0.2);
      float foam = clamp(lip * 0.95 + trail * 0.8 + rolling * 0.8, 0.0, 1.0);
      vec3 foamLit = uFoam * mix(vec3(0.3, 0.44, 0.58), vec3(1.0), uDay);
      water = mix(water, foamLit, foam);

      // Sand, darker where the last wave reached
      float grain = (noise(p * 9.0) - 0.5) * (1.0 - smoothstep(0.03, 0.12, foot));
      float dunes = noise(p * vec2(0.35, 0.8)) - 0.5;
      vec3 dry = sandLit * (1.0 + grain * 0.07 + dunes * 0.06);
      float wet = smoothstep(-2.6, -1.4, shore + 0.5 * dunes);
      vec3 damp = mix(dry * vec3(0.8, 0.765, 0.71), sky(reflect(dir, vec3(0, 1, 0))), 0.1);
      vec3 sand = mix(dry, damp, wet);
      sand *= 1.0 - 0.1 * smoothstep(-0.35, 0.0, edge); // soft shadow under the foam edge

      col = mix(sand, water, smoothstep(-0.02, 0.05, edge));

      // Distant water melts into the horizon
      float far = 1.0 - exp(-dist * 0.0022);
      col = mix(col, uSkyLow, far * uHaze);
      col = mix(col, above, 1.0 - smoothstep(0.0005, 0.0005 + uPixel * 1.5, down));
    }

    col += (hash(gl_FragCoord.xy) - 0.5) / 255.0; // hides banding in smooth sky
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;
