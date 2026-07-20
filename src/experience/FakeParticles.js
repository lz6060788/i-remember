import * as THREE from 'three';

const PARTICLE_AMOUNT = 60000;
const CAMERA_HORIZONTAL_DISTANCE = 750;

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform vec3 uPosOffset;
  uniform vec3 uCameraVector;
  uniform float uFade;
  uniform float uSkip;
  uniform float uHeightPower;
  uniform float uAmount;
  uniform float uFloatTime;
  uniform float uDistanceStep;

  varying float vParticleAlpha;
  varying float vAlphaIntensity;
  varying float vFogDepth;

  const float PI = 3.14159265358979323846264;
  const float D2R = PI / 180.0;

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

  float clampNorm(float value, float minValue, float maxValue) {
    return clamp((value - minValue) / (maxValue - minValue), 0.0, 1.0);
  }

  float clampedNoise(vec2 value) {
    return clamp(snoise(value), 0.0, 1.0);
  }

  void main() {
    float x = position.x + uSkip;
    float cameraAngle = atan(uCameraVector.z, uCameraVector.x);
    float logarithmicRadius = log2(x);
    float radius = floor(logarithmicRadius);
    radius = pow(radius, 1.5) * uDistanceStep
      + sin(x * 0.1) * uDistanceStep * 2.0;
    float angle = (
      fract(logarithmicRadius) * D2R - 0.5 * D2R
    ) * 50.0 - cameraAngle - PI * 0.5;
    float centerRatio = 1.0 - abs(1.0 - fract(logarithmicRadius) * 2.0);

    vec3 referencePosition = vec3(
      sin(angle) * radius,
      0.0,
      cos(angle) * radius
    );
    referencePosition.x += uCameraVector.x * 1.5 + uPosOffset.x;
    referencePosition.z += uCameraVector.z * 1.5 + uPosOffset.z;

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

    float heightOffset =
      snoise(referencePosition.xz * 0.0013 + 4.0) * -40.0
      + snoise(referencePosition.xz * 0.0006 + 32.0) * -90.0;
    vec3 particlePosition = vec3(
      (snoise(referencePosition.xz * 0.3) - 0.5) * 8.0,
      heightOffset + snoise(referencePosition.xz * 200.0 + 12.0) * 10.0,
      (snoise(referencePosition.xz * 0.4) - 0.5) * 8.0
    );

    float animationStart = clampedNoise(referencePosition.xz * 213.0 + 123.0) * 0.2;
    float animation = clampNorm(uTime, animationStart, 1.0);
    float moveAnimation = pow(
      clampNorm(animation, 0.1, 1.0),
      1.0 + clampedNoise(referencePosition.xz * 23.0 + 3.0) * 1.2
    );
    particlePosition.x += referencePosition.x
      + sin(moveAnimation * 4.0 + radius) * 5.0;
    particlePosition.y += moveAnimation
      * pow(
        radius,
        uHeightPower
          + sin(
            (angle + radius) * 30.0
              + cos((angle + radius) * 20.0 + moveAnimation * angle)
          ) * 0.06
      )
      * (
        0.1
          + clampedNoise(referencePosition.xz * 311.0 + 1.0)
            * radius / 1000.0
      )
      * (
        0.2
          + clampedNoise(referencePosition.xz * 3.0 + 1.0)
            * mix(0.2, 0.8, pow(centerRatio, 15.0))
      );
    particlePosition.z += referencePosition.z
      + cos(moveAnimation * 3.0 + radius - 2.1) * 5.0;

    particlePosition.x += radius * 0.01
      * sin(
        uFloatTime
          * (0.5 + clampedNoise(referencePosition.xz * 82.0 + 53.0) * 0.5)
          * 0.01
          + 12.0
      ) * moveAnimation;
    particlePosition.y += radius * 0.01
      * sin(
        uFloatTime
          * (0.5 + clampedNoise(referencePosition.xz * 73.0 + 184.0) * 0.5)
          * 0.01
          + 72.0
      ) * moveAnimation;
    particlePosition.z += radius * 0.01
      * sin(
        uFloatTime
          * (0.5 + clampedNoise(referencePosition.xz * 92.0 + 25.0) * 0.5)
          * 0.01
          + 19.0
      ) * moveAnimation;

    vec4 modelViewPosition = modelViewMatrix * vec4(particlePosition, 1.0);
    float distanceToCamera = length(modelViewPosition.xyz);
    vParticleAlpha = mix(0.3, 1.0, pow(centerRatio, 3.0))
      * clamp(pow(5.0, clamp(fixedPositionNoise, 0.0, 1.0)), 0.0, 1.0)
      * smoothstep(0.0, 0.1, animation)
      * uFade;
    vParticleAlpha *= 1.0 - step(uAmount, position.x);
    vAlphaIntensity = mix(
      1.0,
      2.0,
      animation
        + sin(
          uFloatTime
            * (0.5 + clampedNoise(referencePosition.xz * 132.0 + 25.0) * 0.5)
            * 0.01
            + 13.0
        ) * 0.6
    );
    vFogDepth = -modelViewPosition.z;

    gl_Position = projectionMatrix * modelViewPosition;
    gl_PointSize = max(
      0.0,
      4000.0 / max(distanceToCamera, 1.0)
        * mix(1.0, 3.0, moveAnimation)
        * mix(0.4, 1.0, fixedPositionNoise)
    );
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  varying float vParticleAlpha;
  varying float vAlphaIntensity;
  varying float vFogDepth;

  const float FOG_DENSITY = 0.0006;
  const float LOG2 = 1.442695;

  void main() {
    float distanceToCenter = length(gl_PointCoord.xy - 0.5) * 2.0;
    float alpha = (step(0.0, distanceToCenter) - step(0.25, distanceToCenter))
      * mix(1.0, 0.4, distanceToCenter / 0.25);
    alpha += (step(0.25, distanceToCenter) - step(0.3, distanceToCenter))
      * mix(0.4, 0.15, (distanceToCenter - 0.25) / 0.05);
    alpha += (step(0.3, distanceToCenter) - step(1.0, distanceToCenter))
      * mix(0.15, 0.0, (distanceToCenter - 0.3) / 0.7);
    alpha = pow(abs(alpha), vAlphaIntensity) * vParticleAlpha;

    vec3 color = mix(
      vec3(255.0),
      vec3(252.0, 132.0, 3.0),
      distanceToCenter
    ) / 255.0;
    float fogVisibility = exp2(
      -FOG_DENSITY * FOG_DENSITY
        * vFogDepth * vFogDepth * LOG2
    );
    gl_FragColor = vec4(color * fogVisibility, alpha);
  }
`;

function easeOutSine(value) {
  return Math.sin((value * Math.PI) / 2);
}

function easeInSine(value) {
  return 1 - Math.cos((value * Math.PI) / 2);
}

function getShowDuration(resultCount) {
  const count = Math.max(1, Math.min(resultCount, 50));
  const spread = THREE.MathUtils.lerp(2, 10, count / 50);
  let longestCardDuration = 0;
  for (let index = 0; index < count; index += 1) {
    longestCardDuration = Math.max(
      longestCardDuration,
      4 + Math.random() * spread,
    );
  }
  return (Math.min(longestCardDuration, 6) / 6) * 8;
}

function getHideDuration(resultCount) {
  const count = Math.max(1, Math.min(resultCount, 50));
  const ratio = count / 50;
  const durationSpread = THREE.MathUtils.lerp(0.5, 2, ratio);
  const delaySpread = THREE.MathUtils.lerp(0.25, 1.5, ratio);
  let longestCardDuration = 0;
  for (let index = 0; index < count; index += 1) {
    const duration = 1 + Math.random() * durationSpread;
    const delay = Math.random() * delaySpread;
    longestCardDuration = Math.max(longestCardDuration, duration + delay);
  }
  return (Math.min(longestCardDuration, 6) / 6) * 10;
}

export class FakeParticles {
  constructor(scene) {
    this.scene = scene;
    this.time = 0;
    this.floatTime = 0;
    this.resultCount = 0;
    this.transition = null;
    this.pendingShow = null;
    this.cameraDirection = new THREE.Vector3();

    const positions = new Float32Array(PARTICLE_AMOUNT * 3);
    for (let index = 0; index < PARTICLE_AMOUNT; index += 1) {
      positions[index * 3] = index;
    }
    this.geometry = new THREE.BufferGeometry();
    this.geometry.setAttribute(
      'position',
      new THREE.BufferAttribute(positions, 3),
    );

    this.material = new THREE.ShaderMaterial({
      uniforms: {
        uTime: { value: 0 },
        uPosOffset: { value: new THREE.Vector3() },
        uCameraVector: { value: new THREE.Vector3() },
        uFade: { value: 1 },
        uSkip: { value: 5 },
        uHeightPower: { value: 0.9 },
        uAmount: { value: PARTICLE_AMOUNT },
        uFloatTime: { value: 0 },
        uDistanceStep: { value: 40 },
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
    this.points.renderOrder = -1;
    this.points.visible = false;
    this.points.name = 'fake-particles';
    this.scene.add(this.points);
  }

  show(origin, camera, resultCount) {
    const request = {
      origin: origin.clone(),
      cameraPosition: camera.position.clone(),
      resultCount,
    };
    if (this.points.visible && this.time > 0.001) {
      this.pendingShow = request;
      this.hide({ preservePending: true });
      return;
    }
    this.beginShow(request);
  }

  beginShow({ origin, cameraPosition, resultCount }) {
    this.pendingShow = null;
    this.resultCount = resultCount;
    this.time = 0;
    this.material.uniforms.uTime.value = 0;
    this.material.uniforms.uPosOffset.value.set(origin.x, 0, origin.z);
    this.cameraDirection.copy(cameraPosition).sub(origin);
    this.cameraDirection.y = 0;
    if (this.cameraDirection.lengthSq() < 0.0001) {
      this.cameraDirection.set(0, 0, 1);
    }
    this.cameraDirection.normalize().multiplyScalar(CAMERA_HORIZONTAL_DISTANCE);
    this.material.uniforms.uCameraVector.value.copy(this.cameraDirection);
    this.points.visible = true;
    this.transition = {
      type: 'show',
      elapsed: 0,
      duration: getShowDuration(resultCount),
      from: 0,
      to: 1,
    };
  }

  hide({ preservePending = false } = {}) {
    if (!preservePending) this.pendingShow = null;
    if (!this.points.visible) return;
    this.transition = {
      type: 'hide',
      elapsed: 0,
      duration: getHideDuration(this.resultCount),
      from: this.time,
      to: 0,
    };
  }

  update(delta) {
    if (!this.points.visible) return;
    this.floatTime += delta * 60;
    this.material.uniforms.uFloatTime.value = this.floatTime;
    if (!this.transition) return;

    const transition = this.transition;
    transition.elapsed += delta;
    const ratio = THREE.MathUtils.clamp(
      transition.elapsed / Math.max(transition.duration, 0.001),
      0,
      1,
    );
    const eased = transition.type === 'show'
      ? easeOutSine(ratio)
      : easeInSine(ratio);
    this.time = THREE.MathUtils.lerp(transition.from, transition.to, eased);
    this.material.uniforms.uTime.value = this.time;

    if (ratio < 1) return;
    this.transition = null;
    if (transition.type === 'hide') {
      this.time = 0;
      this.material.uniforms.uTime.value = 0;
      this.points.visible = false;
      if (this.pendingShow) this.beginShow(this.pendingShow);
    }
  }

  dispose() {
    this.scene.remove(this.points);
    this.geometry.dispose();
    this.material.dispose();
  }
}
