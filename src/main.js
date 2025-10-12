import * as THREE from 'three';
import { ParticleSystem } from './ParticleSystem.js';
import { Controls } from './Controls.js';

/**
 * 主应用类
 * 负责初始化Three.js场景、渲染循环和用户交互
 */
class App {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.particleSystem = null;
        this.clock = new THREE.Clock();
        this.animationId = null;
        this.axisHelper = new THREE.AxesHelper(100000);
        
        // 相机控制相关
        this.controlsPanel = null;
        this.isDragging = false;
        this.lastMousePosition = new THREE.Vector2();
        this.cameraOffset = new THREE.Vector3(50, 150, 500);
        this.cameraTarget = new THREE.Vector3(0, 0, 0);   // 相机目标位置
    
        this.init();
        this.setupEventListeners();
        this.animate();
    }

    /**
     * 初始化Three.js场景
     */
    init() {
        // 创建场景
        this.scene = new THREE.Scene();
        this.scene.fog = new THREE.Fog(0x000000, 1000, 3000);

        // 创建相机 - 接近平行于地形，支持无限拖拽
        this.camera = new THREE.PerspectiveCamera(
            90, // 减小FOV，使视角更接近平行
            window.innerWidth / window.innerHeight,
            0.1,
            5000
        );

        // 创建粒子系统
        this.particleSystem = new ParticleSystem(this.scene);

        // 创建控制面板
        this.controlsPanel = new Controls(this.particleSystem, this.camera, this.cameraTarget);

        // 设置相机初始位置 - 接近平行视角
        this.camera.position.copy(this.controlsPanel.cameraOffset);
        this.camera.lookAt(this.cameraTarget);

        // 创建渲染器
        this.renderer = new THREE.WebGLRenderer({ 
            antialias: true,
            alpha: true
        });
        this.renderer.setSize(window.innerWidth, window.innerHeight);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
        this.renderer.setClearColor(0x000000, 1);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

        // 添加到DOM
        document.getElementById('canvas-container').appendChild(this.renderer.domElement);

        // 设置Controls类的相机更新回调
        this.controlsPanel.setCameraUpdateCallback(() => {
            this.updateCameraFromControls();
        });

        // 设置Controls类的相机同步回调
        // this.setupControlsSync();

        // // 添加坐标轴辅助器
        // this.scene.add(this.axisHelper);
    }

    /**
     * 设置事件监听器
     */
    setupEventListeners() {
        // 窗口大小变化
        window.addEventListener('resize', () => {
            this.camera.aspect = window.innerWidth / window.innerHeight;
            this.camera.updateProjectionMatrix();
            this.renderer.setSize(window.innerWidth, window.innerHeight);
        });

        // 鼠标事件 - 自定义拖拽控制
        this.renderer.domElement.addEventListener('mousedown', this.onMouseDown.bind(this));
        this.renderer.domElement.addEventListener('mousemove', this.onMouseMove.bind(this));
        this.renderer.domElement.addEventListener('mouseup', this.onMouseUp.bind(this));
        this.renderer.domElement.addEventListener('wheel', this.onWheel.bind(this));

        // 触摸事件支持
        this.renderer.domElement.addEventListener('touchstart', this.onTouchStart.bind(this));
        this.renderer.domElement.addEventListener('touchmove', this.onTouchMove.bind(this));
        this.renderer.domElement.addEventListener('touchend', this.onTouchEnd.bind(this));

        // 重置控制按钮
        const resetButton = document.getElementById('reset-controls');
        if (resetButton) {
            resetButton.addEventListener('click', () => {
                if (this.controlsPanel) {
                    this.controlsPanel.resetToDefaults();
                }
            });
        }
    }

    /**
     * 递归搜索GUI控制器
     */
    findControllerByName(gui, name) {
        // 搜索当前层级的控制器
        const controller = gui.controllers.find(c => c._name === name);
        if (controller) {
            return controller;
        }
        
        // 递归搜索子文件夹
        for (const folder of gui.children) {
            const found = this.findControllerByName(folder, name);
            if (found) {
                return found;
            }
        }
        
        return null;
    }

    /**
     * 从Controls更新相机位置
     */
    updateCameraFromControls() {
        console.log(this.controlsPanel.controls)
        const { controls, cameraTarget, cameraOffset } = this.controlsPanel;
        // 计算相机的基础位置 - 考虑旋转和偏移
        const baseDistance = Math.sqrt(cameraOffset.x * cameraOffset.x + cameraOffset.z * cameraOffset.z);
        const rotatedX = Math.sin(controls.cameraRotation) * baseDistance;
        const rotatedZ = Math.cos(controls.cameraRotation) * baseDistance;

        // 计算基础相机位置（不考虑俯仰角度）
        const baseCameraX = cameraTarget.x + rotatedX;
        const baseCameraZ = cameraTarget.z + rotatedZ;
        const baseCameraY = cameraTarget.y + cameraOffset.y;

        // 应用垂直朝向（俯仰角度）
        if (controls.cameraPitch !== 0) {
            // 计算相机到目标点的水平距离
            const horizontalDistance = Math.sqrt(rotatedX * rotatedX + rotatedZ * rotatedZ);

            // 应用俯仰角度 - 保持水平距离不变，只调整高度
            const newY = Math.sin(controls.cameraPitch) * horizontalDistance;
            const newHorizontalDistance = Math.cos(controls.cameraPitch);
            
            // 重新计算相机位置，保持水平方向不变
            this.camera.position.x = cameraTarget.x + rotatedX * newHorizontalDistance;
            this.camera.position.z = cameraTarget.z + rotatedZ * newHorizontalDistance;
            this.camera.position.y = cameraTarget.y + newY;
        } else {
            // 没有俯仰角度时，使用基础位置
            this.camera.position.x = baseCameraX;
            this.camera.position.z = baseCameraZ;
            this.camera.position.y = baseCameraY;
        }
        
        // 相机看向目标点
        this.camera.lookAt(this.cameraTarget);
    }

    /**
     * 鼠标按下事件
     */
    onMouseDown(event) {
        this.isDragging = true;
        this.lastMousePosition.set(event.clientX, event.clientY);
        event.preventDefault();
    }

    /**
     * 鼠标移动事件
     */
    onMouseMove(event) {
        if (!this.isDragging) return;
        const { controls, cameraOffset } = this.controlsPanel;
        
        const currentMousePosition = new THREE.Vector2(event.clientX, event.clientY);
        const delta = currentMousePosition.clone().sub(this.lastMousePosition);
        
        // 计算移动距离 - 根据鼠标移动距离调整相机移动速度
        const moveSpeed = 1.5;
        const moveX = -delta.x * moveSpeed;
        const moveZ = -delta.y * moveSpeed;
        
        // 根据水平移动调整相机旋转角度
        controls.cameraRotation += delta.x * 0.01; // 水平拖拽时相机会转向
        
        // 计算相机的新位置 - 考虑旋转角度
        const baseDistance = Math.sqrt(cameraOffset.x * cameraOffset.x + cameraOffset.z * cameraOffset.z);
        const rotatedX = Math.sin(controls.cameraRotation) * baseDistance;
        const rotatedZ = Math.cos(controls.cameraRotation) * baseDistance;
        
        // 关键修复：根据相机的当前朝向计算移动方向
        // 当相机朝向某个方向时，向下拖拽（delta.y > 0）应该让相机沿着该方向前进
        // 当相机朝向相反方向时，向下拖拽应该让相机沿着相反方向前进
        
        // 计算相机的前进方向向量
        const forwardX = -Math.sin(controls.cameraRotation); // 相机的前进方向X分量
        const forwardZ = -Math.cos(controls.cameraRotation); // 相机的前进方向Z分量
        
        // 计算相机的右方向向量（垂直于前进方向）
        const rightX = Math.cos(controls.cameraRotation);  // 相机的右方向X分量
        const rightZ = -Math.sin(controls.cameraRotation); // 相机的右方向Z分量
        
        // 将屏幕移动转换为相机朝向的移动
        // delta.y > 0 (向下拖拽) -> 沿着相机前进方向移动
        // delta.x > 0 (向右拖拽) -> 沿着相机右方向移动
        // 注意：需要反转moveZ的方向，让向下拖拽对应前进
        const worldMoveX = moveX * rightX - moveZ * forwardX;
        const worldMoveZ = moveX * rightZ - moveZ * forwardZ;
        
        // 更新相机目标位置
        this.cameraTarget.x += worldMoveX;
        this.cameraTarget.z += worldMoveZ;
        
        // 更新相机位置 - 考虑旋转和偏移
        this.camera.position.x = this.cameraTarget.x + rotatedX;
        this.camera.position.z = this.cameraTarget.z + rotatedZ;
        this.camera.position.y = this.cameraTarget.y + this.cameraOffset.y;
        
        // 应用垂直朝向（俯仰角度）
        this.updateCameraFromControls();
        
        // 更新粒子系统的相机位置 - 传递相机目标位置，用于粒子网格重新定位
        if (this.particleSystem) {
            this.particleSystem.updateCameraPosition(this.cameraTarget);
        }
        
        // 调试信息 - 显示相机朝向和移动方向
        if (Math.abs(delta.x) > 5 || Math.abs(delta.y) > 5) { // 只在明显移动时显示
            console.log(`相机控制: 旋转角度=${(controls.cameraRotation * 180 / Math.PI).toFixed(1)}°, 前进方向=(${forwardX.toFixed(2)}, ${forwardZ.toFixed(2)}), 屏幕移动=(${delta.x.toFixed(1)}, ${delta.y.toFixed(1)}), 世界移动=(${worldMoveX.toFixed(1)}, ${worldMoveZ.toFixed(1)})`);
        }
        
        this.lastMousePosition.copy(currentMousePosition);
        event.preventDefault();
    }

    /**
     * 鼠标释放事件
     */
    onMouseUp(event) {
        this.isDragging = false;
        event.preventDefault();
    }

    /**
     * 鼠标滚轮事件 - 缩放
     */
    onWheel(event) {
        const { cameraOffset } = this.controlsPanel;
        const zoomSpeed = 0.1;
        const zoom = event.deltaY > 0 ? 1 + zoomSpeed : 1 - zoomSpeed;
        
        // 调整相机高度和距离，保持平行视角
        cameraOffset.y *= zoom;
        cameraOffset.z *= zoom;
        cameraOffset.y = Math.max(100, Math.min(400, cameraOffset.y)); // 调整高度范围，从50-300改为100-400
        cameraOffset.z = Math.max(150, Math.min(500, cameraOffset.z)); // 调整距离范围，从100-400改为150-500
        
        // 更新相机位置
        this.camera.position.x = this.cameraTarget.x + cameraOffset.x;
        this.camera.position.y = this.cameraTarget.y + cameraOffset.y;
        this.camera.position.z = this.cameraTarget.z + cameraOffset.z;
        
        // 应用垂直朝向（俯仰角度）
        this.updateCameraFromControls();
        
        event.preventDefault();
    }

    /**
     * 触摸开始事件
     */
    onTouchStart(event) {
        if (event.touches.length === 1) {
            this.isDragging = true;
            this.lastMousePosition.set(event.touches[0].clientX, event.touches[0].clientY);
        }
        event.preventDefault();
    }

    /**
     * 触摸移动事件
     */
    onTouchMove(event) {
        if (!this.isDragging || event.touches.length !== 1) return;
        const { controls, cameraOffset } = this.controlsPanel;
        
        const currentMousePosition = new THREE.Vector2(event.touches[0].clientX, event.touches[0].clientY);
        const delta = currentMousePosition.clone().sub(this.lastMousePosition);
        
        // 计算移动距离
        const moveSpeed = 2.0;
        const moveX = -delta.x * moveSpeed;
        const moveZ = -delta.y * moveSpeed;
        
        // 根据水平移动调整相机旋转角度
        controls.cameraRotation += delta.x * 0.01; // 水平拖拽时相机会转向
        
        // 计算相机的新位置 - 考虑旋转角度
        const baseDistance = Math.sqrt(cameraOffset.x * cameraOffset.x + cameraOffset.z * cameraOffset.z);
        const rotatedX = Math.sin(controls.cameraRotation) * baseDistance;
        const rotatedZ = Math.cos(controls.cameraRotation) * baseDistance;
        
        // 关键修复：根据相机的当前朝向计算移动方向
        // 当相机朝向某个方向时，向下拖拽（delta.y > 0）应该让相机沿着该方向前进
        // 当相机朝向相反方向时，向下拖拽应该让相机沿着相反方向前进
        
        // 计算相机的前进方向向量
        const forwardX = -Math.sin(controls.cameraRotation); // 相机的前进方向X分量
        const forwardZ = -Math.cos(controls.cameraRotation); // 相机的前进方向Z分量
        
        // 计算相机的右方向向量（垂直于前进方向）
        const rightX = Math.cos(controls.cameraRotation);  // 相机的右方向X分量
        const rightZ = -Math.sin(controls.cameraRotation); // 相机的右方向Z分量
        
        // 将屏幕移动转换为相机朝向的移动
        // delta.y > 0 (向下拖拽) -> 沿着相机前进方向移动
        // delta.x > 0 (向右拖拽) -> 沿着相机右方向移动
        // 注意：需要反转moveZ的方向，让向下拖拽对应前进
        const worldMoveX = moveX * rightX - moveZ * forwardX;
        const worldMoveZ = moveX * rightZ - moveZ * forwardZ;
        
        // 更新相机目标位置
        this.cameraTarget.x += worldMoveX;
        this.cameraTarget.z += worldMoveZ;
        
        // 更新相机位置 - 考虑旋转和偏移
        this.camera.position.x = this.cameraTarget.x + rotatedX;
        this.camera.position.z = this.cameraTarget.z + rotatedZ;
        this.camera.position.y = this.cameraTarget.y + this.cameraOffset.y;
        
        // 应用垂直朝向（俯仰角度）
        this.updateCameraFromControls();
        
        // 更新粒子系统的相机位置 - 传递相机目标位置，用于粒子网格重新定位
        if (this.particleSystem) {
            this.particleSystem.updateCameraPosition(this.cameraTarget);
        }
        
        // 调试信息 - 显示相机朝向和移动方向
        if (Math.abs(delta.x) > 5 || Math.abs(delta.y) > 5) { // 只在明显移动时显示
            console.log(`触摸控制: 旋转角度=${(controls.cameraRotation * 180 / Math.PI).toFixed(1)}°, 前进方向=(${forwardX.toFixed(2)}, ${forwardZ.toFixed(2)}), 屏幕移动=(${delta.x.toFixed(1)}, ${delta.y.toFixed(1)}), 世界移动=(${worldMoveX.toFixed(1)}, ${worldMoveZ.toFixed(1)})`);
        }
        
        this.lastMousePosition.copy(currentMousePosition);
        event.preventDefault();
    }

    /**
     * 触摸结束事件
     */
    onTouchEnd(event) {
        this.isDragging = false;
        event.preventDefault();
    }

    /**
     * 动画循环
     */
    animate() {
        this.animationId = requestAnimationFrame(() => this.animate());

        const deltaTime = this.clock.getDelta();
        const elapsedTime = this.clock.getElapsedTime();

        // 更新粒子系统
        if (this.particleSystem) {
            this.particleSystem.update(elapsedTime, deltaTime);
        }

        // 渲染场景
        this.renderer.render(this.scene, this.camera);
    }

    /**
     * 销毁应用
     */
    destroy() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }
        
        if (this.particleSystem) {
            this.particleSystem.dispose();
        }
        
        if (this.renderer) {
            this.renderer.dispose();
        }
    }
}

// 启动应用
const app = new App();

// 导出应用实例（用于调试）
window.app = app;
