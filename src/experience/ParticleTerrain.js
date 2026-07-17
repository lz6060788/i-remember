import * as THREE from 'three';

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uZoom;
  uniform float uIntegrity;
  uniform float uPixelRatio;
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
    vec2 p = world.xz;

    float nLarge = snoise(p * 0.00062 + 31.0) * 0.5 + snoise(p * 0.00135 + 4.0) * 0.5;
    float nDetail = snoise(p * 0.015 + 7.0) * 0.36 + snoise(p * 0.085 + 2.0) * 0.18;
    float density = nLarge - nDetail + snoise(p * 0.003 + 19.0) * 0.3;
    float presence = smoothstep(-0.24, 0.22, density);

    float terrain = snoise(p * 0.00058 + 32.0) * -92.0 + snoise(p * 0.0013 + 4.0) * -46.0;
    terrain += snoise(p * 0.19 + 12.0) * 9.0;
    world.y += terrain;

    vec4 view = viewMatrix * world;
    float distanceToCamera = length(view.xyz);
    float blinkSeed = hash(floor(p * 0.15));
    float blink = 0.78 + 0.22 * sin(uTime * (0.35 + blinkSeed * 1.7) + blinkSeed * 31.0);
    float fog = 1.0 - smoothstep(1050.0, 2850.0, distanceToCamera);

    vAlpha = presence * fog * uIntegrity * mix(0.34, 1.0, clamp(density + 0.35, 0.0, 1.0));
    vAlpha *= mix(0.82, 1.0, blink);
    vGlow = clamp(density + 0.65, 0.0, 1.0);

    float redPatch = smoothstep(0.22, 0.72, snoise(p * 0.0028 + 60.0));
    vec3 ivory = vec3(1.0, 0.96, 0.86);
    vec3 amber = vec3(0.99, 0.45, 0.08);
    vec3 oxblood = vec3(0.46, 0.075, 0.055);
    vColor = mix(mix(ivory, amber, clamp(density + 0.25, 0.0, 1.0)), oxblood, redPatch * 0.72);

    float sizeNoise = mix(0.62, 1.35, hash(p + 81.0));
    gl_PointSize = mix(620.0, 4300.0, pow(uZoom, 2.05)) / max(distanceToCamera, 1.0);
    gl_PointSize *= 5.8 * uPixelRatio * sizeNoise * mix(0.72, 1.05, blink);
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
    const spacing = this.tileSize / count;
    let cursor = 0;
    for (let z = 0; z < count; z += 1) {
      for (let x = 0; x < count; x += 1) {
        positions[cursor++] = (x + 0.5) * spacing - this.tileSize * 0.5;
        positions[cursor++] = 0;
        positions[cursor++] = (z + 0.5) * spacing - this.tileSize * 0.5;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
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
