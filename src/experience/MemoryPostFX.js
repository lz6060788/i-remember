import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { AfterimagePass } from 'three/examples/jsm/postprocessing/AfterimagePass.js';
import { RGBShiftShader } from 'three/examples/jsm/shaders/RGBShiftShader.js';
import { HorizontalTiltShiftShader } from 'three/examples/jsm/shaders/HorizontalTiltShiftShader.js';
import { VerticalTiltShiftShader } from 'three/examples/jsm/shaders/VerticalTiltShiftShader.js';

const MemoryShader = {
  name: 'MemoryShader',
  uniforms: {
    tDiffuse: { value: null },
    time: { value: 0 },
    integrity: { value: 0.87 },
    zoom: { value: 0 },
    resolution: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform float time;
    uniform float integrity;
    uniform float zoom;
    uniform vec2 resolution;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec4 source = texture2D(tDiffuse, vUv);
      float memoryLoss = 1.0 - integrity;
      float noise = rand(gl_FragCoord.xy + floor(time * 11.0));
      vec3 charcoal = vec3(0.043, 0.043, 0.045);
      vec3 color = mix(source.rgb, charcoal, memoryLoss * 0.72);
      color = mix(color, vec3(noise), 0.025 + memoryLoss * 0.09);

      float wave = sin(vUv.x * 3.14159265 + time * 0.015) * 0.035;
      float vertical = clamp((1.0 - vUv.y * (0.86 + wave) + pow(zoom, 1.3)) * 1.9, 0.0, 1.0);
      vec3 coldLight = vec3(0.87, 0.91, 0.92);
      color = mix(color, mix(color, coldLight, 0.08), 1.0 - smoothstep(0.0, 1.0, vertical));

      vec2 centered = (vUv - 0.5) * vec2(resolution.x / max(resolution.y, 1.0), 1.0);
      float vignette = smoothstep(0.92, 0.24, length(centered));
      color *= mix(0.48, 1.0, vignette);
      color += (noise - 0.5) / 255.0;
      gl_FragColor = vec4(color, 1.0);
    }
  `,
};

export class MemoryPostFX {
  constructor(renderer, scene, camera, { mobile = false } = {}) {
    this.renderer = renderer;
    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.afterimage = new AfterimagePass(0.82);
    this.rgbShift = new ShaderPass(RGBShiftShader);
    this.horizontalBlur = new ShaderPass(HorizontalTiltShiftShader);
    this.verticalBlur = new ShaderPass(VerticalTiltShiftShader);
    this.memoryPass = new ShaderPass(MemoryShader);

    this.rgbShift.uniforms.amount.value = mobile ? 0.00008 : 0.00016;
    this.rgbShift.uniforms.angle.value = 0.32;
    this.afterimage.uniforms.damp.value = mobile ? 0.76 : 0.84;
    this.composer.addPass(this.renderPass);
    if (!mobile) this.composer.addPass(this.afterimage);
    this.composer.addPass(this.rgbShift);
    this.composer.addPass(this.horizontalBlur);
    this.composer.addPass(this.verticalBlur);
    this.composer.addPass(this.memoryPass);
  }

  update(time, zoom, integrity, width, height, memoryInForeground = false) {
    this.memoryPass.uniforms.time.value = time;
    this.memoryPass.uniforms.zoom.value = zoom;
    this.memoryPass.uniforms.integrity.value += (integrity - this.memoryPass.uniforms.integrity.value) * 0.04;
    this.memoryPass.uniforms.resolution.value.set(width, height);
    const blur = THREE.MathUtils.lerp(0.00018, 0.00125, (1 - zoom) * 0.6);
    this.horizontalBlur.uniforms.h.value = blur;
    this.verticalBlur.uniforms.v.value = blur;
    this.horizontalBlur.uniforms.r.value = 0.5;
    this.verticalBlur.uniforms.r.value = 0.5;
    this.rgbShift.uniforms.amount.value = 0.0001 + (1 - integrity) * 0.00055;
    if (this.afterimage.uniforms?.damp) {
      this.afterimage.uniforms.damp.value = memoryInForeground
        ? 0
        : 0.78 + (1 - zoom) * 0.07;
    }
  }

  resize(width, height) {
    this.composer.setSize(width, height);
  }

  render(delta) {
    this.composer.render(delta);
  }

  dispose() {
    this.composer.dispose();
  }
}
