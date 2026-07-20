import * as THREE from 'three';
import { CameraRig } from './CameraRig.js';
import { ParticleTerrain } from './ParticleTerrain.js';
import { FakeParticles } from './FakeParticles.js';
import { MemoryCloud } from './MemoryCloud.js';
import { MemoryPostFX } from './MemoryPostFX.js';

export class MemoryExperience {
  constructor(container, memories, callbacks = {}) {
    this.container = container;
    this.memories = memories;
    this.callbacks = callbacks;
    this.mobile = window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 760;
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.integrity = 0.87;
    this.running = true;
    this.dragging = false;
    this.pointerDown = new THREE.Vector2();
    this.lastPointer = new THREE.Vector2();
    this.pointer = new THREE.Vector2();
    this.movedDistance = 0;
    this.boundHandlers = [];

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x070707);
    this.camera = new THREE.PerspectiveCamera(100, 1, 0.05, 3600);
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.mobile,
      alpha: false,
      powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x070707, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.setPixelRatio(this.getPixelRatio());
    this.renderer.domElement.setAttribute('aria-label', '可交互的三维记忆场景');
    this.container.appendChild(this.renderer.domElement);

    this.rig = new CameraRig(this.camera);
    this.rig.update(1 / 60, 0);
    this.terrain = new ParticleTerrain(this.scene, { mobile: this.mobile });
    this.fakeParticles = new FakeParticles(this.scene);
    this.cloud = new MemoryCloud(this.scene, this.camera, memories, {
      onProgress: callbacks.onProgress,
      onHover: (card) => callbacks.onHover?.(card),
      onSelect: (card) => callbacks.onSelect?.(card.userData.memory, card),
    });
    this.postFX = new MemoryPostFX(this.renderer, this.scene, this.camera, { mobile: this.mobile });
    this.clock = new THREE.Clock();
    this.ready = this.cloud.ready;
    this.setupEvents();
    this.resize();
    this.animate();
  }

  getPixelRatio() {
    return Math.min(window.devicePixelRatio || 1, this.mobile ? 1.2 : 1.65);
  }

  setupEvents() {
    const canvas = this.renderer.domElement;
    this.listen(canvas, 'pointerdown', (event) => this.onPointerDown(event));
    this.listen(window, 'pointermove', (event) => this.onPointerMove(event));
    this.listen(window, 'pointerup', (event) => this.onPointerUp(event));
    this.listen(canvas, 'pointercancel', (event) => this.onPointerUp(event));
    this.listen(canvas, 'wheel', (event) => this.onWheel(event), { passive: false });
    this.listen(canvas, 'dblclick', (event) => this.onDoubleClick(event));
    this.listen(window, 'resize', () => this.resize());
    this.listen(document, 'visibilitychange', () => {
      this.running = !document.hidden;
      if (this.running) this.clock.getDelta();
    });
  }

  listen(target, type, listener, options) {
    target.addEventListener(type, listener, options);
    this.boundHandlers.push(() => target.removeEventListener(type, listener, options));
  }

  updatePointer(event) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const y = (event.clientY - rect.top) / rect.height;
    this.pointer.set(x * 2 - 1, -(y * 2 - 1));
    this.cloud.setPointer(this.pointer.x, this.pointer.y);
    this.rig.setPointer(this.pointer.x, this.pointer.y);
  }

  onPointerDown(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    window.getSelection()?.removeAllRanges();
    this.updatePointer(event);
    this.dragging = true;
    this.movedDistance = 0;
    this.pointerDown.set(event.clientX, event.clientY);
    this.lastPointer.copy(this.pointerDown);
    this.renderer.domElement.setPointerCapture?.(event.pointerId);
    this.callbacks.onDragState?.(true);
  }

  onPointerMove(event) {
    this.updatePointer(event);
    if (!this.dragging) return;
    if (event.cancelable) event.preventDefault();
    const current = new THREE.Vector2(event.clientX, event.clientY);
    const delta = current.clone().sub(this.lastPointer);
    this.movedDistance += delta.length();
    this.rig.drag(delta.x, delta.y);
    this.lastPointer.copy(current);
  }

  onPointerUp(event) {
    if (!this.dragging) return;
    this.dragging = false;
    this.callbacks.onDragState?.(false);
    if (this.movedDistance < 8) this.cloud.selectHovered();
    try { this.renderer.domElement.releasePointerCapture?.(event.pointerId); } catch { /* no capture */ }
  }

  onWheel(event) {
    if (!this.rig.enabled) return;
    event.preventDefault();
    const amount = -Math.sign(event.deltaY) * Math.min(Math.abs(event.deltaY) * 0.00075, 0.11);
    this.rig.zoomBy(amount, this.pointer.x);
    this.callbacks.onFirstZoom?.();
  }

  onDoubleClick(event) {
    if (!this.rig.enabled) return;
    event.preventDefault();
    if (!this.cloud.selectHovered()) {
      this.rig.zoomBy(0.2, this.pointer.x);
      this.callbacks.onFirstZoom?.();
    }
  }

  enableExplore() {
    this.rig.enabled = true;
    this.cloud.setInteractionEnabled(true);
  }

  disableExplore() {
    this.rig.enabled = false;
    this.cloud.setInteractionEnabled(false);
  }

  setIntegrity(value) {
    this.integrity = THREE.MathUtils.clamp(value, 0.1, 1);
  }

  randomJump() {
    const angle = Math.random() * Math.PI * 2;
    this.rig.jump(angle, 900 + Math.random() * 700);
  }

  showSearchResults(results) {
    this.cloud.layoutSearch(results, this.rig.lookAt, this.rig.yaw);
    this.fakeParticles.show(this.rig.lookAt, this.camera, results.length);
    this.rig.targetZoom = 0;
    this.rig.enabled = false;
    this.cloud.setInteractionEnabled(true);
  }

  clearSearchResults() {
    this.cloud.layoutExplore(this.rig.lookAt);
    this.fakeParticles.hide();
    this.enableExplore();
  }

  focusMemory(memory, onComplete) {
    const card = this.cloud.cards.find((item) => item.userData.memory.id === memory.id);
    if (!card) return;
    this.disableExplore();
    this.cloud.setSelected(card);
    this.rig.focusOn(card.position.clone(), onComplete);
  }

  restoreFromMemory(onComplete) {
    this.cloud.setSelected(null);
    this.rig.restore(() => {
      if (this.cloud.searchMode) {
        this.rig.enabled = false;
        this.cloud.setInteractionEnabled(true);
      } else {
        this.enableExplore();
      }
      onComplete?.();
    });
  }

  async addMemory(memory) {
    const card = await this.cloud.addMemory(memory);
    this.terrain.pulse();
    this.setIntegrity(Math.min(0.97, this.integrity + 0.025));
    return card;
  }

  resize() {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    const pixelRatio = this.getPixelRatio();
    this.camera.aspect = width / Math.max(height, 1);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.postFX.resize(width, height);
    this.terrain.resize(pixelRatio);
  }

  animate = () => {
    this.frameId = requestAnimationFrame(this.animate);
    if (!this.running) return;
    const delta = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    this.rig.update(this.reducedMotion ? Math.min(delta, 1 / 120) : delta, elapsed);
    this.terrain.update(
      this.camera,
      this.rig.lookAt,
      elapsed,
      this.rig.zoom,
      this.integrity,
    );
    this.fakeParticles.update(delta);
    this.cloud.update(delta, elapsed, this.rig.lookAt, this.rig.zoom, this.integrity);
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.postFX.update(
      elapsed,
      this.rig.zoom,
      this.integrity,
      width,
      height,
      Boolean(this.cloud.hovered || this.cloud.selected),
    );
    this.postFX.render(delta);
    this.callbacks.onFrame?.({ zoom: this.rig.zoom, target: this.rig.lookAt });
  };

  dispose() {
    cancelAnimationFrame(this.frameId);
    this.boundHandlers.forEach((remove) => remove());
    this.cloud.dispose();
    this.fakeParticles.dispose();
    this.terrain.dispose();
    this.postFX.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
