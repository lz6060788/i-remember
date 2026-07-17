import * as THREE from 'three';

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uZoom;
  uniform float uIntegrity;
  uniform float uPixelRatio;
  attribute float aSeed;
  attribute float aScale;
  varying float vAlpha;
  varying float vGlow;
  varying vec3 vColor;

  const float PI = 3.14159265358979323846264;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i  = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = x0.x > x0.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0,x0), dot(x12.xy,x12.xy), dot(x12.zw,x12.zw)), 0.0);
    m = m*m; m = m*m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0*a0 + h*h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * vec2(x12.x, x12.z) + h.yz * vec2(x12.y, x12.w);
    return 130.0 * dot(m, g);
  }

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123); }

  void main() {
    vec4 world = modelMatrix * vec4(position, 1.0);
    vec2 anchor = world.xz;

    // Break the underlying stratified sampling before any height calculation.
    // The original experience used noisy reference positions rather than a
    // visibly regular x/z lattice.
    world.x += snoise(anchor * 0.0041 + vec2(17.3, 4.9)) * 7.2;
    world.z += snoise(anchor * 0.0047 + vec2(41.8, 9.2)) * 7.2;
    world.x += snoise(anchor * 0.023 + vec2(5.2, 31.7)) * 2.2;
    world.z += snoise(anchor * 0.019 + vec2(73.1, 2.4)) * 2.2;
    vec2 p = world.xz;

    float nLarge = snoise(p * 0.00062 + 31.0) * 0.5 + snoise(p * 0.00135 + 4.0) * 0.5;
    float nDetail = snoise(p * 0.015 + 7.0) * 0.36 + snoise(p * 0.085 + 2.0) * 0.18;
    float density = nLarge - nDetail + snoise(p * 0.003 + 19.0) * 0.3;
    float presence = smoothstep(-0.24, 0.22, density);

    float terrain = snoise(p * 0.00058 + 32.0) * -92.0 + snoise(p * 0.0013 + 4.0) * -46.0;
    terrain += snoise(p * 0.19 + 12.0) * 9.0;
    world.y += terrain;

    // Slow coherent drift plus a private phase for every particle. This is
    // positional breathing, not merely an opacity flicker.
    float breathSpeed = mix(0.34, 0.68, aSeed);
    float privateBreath = sin(uTime * breathSpeed + aSeed * PI * 2.0);
    float privateBreathB = cos(uTime * (breathSpeed * 0.73) + aSeed * 17.0);
    float fieldBreath = snoise(p * 0.0018 + vec2(uTime * 0.018, -uTime * 0.014));
    float moveEnvelope = mix(0.62, 1.0, smoothstep(0.04, 0.72, uZoom));
    float drift = mix(3.0, 10.5, aScale) * moveEnvelope;
    world.x += (privateBreath * 0.72 + fieldBreath * 0.28) * drift;
    world.z += (privateBreathB * 0.68 - fieldBreath * 0.32) * drift;
    world.y += fieldBreath * 6.5 + privateBreath * mix(2.5, 7.5, aScale) * moveEnvelope;

    vec4 view = viewMatrix * world;
    float distanceToCamera = length(view.xyz);
    float blinkSeed = aSeed;
    float blink = 0.78 + 0.22 * sin(uTime * (0.35 + blinkSeed * 1.25) + blinkSeed * 31.0);
    float fog = 1.0 - smoothstep(1050.0, 2850.0, distanceToCamera);

    vAlpha = presence * fog * uIntegrity * mix(0.34, 1.0, clamp(density + 0.35, 0.0, 1.0));
    vAlpha *= smoothstep(0.075, 0.16, aSeed);
    vAlpha *= mix(0.82, 1.0, blink);
    vGlow = clamp(density + 0.65, 0.0, 1.0) * mix(0.88, 1.12, privateBreath * 0.5 + 0.5);

    vec3 ivory = vec3(1.0, 0.96, 0.86);
    vec3 amber = vec3(0.99, 0.45, 0.08);
    vec3 ember = vec3(0.72, 0.16, 0.055);
    float warmth = clamp(density * 0.62 + 0.48, 0.0, 1.0);
    float emberPatch = smoothstep(0.5, 0.86, snoise(p * 0.0028 + 60.0));
    vColor = mix(mix(ivory, amber, warmth), ember, emberPatch * 0.28);

    gl_PointSize = mix(620.0, 4300.0, pow(uZoom, 2.05)) / max(distanceToCamera, 1.0);
    gl_PointSize *= 5.45 * uPixelRatio * mix(0.56, 1.42, aScale) * mix(0.76, 1.06, blink);
    gl_Position = projectionMatrix * view;
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  varying float vAlpha;
  varying float vGlow;
  varying vec3 vColor;

  void main() {
    float distanceToCenter = length(gl_PointCoord - 0.5) * 2.0;
    float core = 1.0 - smoothstep(0.0, 0.24, distanceToCenter);
    float halo = (1.0 - smoothstep(0.18, 1.0, distanceToCenter)) * 0.44;
    float alpha = (core + halo) * vAlpha;
    if (alpha < 0.008) discard;
    vec3 color = mix(vColor, vec3(1.0, 0.83, 0.55), halo * vGlow * 0.38);
    gl_FragColor = vec4(color, alpha);
  }
`;

export class ParticleTerrain {
  constructor(scene, { mobile = false } = {}) {
    this.scene = scene;
    this.tileSize = 1850;
    this.gridCount = mobile ? 112 : 158;
    this.tiles = [];
    this.centerTile = new THREE.Vector2(Number.NaN, Number.NaN);
    this.geometry = this.createGeometry();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uZoom: { value: 0 },
        uIntegrity: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, mobile ? 1.25 : 1.8) },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.createTiles();
  }

  createGeometry() {
    const count = this.gridCount;
    const positions = new Float32Array(count * count * 3);
    const seeds = new Float32Array(count * count);
    const scales = new Float32Array(count * count);
    const spacing = this.tileSize / count;
    let cursor = 0;
    let particle = 0;
    const random = (x, z, salt) => {
      const value = Math.sin((x + 1) * 127.1 + (z + 1) * 311.7 + salt * 74.7) * 43758.5453123;
      return value - Math.floor(value);
    };
    for (let z = 0; z < count; z += 1) {
      for (let x = 0; x < count; x += 1) {
        const jitterX = (random(x, z, 1) - 0.5) * spacing * 0.96;
        const jitterZ = (random(x, z, 2) - 0.5) * spacing * 0.96;
        const seed = random(x, z, 3);
        positions[cursor++] = (x + 0.5) * spacing - this.tileSize * 0.5 + jitterX;
        positions[cursor++] = 0;
        positions[cursor++] = (z + 0.5) * spacing - this.tileSize * 0.5 + jitterZ;
        seeds[particle] = seed;
        scales[particle] = 0.28 + random(x, z, 4) * 0.72;
        particle += 1;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 1));
    geometry.setAttribute('aScale', new THREE.BufferAttribute(scales, 1));
    geometry.computeBoundingSphere();
    return geometry;
  }

  createTiles() {
    for (let z = -1; z <= 1; z += 1) {
      for (let x = -1; x <= 1; x += 1) {
        const points = new THREE.Points(this.geometry, this.material);
        points.frustumCulled = false;
        points.renderOrder = -2;
        this.tiles.push({ points, x, z });
        this.scene.add(points);
      }
    }
  }

  update(target, time, zoom, integrity) {
    this.material.uniforms.uTime.value = time;
    this.material.uniforms.uZoom.value = zoom;
    this.material.uniforms.uIntegrity.value += (integrity - this.material.uniforms.uIntegrity.value) * 0.035;
    const centerX = Math.round(target.x / this.tileSize);
    const centerZ = Math.round(target.z / this.tileSize);
    if (centerX === this.centerTile.x && centerZ === this.centerTile.y) return;
    this.centerTile.set(centerX, centerZ);
    this.tiles.forEach((tile) => {
      tile.points.position.set((centerX + tile.x) * this.tileSize, 0, (centerZ + tile.z) * this.tileSize);
    });
  }

  pulse() {
    this.material.uniforms.uIntegrity.value = Math.max(0.15, this.material.uniforms.uIntegrity.value * 0.32);
  }

  resize(pixelRatio) {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  dispose() {
    this.tiles.forEach(({ points }) => this.scene.remove(points));
    this.geometry.dispose();
    this.material.dispose();
  }
}
