import * as THREE from 'three';

const vertexShader = /* glsl */ `
  uniform float uHover;
  uniform float uAppear;
  uniform float uPopScale;
  varying vec2 vUv;
  varying float vHover;
  varying float vFogDepth;
  void main() {
    vUv = uv;
    vHover = uHover;
    vec4 positionLocal = vec4(position, 1.0);
    positionLocal.xyz *= clamp(pow(uAppear, 10.0), 0.08, 1.0);
    positionLocal.xyz *= mix(1.0, uPopScale, uHover);
    vec4 modelViewPosition = modelViewMatrix * positionLocal;
    vFogDepth = -modelViewPosition.z;
    gl_Position = projectionMatrix * modelViewPosition;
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
  varying float vFogDepth;

  const float PI = 3.14159265358979323846264;
  const float FOG_DENSITY = 0.0006;
  const float LOG2 = 1.442695;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }

  void main() {
    vec2 centered = (vUv - .5) * 2.0;
    float radial = length(centered);
    float angle = atan(centered.y, centered.x);
    float grain = hash(vUv * 10.0 + uTime * .0001);
    float threshold = .8;
    float directionalNoise = (
      (cos((angle + PI * .25) * 2.0) + 1.0) * .5
        + (cos(angle + PI * .25) + 1.0) * .5
    ) * .5;
    float fadeOpacity = 1.0 - smoothstep(threshold, 1.0, radial);
    float opacity = (1.0 - step(threshold, radial))
      + mix(1.0, grain, (1.0 - fadeOpacity) * (.75 + directionalNoise * .25))
        * fadeOpacity;
    vec4 photo = texture2D(uTexture, vUv);
    vec3 paper = mix(vec3(1.0), vec3(252.0, 222.0, 184.0) / 255.0, radial);
    vec3 color = mix(paper, photo.rgb, vHover);
    color *= .9 + grain * .2;
    // The legacy shader can produce opacity values above 1.0 at the core.
    // Clamp before normal alpha blending so overlapping nodes do not subtract
    // the destination color and form dark transparent crescents.
    float alpha = clamp(opacity * uOpacity, 0.0, 1.0);
    if (alpha < .012) discard;
    float fogVisibility = exp2(
      -FOG_DENSITY * FOG_DENSITY * vFogDepth * vFogDepth * LOG2
    );
    gl_FragColor = vec4(color * fogVisibility, alpha);
  }
`;

const NAV_ZOOM_THRESHOLD = 0.7;
const NAV_GRID_SPACING = 10;
const NAV_POINT_SIZE = 512;
const NAV_CARD_INSTANCES = 3;
const NAV_ACTIVE_CARD_TARGET = 12;
const NAV_RETENTION_RATIO = 1.65;
const NAV_RETENTION_MARGIN = 5;

function simplexNoise2D(x, y) {
  const skewFactor = 0.366025403784439;
  const unskewFactor = 0.211324865405187;
  const cornerOffset = -0.577350269189626;
  const normalization = 1.79284291400159;
  const gradientScale = 0.85373472095314;
  const inversePeriod = 1 / 289;
  const skew = (x + y) * skewFactor;
  let cellX = Math.floor(x + skew);
  let cellY = Math.floor(y + skew);
  const unskew = (cellX + cellY) * unskewFactor;
  const x0 = x - cellX + unskew;
  const y0 = y - cellY + unskew;
  const stepX = x0 > y0 ? 1 : 0;
  const stepY = 1 - stepX;
  const x1 = x0 + unskewFactor - stepX;
  const y1 = y0 + unskewFactor - stepY;
  const x2 = x0 + cornerOffset;
  const y2 = y0 + cornerOffset;
  cellX -= Math.floor(cellX * inversePeriod) * 289;
  cellY -= Math.floor(cellY * inversePeriod) * 289;

  function contribution(offsetX, offsetY, gridX, gridY) {
    const attenuation = 0.5 - offsetX * offsetX - offsetY * offsetY;
    if (attenuation <= 0) return 0;
    let permutation = gridY;
    permutation *= permutation * 34 + 1;
    permutation = permutation
      - Math.floor(permutation * inversePeriod) * 289
      + gridX;
    permutation *= permutation * 34 + 1;
    permutation = (
      permutation - Math.floor(permutation * inversePeriod) * 289
    ) * 0.024390243902439;
    permutation = (permutation - Math.floor(permutation)) * 2 - 1;
    const height = Math.abs(permutation) - 0.5;
    const gradient = permutation - Math.floor(permutation + 0.5);
    return attenuation ** 4
      * (normalization - gradientScale * (gradient * gradient + height * height))
      * (gradient * offsetX + height * offsetY);
  }

  return 130 * (
    contribution(x1, y1, cellX + stepX, cellY + stepY)
      + contribution(x2, y2, cellX + 1, cellY + 1)
      + contribution(x0, y0, cellX, cellY)
  );
}

function getTerrainNoise(x, z) {
  const primary = simplexNoise2D(x * 0.1, z * 0.1);
  let value = (
    primary + simplexNoise2D(x * 0.005, z * 0.005)
  ) * 0.5;
  value = 1
    - (Math.cos(value * Math.PI) + 1) * 0.5
    - primary
    - simplexNoise2D(x * 0.03, z * 0.03);
  value -=
    simplexNoise2D(x * 0.003 + 2.1, z * 0.003 + 2.1) * 1.5
    + simplexNoise2D(x * 0.3 + 1.1, z * 0.3 + 1.1)
    + simplexNoise2D(x * 0.001 + 1.1, z * 0.001 + 1.1);
  return value * 0.5;
}

function getTerrainPosition(gridX, gridZ, target = new THREE.Vector3()) {
  const x = gridX * NAV_GRID_SPACING;
  const z = gridZ * NAV_GRID_SPACING;
  target.set(
    x + (simplexNoise2D(x * 0.3, z * 0.3) - 0.5) * 8,
    simplexNoise2D(x * 0.0013 + 4, z * 0.0013 + 4) * -40
      + simplexNoise2D(x * 0.0006 + 32, z * 0.0006 + 32) * -90
      + simplexNoise2D(x * 200 + 12, z * 200 + 12) * 10,
    z + (simplexNoise2D(x * 0.4, z * 0.4) - 0.5) * 8,
  );
  return target;
}

function seeded(index) {
  const x = Math.sin(index * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function seededGrid(gridX, gridZ) {
  const value = Math.sin(gridX * 12.9898 + gridZ * 78.233) * 43758.5453;
  return value - Math.floor(value);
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
    this.navLayoutKey = '';
    this.group = new THREE.Group();
    this.group.name = 'memory-cloud';
    this.scene.add(this.group);
    this.geometry = new THREE.PlaneGeometry(NAV_POINT_SIZE, NAV_POINT_SIZE, 1, 1);
    this.textureLoader = new THREE.TextureLoader();
    this._lookMatrix = new THREE.Matrix4();
    this._tempScale = new THREE.Vector3();
    this.ready = this.setMemories(memories);
  }

  async setMemories(memories) {
    const total = memories.length;
    let loaded = 0;
    const entries = await Promise.all(memories.map(async (memory, index) => {
      const texture = await this.loadTexture(memory.image);
      loaded += 1;
      this.onProgress?.(loaded / total);
      return { memory, texture, index };
    }));
    const cards = [];
    entries.forEach(({ memory, texture, index }) => {
      for (let instance = 0; instance < NAV_CARD_INSTANCES; instance += 1) {
        const card = this.createCard(
          memory,
          texture,
          index * NAV_CARD_INSTANCES + instance,
          instance > 0,
        );
        cards.push(card);
        this.cards.push(card);
        this.group.add(card);
      }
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

  createCard(memory, texture, index, isReplica = false) {
    const material = new THREE.ShaderMaterial({
      uniforms: {
        uTexture: { value: texture },
        uHover: { value: 0 },
        uAppear: { value: 0 },
        uPopScale: { value: 3 },
        uOpacity: { value: 0 },
        uTime: { value: 0 },
      },
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(this.geometry, material);
    mesh.userData.memory = memory;
    mesh.userData.index = index;
    mesh.userData.isReplica = isReplica;
    mesh.userData.hoverTarget = 0;
    mesh.userData.appearTarget = 1;
    mesh.userData.opacityTarget = 0;
    mesh.userData.targetPosition = new THREE.Vector3();
    mesh.userData.floatPhase = seeded(index + 7) * Math.PI * 2;
    mesh.userData.floatSpeed = 0.15 + seeded(index + 19) * 0.22;
    mesh.userData.baseScale = 0.62 + seeded(index + 31) * 0.52;
    mesh.userData.searchScale = 0.05 + seeded(index + 43) * 0.08;
    mesh.userData.gridX = null;
    mesh.userData.gridZ = null;
    mesh.userData.terrainNoise = 0;
    mesh.renderOrder = 2;
    return mesh;
  }

  layoutExplore(center) {
    this.searchMode = false;
    this.navLayoutKey = '';
    this.cards.forEach((card) => {
      card.userData.gridX = null;
      card.userData.gridZ = null;
      card.userData.opacityTarget = 0;
      card.material.uniforms.uPopScale.value = 3;
    });
    this.interactiveCards = this.cards;
    this.refreshExploreLayout(center, 1);
  }

  layoutSearch(results, center, yaw) {
    this.searchMode = true;
    const resultSet = new Set(results.map((memory) => memory.id));
    const matches = this.cards.filter((card) => (
      !card.userData.isReplica && resultSet.has(card.userData.memory.id)
    ));
    const matchSet = new Set(matches);
    const count = Math.max(matches.length, 1);
    const span = (count / (count + 1) - 0.5) * Math.PI * 2;
    const startAngle = yaw + Math.PI / 2 + (Math.PI - span) / 2;
    const cameraDirection = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw));
    matches.forEach((card, index) => {
      const randomRadius = seeded(index + count * 17 + 61);
      const randomOffset = seeded(index + count * 23 + 73);
      const randomHeight = seeded(index + count * 29 + 89);
      const angle = startAngle + (index / count) * span;
      const radius = 500 + randomRadius * 1000;
      const offset = (randomOffset * 2 - 0.5) * 300;
      card.userData.targetPosition.set(
        center.x - Math.sin(angle) * radius + cameraDirection.x * offset,
        320 + randomHeight * 240,
        center.z + Math.cos(angle) * radius + cameraDirection.z * offset,
      );
      card.userData.opacityTarget = 1;
      card.userData.appearTarget = 1;
      card.material.uniforms.uPopScale.value = 1.3;
      card.visible = true;
    });
    this.cards.filter((card) => !matchSet.has(card)).forEach((card) => {
      card.userData.opacityTarget = 0;
    });
    this.interactiveCards = matches;
  }

  refreshExploreLayout(center, zoom) {
    const centerGridX = Math.trunc(center.x / NAV_GRID_SPACING);
    const centerGridZ = Math.trunc(center.z / NAV_GRID_SPACING);
    const radius = Math.round(
      THREE.MathUtils.lerp(24, 12, smoothstep(NAV_ZOOM_THRESHOLD, 1, zoom)),
    );
    const layoutKey = `${centerGridX}:${centerGridZ}:${radius}`;
    if (layoutKey === this.navLayoutKey) return;
    this.navLayoutKey = layoutKey;

    // Populate a wide inner field, then keep each node until it passes a larger,
    // slightly staggered outer boundary. This prevents a whole row of cards from
    // being recycled as soon as the camera crosses one terrain cell.
    const retentionRadius = Math.max(
      14,
      Math.floor(radius * NAV_RETENTION_RATIO),
    );
    const available = new Set(this.cards);
    const occupiedKeys = new Set();
    let innerCardCount = 0;
    this.cards.forEach((card) => {
      const user = card.userData;
      if (user.gridX === null || user.gridZ === null) return;
      const cardRetentionRadius = retentionRadius
        + Math.floor(seeded(user.index + 107) * NAV_RETENTION_MARGIN);
      const gridDistance = Math.max(
        Math.abs(user.gridX - centerGridX),
        Math.abs(user.gridZ - centerGridZ),
      );
      if (gridDistance > cardRetentionRadius) return;
      available.delete(card);
      occupiedKeys.add(`${user.gridX}:${user.gridZ}`);
      if (gridDistance <= radius) innerCardCount += 1;
      user.opacityTarget = 1;
      card.visible = true;
    });

    const candidates = [];
    for (let gridX = centerGridX - radius; gridX <= centerGridX + radius; gridX += 1) {
      for (let gridZ = centerGridZ - radius; gridZ <= centerGridZ + radius; gridZ += 1) {
        const candidateKey = `${gridX}:${gridZ}`;
        if (occupiedKeys.has(candidateKey)) continue;
        const x = gridX * NAV_GRID_SPACING;
        const z = gridZ * NAV_GRID_SPACING;
        const noise = getTerrainNoise(x, z);
        if (noise > 0.75) {
          candidates.push({
            gridX,
            gridZ,
            noise,
            score: seededGrid(gridX, gridZ),
          });
        }
      }
    }
    candidates.sort((a, b) => b.score - a.score);

    const assignments = [];
    const assignmentLimit = Math.min(
      available.size,
      Math.max(0, NAV_ACTIVE_CARD_TARGET - innerCardCount),
    );
    candidates.slice(0, assignmentLimit).forEach((candidate) => {
      const [card] = available;
      if (!card) return;
      available.delete(card);
      assignments.push([card, candidate]);
    });

    assignments.forEach(([card, candidate]) => {
      const user = card.userData;
      user.gridX = candidate.gridX;
      user.gridZ = candidate.gridZ;
      user.terrainNoise = candidate.noise;
      getTerrainPosition(candidate.gridX, candidate.gridZ, user.targetPosition);
      card.position.copy(user.targetPosition);
      card.material.uniforms.uOpacity.value = 0;
      user.opacityTarget = 1;
      card.visible = true;
    });
    available.forEach((card) => {
      card.userData.opacityTarget = 0;
      card.userData.gridX = null;
      card.userData.gridZ = null;
    });
  }

  addMemory(memory) {
    return this.loadTexture(memory.image).then((texture) => {
      const firstIndex = this.cards.length;
      const cards = Array.from({ length: NAV_CARD_INSTANCES }, (_, instance) => {
        const card = this.createCard(
          memory,
          texture,
          firstIndex + instance,
          instance > 0,
        );
        card.position.set(0, -500, 0);
        card.userData.appearTarget = 0;
        this.cards.push(card);
        this.group.add(card);
        return card;
      });
      this.memories.push(memory);
      this.layoutExplore(this.lastCenter || new THREE.Vector3());
      window.setTimeout(() => {
        cards.forEach((card) => { card.userData.appearTarget = 1; });
      }, 80);
      return cards[0];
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
    const previous = this.selected;
    if (previous && previous !== card) {
      previous.userData.hoverTarget = previous === this.hovered ? 1 : 0;
      previous.renderOrder = previous === this.hovered ? 100 : 2;
    }
    this.selected = card;
    if (card) {
      card.userData.hoverTarget = 1;
      card.renderOrder = 200;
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
    if (this.hovered && this.hovered !== this.selected) {
      this.hovered.userData.hoverTarget = 0;
      this.hovered.renderOrder = 2;
    }
    this.hovered = card;
    if (this.hovered) {
      this.hovered.userData.hoverTarget = 1;
      this.hovered.renderOrder = this.hovered === this.selected ? 200 : 100;
    }
    this.onHover?.(card);
  }

  selectHovered() {
    if (!this.interactionEnabled || !this.hovered) return false;
    this.onSelect?.(this.hovered);
    return true;
  }

  update(delta, elapsed, cameraTarget, zoom, integrity) {
    this.lastCenter = cameraTarget.clone();
    const reveal = this.searchMode ? 1 : smoothstep(NAV_ZOOM_THRESHOLD, 0.74, zoom);
    if (!this.searchMode && zoom > NAV_ZOOM_THRESHOLD) {
      this.refreshExploreLayout(cameraTarget, zoom);
    }
    this.cards.forEach((card) => {
      const user = card.userData;
      const moveDamping = 1 - Math.pow(0.018, delta);
      card.position.lerp(user.targetPosition, moveDamping);
      if (this.searchMode) {
        card.position.y += Math.sin(elapsed * user.floatSpeed + user.floatPhase) * delta * 1.8;
      }
      card.lookAt(this.camera.position);

      const distance = card.position.distanceTo(this.camera.position);
      const scale = this.searchMode
        ? user.searchScale
        : (3 / Math.max(distance, 1))
          * THREE.MathUtils.lerp(0.4, 1, user.terrainNoise)
          * (window.devicePixelRatio || 1);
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
