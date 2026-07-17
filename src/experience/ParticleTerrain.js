import * as THREE from 'three';

const vertexShader = /* glsl */ `
  uniform float uReveal;
  uniform float uFloatTime;
  uniform vec3 uCameraVector;
  uniform vec3 uCenter;
  uniform float uFov;
  uniform float uFade;
  uniform float uHeightPower;
  uniform float uDistanceStep;
  uniform float uPixelRatio;
  attribute vec2 aBatchOffset;

  varying float vParticleAlpha;
  varying float vAlphaIntensity;

  const float PI = 3.14159265358979323846264;
  const float D2R = PI / 180.0;

  vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec2 mod289(vec2 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
  vec3 permute(vec3 x) { return mod289(((x * 34.0) + 1.0) * x); }

  float snoise(vec2 v) {
    const vec4 C = vec4(0.211324865405187, 0.366025403784439, -0.577350269189626, 0.024390243902439);
    vec2 i = floor(v + dot(v, C.yy));
    vec2 x0 = v - i + dot(i, C.xx);
    vec2 i1 = x0.x > x0.y ? vec2(1.0, 0.0) : vec2(0.0, 1.0);
    vec4 x12 = x0.xyxy + C.xxzz;
    x12.xy -= i1;
    i = mod289(i);
    vec3 p = permute(permute(i.y + vec3(0.0, i1.y, 1.0)) + i.x + vec3(0.0, i1.x, 1.0));
    vec3 m = max(0.5 - vec3(dot(x0, x0), dot(x12.xy, x12.xy), dot(x12.zw, x12.zw)), 0.0);
    m = m * m;
    m = m * m;
    vec3 x = 2.0 * fract(p * C.www) - 1.0;
    vec3 h = abs(x) - 0.5;
    vec3 ox = floor(x + 0.5);
    vec3 a0 = x - ox;
    m *= 1.79284291400159 - 0.85373472095314 * (a0 * a0 + h * h);
    vec3 g;
    g.x = a0.x * x0.x + h.x * x0.y;
    g.yz = a0.yz * vec2(x12.x, x12.z) + h.yz * vec2(x12.y, x12.w);
    return 130.0 * dot(m, g);
  }

  float clampNorm(float value, float minValue, float maxValue) {
    return clamp((value - minValue) / (maxValue - minValue), 0.0, 1.0);
  }

  float clampedNoise(vec2 point) {
    return clamp(snoise(point), 0.0, 1.0);
  }

  void main() {
    // position.x is a logarithmically stratified scalar. The shader still
    // reconstructs every visible coordinate from the source's log-polar map,
    // without introducing a Cartesian grid on the CPU.
    float index = max(position.x, 1.0);
    float logIndex = log2(max(index, 1.0));
    float radiusLevel = floor(logIndex);
    float batchPhase = dot(aBatchOffset, vec2(0.01317, 0.01771));
    float radialStratum = fract(
      sin(index * 12.9898 + batchPhase) * 43758.5453
    );
    float radius = pow(max(radiusLevel + radialStratum, 0.0), 1.5) * uDistanceStep;
    radius += sin(index * 0.1 + batchPhase) * uDistanceStep * 1.35;

    float cameraAngle = atan(uCameraVector.z, uCameraVector.x);
    float angle = (fract(logIndex) * D2R - 0.5 * D2R) * uFov - cameraAngle - PI * 0.5;
    float centerRatio = 1.0 - abs(1.0 - fract(logIndex) * 2.0);

    vec3 referencePosition = vec3(
      sin(angle) * radius,
      0.0,
      cos(angle) * radius
    ) + uCenter + vec3(aBatchOffset.x, 0.0, aBatchOffset.y);

    // Direct modern port of the archived fixed-position density field.
    float fixedPositionNoise = (snoise(referencePosition.xz * 0.1) + snoise(referencePosition.xz * 0.005)) * 0.5;
    fixedPositionNoise = 1.0 - (cos(fixedPositionNoise * PI) + 1.0) * 0.5
      - snoise(referencePosition.xz * 0.1)
      - snoise(referencePosition.xz * 0.03);
    fixedPositionNoise -= snoise(referencePosition.xz * 0.003 + 2.1) * 1.5
      + snoise(referencePosition.xz * 0.3 + 1.1)
      + snoise(referencePosition.xz * 0.001 + 1.1);
    fixedPositionNoise *= 0.5;

    float heightOffset = snoise(referencePosition.xz * 0.0013 + 4.0) * -40.0
      + snoise(referencePosition.xz * 0.0006 + 32.0) * -90.0;
    vec3 particlePosition = vec3(
      (snoise(referencePosition.xz * 0.3) - 0.5) * 8.0,
      heightOffset + snoise(referencePosition.xz * 200.0 + 12.0) * 10.0,
      (snoise(referencePosition.xz * 0.4) - 0.5) * 8.0
    );

    float revealStart = clampedNoise(referencePosition.xz * 213.0 + 123.0) * 0.2;
    float animation = clampNorm(uReveal, revealStart, 1.0);
    float moveAnimation = pow(
      clampNorm(animation, 0.1, 1.0),
      1.0 + clampedNoise(referencePosition.xz * 23.0 + 3.0) * 1.2
    );

    particlePosition.x += referencePosition.x + sin(moveAnimation * 4.0 + radius) * 5.0;
    float heightVariation = sin(
      (angle + radius) * 30.0
      + cos((angle + radius) * 20.0 + moveAnimation * angle)
    ) * 0.06;
    particlePosition.y += moveAnimation
      * pow(max(abs(radius), 0.001), uHeightPower + heightVariation)
      * (0.1 + clampedNoise(referencePosition.xz * 311.0 + 1.0) * abs(radius) / 1000.0)
      * (0.2 + clampedNoise(referencePosition.xz * 3.0 + 1.0)
        * mix(0.2, 0.8, pow(centerRatio, 15.0)));
    particlePosition.z += referencePosition.z + cos(moveAnimation * 3.0 + radius - 2.1) * 5.0;

    // Independent X/Y/Z phases reproduce the source's radius-scaled breath.
    particlePosition.x += radius * 0.01
      * sin(uFloatTime * (0.5 + clampedNoise(referencePosition.xz * 82.0 + 53.0) * 0.5) * 0.01 + 12.0)
      * moveAnimation;
    particlePosition.y += radius * 0.01
      * sin(uFloatTime * (0.5 + clampedNoise(referencePosition.xz * 73.0 + 184.0) * 0.5) * 0.01 + 72.0)
      * moveAnimation;
    particlePosition.z += radius * 0.01
      * sin(uFloatTime * (0.5 + clampedNoise(referencePosition.xz * 92.0 + 25.0) * 0.5) * 0.01 + 19.0)
      * moveAnimation;

    vec4 modelViewPosition = viewMatrix * vec4(particlePosition, 1.0);
    float distanceToCamera = length(modelViewPosition.xyz);
    float fog = 1.0 - smoothstep(1050.0, 2850.0, distanceToCamera);

    float sourceDensityFactor = clamp(
      pow(5.0, clamp(fixedPositionNoise, 0.0, 1.0)),
      0.0,
      1.0
    );
    vParticleAlpha = mix(0.3, 1.0, pow(centerRatio, 3.0))
      * sourceDensityFactor
      * smoothstep(0.0, 0.1, animation)
      * uFade
      * fog;

    float sizeNoise = max(0.18, mix(0.4, 1.0, clamp(fixedPositionNoise, 0.0, 1.0)));
    float pointSize = 4000.0 / max(distanceToCamera, 1.0)
      * mix(1.0, 3.0, moveAnimation)
      * sizeNoise
      * uPixelRatio;
    gl_PointSize = clamp(pointSize, 0.0, 64.0 * uPixelRatio);
    gl_Position = projectionMatrix * modelViewPosition;

    vAlphaIntensity = mix(
      1.0,
      2.0,
      animation
        + sin(uFloatTime * (0.5 + clampedNoise(referencePosition.xz * 132.0 + 25.0) * 0.5) * 0.01 + 13.0) * 0.6
    );
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  varying float vParticleAlpha;
  varying float vAlphaIntensity;

  void main() {
    float distanceToCenter = length(gl_PointCoord.xy - 0.5) * 2.0;
    float alpha = (step(0.0, distanceToCenter) - step(0.25, distanceToCenter))
      * mix(1.0, 0.4, distanceToCenter / 0.25);
    alpha += (step(0.25, distanceToCenter) - step(0.3, distanceToCenter))
      * mix(0.4, 0.15, (distanceToCenter - 0.25) / 0.05);
    alpha += (step(0.3, distanceToCenter) - step(1.0, distanceToCenter))
      * mix(0.15, 0.0, (distanceToCenter - 0.3) / 0.7);
    alpha = pow(abs(alpha), max(vAlphaIntensity, 0.1)) * vParticleAlpha;
    if (alpha < 0.004) discard;
    vec3 color = mix(vec3(1.0), vec3(252.0, 132.0, 3.0) / 255.0, distanceToCenter);
    gl_FragColor = vec4(color, alpha);
  }
`;

export class ParticleTerrain {
  constructor(scene, { mobile = false } = {}) {
    this.scene = scene;
    this.pointsPerBatch = mobile ? 16383 : 32767;
    this.batchCount = 9;
    this.batchSpacing = mobile ? 470 : 560;
    this.count = this.pointsPerBatch * this.batchCount;
    this.reveal = 0;
    this.cameraVector = new THREE.Vector3(0, 0, 1);
    this.geometry = this.createGeometry();
    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uReveal: { value: 0 },
        uFloatTime: { value: 0 },
        uCameraVector: { value: this.cameraVector.clone() },
        uCenter: { value: new THREE.Vector3() },
        uFov: { value: 100 },
        uFade: { value: 0 },
        uHeightPower: { value: 0.62 },
        uDistanceStep: { value: 24 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio || 1, mobile ? 1.2 : 1.65) },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = -2;
    this.points.name = 'original-particle-field';
    this.scene.add(this.points);
  }

  createGeometry() {
    const positions = new Float32Array(this.count * 3);
    const batchOffsets = new Float32Array(this.count * 2);
    const minimumRing = 2;
    const maximumRing = 14;
    const goldenRatioConjugate = 0.618033988749895;
    const ringWeights = [];
    let totalWeight = 0;
    for (let ring = minimumRing; ring <= maximumRing; ring += 1) {
      // The outer rings need more samples because their circumference grows,
      // but a mild polynomial weighting avoids the exponential pile-up caused
      // by feeding consecutive integers to log2().
      const weight = Math.pow(ring + 1, 1.15);
      ringWeights.push(weight);
      totalWeight += weight;
    }
    const ringCounts = ringWeights.map((weight) => (
      Math.floor((weight / totalWeight) * this.pointsPerBatch)
    ));
    let assignedPoints = ringCounts.reduce((sum, count) => sum + count, 0);
    for (let index = ringCounts.length - 1; assignedPoints < this.pointsPerBatch; index -= 1) {
      ringCounts[index] += 1;
      assignedPoints += 1;
      if (index === 0) index = ringCounts.length;
    }

    let particle = 0;
    let batch = 0;
    for (let batchZ = -1; batchZ <= 1; batchZ += 1) {
      for (let batchX = -1; batchX <= 1; batchX += 1) {
        for (let ringIndex = 0; ringIndex < ringCounts.length; ringIndex += 1) {
          const ring = minimumRing + ringIndex;
          const pointsInRing = ringCounts[ringIndex];
          for (let sample = 0; sample < pointsInRing; sample += 1) {
            const sector = THREE.MathUtils.euclideanModulo(
              (sample + 0.5) * goldenRatioConjugate
                + batch * 0.137
                + ring * 0.173,
              1,
            );
            // log2(encodedIndex) recovers `ring + sector` in the vertex
            // shader. This keeps the archived polar formula while preventing
            // half of all vertices from collapsing into the outermost ring.
            positions[particle * 3] = Math.pow(2, ring + sector);
            batchOffsets[particle * 2] = batchX * this.batchSpacing;
            batchOffsets[particle * 2 + 1] = batchZ * this.batchSpacing;
            particle += 1;
          }
        }
        batch += 1;
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('aBatchOffset', new THREE.BufferAttribute(batchOffsets, 2));
    return geometry;
  }

  update(camera, target, time, integrity) {
    this.reveal = Math.min(1, time / 5.2);
    this.cameraVector.set(
      camera.position.x - target.x,
      0,
      camera.position.z - target.z,
    );
    if (this.cameraVector.lengthSq() < 0.0001) this.cameraVector.set(0, 0, 1);
    this.cameraVector.normalize();

    const uniforms = this.material.uniforms;
    uniforms.uReveal.value = this.reveal;
    uniforms.uFloatTime.value = time * 60;
    uniforms.uCameraVector.value.copy(this.cameraVector);
    uniforms.uCenter.value.set(target.x, 0, target.z);
    uniforms.uFov.value = camera.fov;
    const materialFade = integrity * 0.16;
    uniforms.uFade.value += (materialFade - uniforms.uFade.value) * 0.035;
  }

  pulse() {
    this.material.uniforms.uFade.value = Math.max(0.15, this.material.uniforms.uFade.value * 0.32);
  }

  resize(pixelRatio) {
    this.material.uniforms.uPixelRatio.value = pixelRatio;
  }

  dispose() {
    this.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
  }
}
