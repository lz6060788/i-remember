import * as THREE from 'three';

const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;

function easeInOutSine(value) {
  return -(Math.cos(Math.PI * value) - 1) / 2;
}

export class CameraRig {
  constructor(camera) {
    this.camera = camera;
    this.yaw = 0;
    this.targetYaw = 0;
    this.zoom = 0.08;
    this.targetZoom = 0.08;
    this.lookAt = new THREE.Vector3(0, 0, 0);
    this.targetLookAt = this.lookAt.clone();
    this.pointer = new THREE.Vector2();
    this.enabled = false;
    this.transition = null;
    this.savedView = null;
    this.cameraPosition = new THREE.Vector3(0, 110, 750);
    this.lookPosition = new THREE.Vector3();
    this.forward = new THREE.Vector3(0, 0, -1);
    this._temp = new THREE.Vector3();
    this._clock = 0;
  }

  setPointer(x, y) {
    this.pointer.set(x, y);
  }

  drag(deltaX, deltaY) {
    if (!this.enabled || this.transition) return;
    this.targetYaw += deltaX * 0.0032 * (1 - this.targetZoom * 0.32);
    const direction = this.getForward(this._temp);
    const movement = deltaY * 1.36 * (1 - this.targetZoom * 0.68);
    this.targetLookAt.addScaledVector(direction, movement);
  }

  zoomBy(amount, pointerBias = 0) {
    if (!this.enabled || this.transition) return;
    if (pointerBias) this.targetYaw += pointerBias * 0.055 * (1 - this.targetZoom);
    this.targetZoom = clamp(this.targetZoom + amount, 0, 1);
  }

  jump(angle, distance = 1350) {
    if (this.transition) return;
    const direction = new THREE.Vector3(Math.sin(angle), 0, Math.cos(angle));
    this.targetLookAt.addScaledVector(direction, distance);
    this.targetYaw = angle + Math.PI;
    this.targetZoom = Math.min(this.targetZoom, 0.18);
  }

  getForward(target = new THREE.Vector3()) {
    return target.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)).normalize();
  }

  focusOn(point, onComplete) {
    if (this.transition) return;
    this.savedView = {
      camera: this.camera.position.clone(),
      look: this.lookPosition.clone(),
      yaw: this.targetYaw,
      zoom: this.targetZoom,
      targetLookAt: this.targetLookAt.clone(),
    };
    const away = this.camera.position.clone().sub(point).normalize();
    const destinationCamera = point.clone().addScaledVector(away, 172);
    destinationCamera.y += 18;
    this.startTransition(destinationCamera, point.clone(), 1.55, onComplete);
  }

  restore(onComplete) {
    if (!this.savedView) {
      onComplete?.();
      return;
    }
    const saved = this.savedView;
    this.savedView = null;
    this.targetYaw = saved.yaw;
    this.yaw = saved.yaw;
    this.targetZoom = saved.zoom;
    this.zoom = saved.zoom;
    this.targetLookAt.copy(saved.targetLookAt);
    this.lookAt.copy(saved.targetLookAt);
    this.startTransition(saved.camera, saved.look, 1.35, onComplete);
  }

  startTransition(cameraTarget, lookTarget, duration, onComplete) {
    this.enabled = false;
    this.transition = {
      elapsed: 0,
      duration,
      fromCamera: this.camera.position.clone(),
      toCamera: cameraTarget.clone(),
      fromLook: this.lookPosition.clone(),
      toLook: lookTarget.clone(),
      onComplete,
    };
  }

  update(delta, elapsed) {
    this._clock += delta;
    if (this.transition) {
      const transition = this.transition;
      transition.elapsed += delta;
      const ratio = clamp(transition.elapsed / transition.duration, 0, 1);
      const eased = easeInOutSine(ratio);
      this.camera.position.lerpVectors(transition.fromCamera, transition.toCamera, eased);
      this.lookPosition.lerpVectors(transition.fromLook, transition.toLook, eased);
      this.camera.lookAt(this.lookPosition);
      this.cameraPosition.copy(this.camera.position);
      if (ratio >= 1) {
        this.transition = null;
        transition.onComplete?.();
      }
      return;
    }

    const damping = 1 - Math.pow(0.0008, delta);
    this.yaw += (this.targetYaw - this.yaw) * damping;
    this.zoom += (this.targetZoom - this.zoom) * damping;
    this.lookAt.lerp(this.targetLookAt, damping * 0.72);

    const distance = (1 - this.zoom) * 745 + 5;
    const cameraHeight = 110 + Math.pow(Math.max(this.zoom, 0.0001), 0.15) * 200 - Math.pow(this.zoom, 40) * 60;
    this.forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));

    const swayAmount = (1 - this.zoom) * 0.62;
    const swayX = Math.sin(elapsed * 0.42) * swayAmount + this.pointer.x * 2.2 * (1 - this.zoom);
    const swayY = Math.sin(elapsed * 0.79) * swayAmount * 0.45 + this.pointer.y * 1.2 * (1 - this.zoom);

    this.lookPosition.copy(this.lookAt);
    this.lookPosition.y = (1 - this.zoom) * 4;
    this.cameraPosition.copy(this.lookPosition).addScaledVector(this.forward, -distance);
    this.cameraPosition.y += cameraHeight;

    const right = this._temp.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.cameraPosition.addScaledVector(right, swayX);
    this.cameraPosition.y += swayY;
    this.camera.position.copy(this.cameraPosition);
    this.camera.fov = lerp(100, 25, this.zoom);
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(this.lookPosition);
  }
}
