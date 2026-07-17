import * as THREE from 'three';

const vertexShader = /* glsl */ `
  uniform float uHover;
  uniform float uAppear;
  varying vec2 vUv;
  varying float vHover;
  void main() {
    vUv = uv;
    vHover = uHover;
    vec3 pos = position;
    float scale = mix(0.08, 1.0, pow(uAppear, 3.0));
    scale *= mix(1.0, 1.22, uHover);
    pos *= scale;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;
  uniform sampler2D uTexture;
  uniform float uHover;
  uniform float uOpacity;
  uniform float uTime;
  varying vec2 vUv;
  varying float vHover;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }

  void main() {
    vec2 centered = (vUv - .5) * 2.0;
    float radial = length(centered);
    float angle = atan(centered.y, centered.x);
    float grain = hash(vUv * 310.0 + floor(uTime * 7.0));
    float torn = sin(angle * 5.0 + grain * 2.0) * .025 + grain * .055;
    float edge = 1.0 - smoothstep(.72 - torn, 1.02, radial);
    float core = 1.0 - smoothstep(.0, .92, radial);
    vec4 photo = texture2D(uTexture, vUv);
    vec3 paper = mix(vec3(1.0, .98, .93), vec3(.98, .74, .47), radial * .46 + grain * .09);
    float reveal = .18 + vHover * .82;
    vec3 color = mix(paper, photo.rgb, reveal);
    color *= .9 + grain * .18;
    float alpha = edge * uOpacity * mix(.72, 1.0, core);
    if (alpha < .012) discard;
    gl_FragColor = vec4(color, alpha);
  }
`;

function seeded(index) {
  const x = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function smoothstep(min, max, value) {
  const x = THREE.MathUtils.clamp((value - min) / (max - min), 0, 1);
  return x * x * (3 - 2 * x);
}

export class MemoryCloud {
  constructor(scene, camera, memories, { onProgress, onHover, onSelect } = {}) {
    this.scene = scene;
    this.camera = camera;
    this.memories = memories;
    this.onProgress = onProgress;
    this.onHover = onHover;
    this.onSelect = onSelect;
    this.cards = [];
    this.interactiveCards = [];
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2(10, 10);
    this.hovered = null;
    this.selected = null;
    this.interactionEnabled = false;
    this.searchMode = false;
    this.group = new THREE.Group();
    this.group.name = 'memory-cloud';
    this.scene.add(this.group);
    this.geometry = new THREE.PlaneGeometry(142, 142, 1, 1);
    this.textureLoader = new THREE.TextureLoader();
    this._lookMatrix = new THREE.Matrix4();
    this._tempScale = new THREE.Vector3();
    this.ready = this.setMemories(memories);
  }

  async setMemories(memories) {
    const total = memories.length;
    let loaded = 0;
    const cards = await Promise.all(memories.map(async (memory, index) => {
      const texture = await this.loadTexture(memory.image);
      loaded += 1;
      this.onProgress?.(loaded / total);
      return this.createCard(memory, texture, index);
    }));
    cards.forEach((card) => {
      this.cards.push(card);
      this.group.add(card);
    });
    this.layoutExplore(new THREE.Vector3());
    return cards;
  }

  loadTexture(url) {
    return new Promise((resolve) => {
      this.textureLoader.load(url, (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        resolve(texture);
      }, undefined, () => {
        const fallback = new THREE.CanvasTexture(this.createFallbackCanvas());
        fallback.colorSpace = THREE.SRGBColorSpace;
        resolve(fallback);
      });
    });
  }

  createFallbackCanvas() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const context = canvas.getContext('2d');
    const gradient = context.createRadialGradient(90, 80, 5, 128, 128, 190);
    gradient.addColorStop(0, '#f4c07e');
    gradient.addColorStop(0.45, '#8b4332');
    gradient.addColorStop(1, '#161314');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    return canvas;
  }

  createCard(memory, texture, index) {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTexture: { value: texture },
        uHover: { value: 0 },
        uAppear: { value: 0 },
        uOpacity: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.geometry, material);
    mesh.userData.memory = memory;
    mesh.userData.index = index;
    mesh.userData.hoverTarget = 0;
    mesh.userData.appearTarget = 1;
    mesh.userData.opacityTarget = 0;
    mesh.userData.targetPosition = new THREE.Vector3();
    mesh.userData.floatPhase = seeded(index + 7) * Math.PI * 2;
    mesh.userData.floatSpeed = 0.15 + seeded(index + 19) * 0.22;
    mesh.userData.baseScale = 0.62 + seeded(index + 31) * 0.52;
    mesh.renderOrder = 2;
    return mesh;
  }

  layoutExplore(center) {
    this.searchMode = false;
    const golden = Math.PI * (3 - Math.sqrt(5));
    this.cards.forEach((card, index) => {
      const angle = index * golden + 0.32;
      const radius = 390 + (index % 4) * 205 + seeded(index + 4) * 250;
      card.userData.targetPosition.set(
        center.x + Math.sin(angle) * radius,
        32 + seeded(index + 16) * 245,
        center.z + Math.cos(angle) * radius,
      );
      card.userData.opacityTarget = 1;
      card.visible = true;
    });
    this.interactiveCards = this.cards;
  }

  layoutSearch(results, center, yaw) {
    this.searchMode = true;
    const resultSet = new Set(results.map((memory) => memory.id));
    const matches = this.cards.filter((card) => resultSet.has(card.userData.memory.id));
    const count = Math.max(matches.length, 1);
    const span = Math.min(Math.PI * 1.18, 0.32 * count);
    matches.forEach((card, index) => {
      const ratio = count === 1 ? 0.5 : index / (count - 1);
      const angle = yaw + Math.PI + (ratio - 0.5) * span;
      const radius = 560 + Math.sin(ratio * Math.PI) * 160;
      card.userData.targetPosition.set(
        center.x + Math.sin(angle) * radius,
        125 + Math.sin(ratio * Math.PI) * 210 + (index % 2) * 28,
        center.z + Math.cos(angle) * radius,
      );
      card.userData.opacityTarget = 1;
      card.userData.appearTarget = 1;
      card.visible = true;
    });
    this.cards.filter((card) => !resultSet.has(card.userData.memory.id)).forEach((card) => {
      card.userData.opacityTarget = 0;
    });
    this.interactiveCards = matches;
  }

  addMemory(memory) {
    return this.loadTexture(memory.image).then((texture) => {
      const card = this.createCard(memory, texture, this.cards.length);
      card.position.set(0, -500, 0);
      card.userData.appearTarget = 0;
      this.cards.push(card);
      this.memories.push(memory);
      this.group.add(card);
      this.layoutExplore(this.lastCenter || new THREE.Vector3());
      window.setTimeout(() => { card.userData.appearTarget = 1; }, 80);
      return card;
    });
  }

  setPointer(x, y) {
    this.pointer.set(x, y);
  }

  setInteractionEnabled(enabled) {
    this.interactionEnabled = enabled;
    if (!enabled) this.setHovered(null);
  }

  setSelected(card) {
    this.selected = card;
    if (card) {
      card.userData.hoverTarget = 1;
      this.interactiveCards = [card];
    } else {
      this.interactiveCards = this.searchMode ? this.interactiveCards : this.cards;
    }
  }

  pick() {
    if (!this.interactionEnabled || this.selected) return;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const intersections = this.raycaster.intersectObjects(this.interactiveCards, false);
    const card = intersections.find(({ object }) => object.material.uniforms.uOpacity.value > 0.16)?.object || null;
    this.setHovered(card);
  }

  setHovered(card) {
    if (card === this.hovered) return;
    if (this.hovered && this.hovered !== this.selected) this.hovered.userData.hoverTarget = 0;
    this.hovered = card;
    if (this.hovered) this.hovered.userData.hoverTarget = 1;
    this.onHover?.(card);
  }

  selectHovered() {
    if (!this.interactionEnabled || !this.hovered) return false;
    this.onSelect?.(this.hovered);
    return true;
  }

  update(delta, elapsed, cameraTarget, zoom, integrity) {
    this.lastCenter = cameraTarget.clone();
    const reveal = this.searchMode ? 1 : smoothstep(0.04, 0.58, zoom);
    this.cards.forEach((card) => {
      const user = card.userData;
      if (!this.searchMode && card.position.distanceTo(cameraTarget) > 2800 && !this.selected) {
        const angle = user.index * 2.399963 + cameraTarget.x * 0.0001;
        user.targetPosition.set(
          cameraTarget.x + Math.sin(angle) * (520 + (user.index % 5) * 190),
          35 + seeded(user.index + 16) * 240,
          cameraTarget.z + Math.cos(angle) * (520 + (user.index % 5) * 190),
        );
      }
      const moveDamping = 1 - Math.pow(0.018, delta);
      card.position.lerp(user.targetPosition, moveDamping);
      card.position.y += Math.sin(elapsed * user.floatSpeed + user.floatPhase) * delta * 1.8;
      card.lookAt(this.camera.position);

      const distance = card.position.distanceTo(this.camera.position);
      const scale = THREE.MathUtils.clamp(distance / 720, 0.5, 1.34) * user.baseScale;
      card.scale.setScalar(scale);
      const uniform = card.material.uniforms;
      uniform.uHover.value += (user.hoverTarget - uniform.uHover.value) * (1 - Math.pow(0.0005, delta));
      uniform.uAppear.value += (user.appearTarget - uniform.uAppear.value) * (1 - Math.pow(0.006, delta));
      const opacityTarget = user.opacityTarget * reveal * integrity;
      uniform.uOpacity.value += (opacityTarget - uniform.uOpacity.value) * (1 - Math.pow(0.012, delta));
      uniform.uTime.value = elapsed + user.floatPhase;
      card.visible = uniform.uOpacity.value > 0.006 || user.opacityTarget > 0;
    });
    this.pick();
  }

  dispose() {
    this.cards.forEach((card) => {
      card.material.uniforms.uTexture.value.dispose();
      card.material.dispose();
    });
    this.geometry.dispose();
    this.scene.remove(this.group);
  }
}
