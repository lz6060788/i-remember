import * as THREE from 'three';
import colorMapUrl from '../assets/colorMap.png';

const vertexShader = /* glsl */ `
  uniform float uFading;
  uniform float uTime;
  uniform float uZoom;
  uniform vec3 uTileOffset;
  uniform vec3 uFieldOffset;
  uniform vec3 uCameraVector;
  uniform float uPixelRatio;

  varying float vParticleAlpha;
  varying float vAlphaIntensity;
  varying float vZoom;
  varying float vFogDepth;
  varying vec2 vColorMapPosition;

  const float PI = 3.14159265358979323846264;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 value) {
    const vec4 C = vec4(
      0.211324865405187,
      0.366025403784439,
      -0.577350269189626,
      0.024390243902439
    );
    vec2 index = floor(value + dot(value, C.yy));
    vec2 x0 = value - index + dot(index, C.xx);
    vec2 i1 = x0.x > x0.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    index = mod289(index);
    vec3 p = permute(
      permute(index.y + vec3(0.0, i1.y, 1.0))
        + index.x + vec3(0.0, i1.x, 1.0)
    );
    vec3 m = max(
      0.5 - vec3(
        dot(x0, x0),
        dot(x12.xy, x12.xy),
        dot(x12.zw, x12.zw)
      ),
      0.0
    );
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 gradient;
    gradient.x = a0.x * x0.x + h.x * x0.y;
    gradient.yz = a0.yz * vec2(x12.x, x12.z)
      + h.yz * vec2(x12.y, x12.w);
    return 130.0 * dot(m, gradient);
  }

  void main() {
    // The original permanent terrain is a wrapping Cartesian ParticleField.
    // uFieldOffset stays stable across tile recycling, so its noise pattern
    // does not slide when the camera crosses a field boundary.
    vec3 referencePosition = position + uFieldOffset;
    vColorMapPosition = referencePosition.xz;

    float fixedPositionNoise = (
      snoise(referencePosition.xz * 0.1)
        + snoise(referencePosition.xz * 0.005)
    ) * 0.5;
    fixedPositionNoise = 1.0
      - (cos(fixedPositionNoise * PI) + 1.0) * 0.5
      - snoise(referencePosition.xz * 0.1)
      - snoise(referencePosition.xz * 0.03);
    fixedPositionNoise -=
      snoise(referencePosition.xz * 0.003 + 2.1) * 1.5
      + snoise(referencePosition.xz * 0.3 + 1.1)
      + snoise(referencePosition.xz * 0.001 + 1.1);
    fixedPositionNoise *= 0.5;

    vec3 particlePosition = position + uTileOffset;
    float heightOffset =
      snoise(referencePosition.xz * 0.0013 + 4.0) * -40.0
      + snoise(referencePosition.xz * 0.0006 + 32.0) * -90.0;

    particlePosition.x += (snoise(referencePosition.xz * 0.3) - 0.5) * 8.0;
    particlePosition.y += heightOffset
      + snoise(referencePosition.xz * 200.0 + 12.0) * 10.0
      + (1.0 - step(0.0, fixedPositionNoise)) * 99999.0;
    particlePosition.z += (snoise(referencePosition.xz * 0.4) - 0.5) * 8.0;

    vec4 modelViewPosition = modelViewMatrix * vec4(particlePosition, 1.0);
    float distanceToCamera = length(modelViewPosition.xyz);
    float blink = step(0.1, snoise(referencePosition.xz))
      * snoise(referencePosition.xz + 30.0 + uTime * 0.05);

    vParticleAlpha = clamp(
      mix(0.5, 0.6 + 0.4 * blink, fixedPositionNoise)
        * uFading
        * pow(5.0, clamp(fixedPositionNoise, 0.0, 1.0)),
      0.0,
      1.0
    );

    vAlphaIntensity = 1.0
      + abs(snoise(referencePosition.xz * 400.0) * 0.8)
        * (0.3 + blink * 0.7);
    vZoom = uZoom;
    vFogDepth = -modelViewPosition.z;

    float pointSize = mix(500.0, 5000.0, pow(uZoom, 2.1))
      / max(distanceToCamera, 1.0)
      * 6.0
      * mix(0.4, 1.0, fixedPositionNoise)
      * uPixelRatio
      * (0.8 + blink * 0.3);
    gl_PointSize = max(0.0, pointSize);
    gl_Position = projectionMatrix * modelViewPosition;
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  uniform sampler2D uColorMap;
  varying float vParticleAlpha;
  varying float vAlphaIntensity;
  varying float vZoom;
  varying float vFogDepth;
  varying vec2 vColorMapPosition;

  const float FOG_DENSITY = 0.0006;
  const float LOG2 = 1.442695;

  float clampNorm(float value, float minValue, float maxValue) {
    return clamp((value - minValue) / (maxValue - minValue), 0.0, 1.0);
  }

  void main() {
    vec3 color = texture2D(
      uColorMap,
      mod(vColorMapPosition, 200.0) / 200.0
    ).rgb;

    float distanceToCenter = length(gl_PointCoord.xy - 0.5) * 2.0;
    float alpha = (step(0.0, distanceToCenter) - step(0.25, distanceToCenter));
    alpha += (step(0.25, distanceToCenter) - step(0.27, distanceToCenter))
      * mix(1.0, 0.4, (distanceToCenter - 0.25) / 0.02);
    alpha += (step(0.27, distanceToCenter) - step(0.3, distanceToCenter))
      * mix(0.4, 0.15, (distanceToCenter - 0.27) / 0.03);
    alpha += (step(0.3, distanceToCenter) - step(1.0, distanceToCenter))
      * mix(0.15, 0.0, (distanceToCenter - 0.3) / 0.7);
    alpha = pow(abs(alpha), vAlphaIntensity)
      * vParticleAlpha
      * (1.0 - clampNorm(vZoom, 0.75, 1.0) * 0.4);

    // Match the legacy Three.js FogExp2 chunk: fog is based on view-space
    // depth and darkens RGB toward black without erasing particle alpha.
    float fogVisibility = exp2(
      -FOG_DENSITY * FOG_DENSITY
        * vFogDepth * vFogDepth * LOG2
    );
    color *= fogVisibility;
    gl_FragColor = vec4(color, alpha);
  }
`;

function createColorMap() {
  const texture = new THREE.TextureLoader().load(colorMapUrl);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  // The source predates color management. Keeping the indexed PNG values in
  // shader space restores its intentionally fast additive saturation.
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
}

export class ParticleTerrain {
  constructor(scene, { mobile = false } = {}) {
    this.scene = scene;
    this.mobile = mobile;
    this.tileSize = 2000;
    this.gridSegments = 3;
    this.fieldSize = this.tileSize * this.gridSegments;
    this.segmentSize = mobile ? 142 : 200;
    this.fade = 0;
    this.lastTime = 0;
    this.cameraVector = new THREE.Vector3();
    this.colorMap = createColorMap();
    this.geometry = this.createGeometry();
    this.tiles = [];
    this.createTiles();
  }

  createGeometry() {
    const count = this.segmentSize;
    const positions = new Float32Array(count * count * 3);
    const spacing = this.tileSize / count;
    let cursor = 0;
    for (let x = 0; x < count; x += 1) {
      for (let z = 0; z < count; z += 1) {
        positions[cursor] = x * spacing;
        positions[cursor + 1] = 0;
        positions[cursor + 2] = z * spacing;
        cursor += 3;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    return geometry;
  }

  createTiles() {
    const start = -this.fieldSize / 2;
    for (let z = 0; z < this.gridSegments; z += 1) {
      for (let x = 0; x < this.gridSegments; x += 1) {
        const offsetX = start + x * this.tileSize;
        const offsetZ = start + z * this.tileSize;
        const material = new THREE.ShaderMaterial({
          uniforms: {
            uFading: { value: 0 },
            uTime: { value: 0 },
            uZoom: { value: 0 },
            uTileOffset: {
              value: new THREE.Vector3(offsetX, 0, offsetZ),
            },
            uFieldOffset: {
              value: new THREE.Vector3(offsetX, 0, offsetZ),
            },
            uCameraVector: { value: new THREE.Vector3() },
            uPixelRatio: {
              value: Math.min(
                window.devicePixelRatio || 1,
                this.mobile ? 1.2 : 1.65,
              ),
            },
            uColorMap: { value: this.colorMap },
          },
          vertexShader,
          fragmentShader,
          transparent: true,
          depthWrite: false,
          depthTest: false,
          blending: THREE.AdditiveBlending,
          toneMapped: false,
        });
        const points = new THREE.Points(this.geometry, material);
        points.frustumCulled = false;
        points.renderOrder = -2;
        points.name = `particle-field-${x}-${z}`;
        this.tiles.push({ points, material, offsetX, offsetZ });
        this.scene.add(points);
      }
    }
  }

  update(camera, target, time, zoom, integrity) {
    const delta = Math.min(Math.max(time - this.lastTime, 0), 0.1);
    this.lastTime = time;
    const fadeDamping = 1 - Math.pow(0.965, delta * 60);
    this.fade += (integrity - this.fade) * fadeDamping;
    this.cameraVector.copy(camera.position).sub(target);

    this.tiles.forEach((tile) => {
      const positionX = -Math.floor(
        (-target.x + tile.offsetX + this.fieldSize / 2 + this.tileSize / 2)
          / this.fieldSize,
      ) * this.fieldSize;
      const positionZ = -Math.floor(
        (-target.z + tile.offsetZ + this.fieldSize / 2 + this.tileSize / 2)
          / this.fieldSize,
      ) * this.fieldSize;
      tile.points.position.set(positionX, 0, positionZ);

      const uniforms = tile.material.uniforms;
      uniforms.uFieldOffset.value.set(
        tile.offsetX + positionX,
        0,
        tile.offsetZ + positionZ,
      );
      uniforms.uCameraVector.value.copy(this.cameraVector);
      uniforms.uTime.value = time * 12;
      uniforms.uZoom.value = zoom;
      uniforms.uFading.value = this.fade;
    });
  }

  pulse() {
    this.fade = Math.max(0.15, this.fade * 0.32);
  }

  resize(pixelRatio) {
    this.tiles.forEach(({ material }) => {
      material.uniforms.uPixelRatio.value = pixelRatio;
    });
  }

  dispose() {
    this.tiles.forEach(({ points, material }) => {
      this.scene.remove(points);
      material.dispose();
    });
    this.geometry.dispose();
    this.colorMap.dispose();
  }
}
