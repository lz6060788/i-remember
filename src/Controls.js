import * as THREE from 'three';
import GUI from 'lil-gui';

/**
 * 控制面板类
 * 使用lil-gui库提供实时调整粒子系统参数的UI界面
 */
export class Controls {
    constructor(particleSystem, camera, cameraTarget) {
        this.particleSystem = particleSystem;
        this.camera = camera;
        this.cameraTarget = cameraTarget;
        this.gui = null;
        this.controls = {};
        this.onCameraUpdate = null; // 相机更新回调
        this.bloomPass = null; // 辉光效果通道

        // 相机偏移量 - 直接引用到main.js中的相机控制变量
        this.cameraOffset = {
            x: 50,
            y: 100,
            z: 500
        };

        this.init();
    }

    /**
     * 初始化控制面板
     */
    init() {
        // 创建GUI实例
        this.gui = new GUI();
        this.gui.title('控制面板');

        // 设置GUI位置和样式
        this.gui.domElement.style.position = 'fixed';
        this.gui.domElement.style.top = '20px';
        this.gui.domElement.style.right = '20px';
        this.gui.domElement.style.zIndex = '1000';

        this.setupCameraControls();
        this.setupParticleSystemControls();
        this.setupChunkControls();
        this.setupVisualEffectsControls();
        this.setupBloomControls();
        this.setupStatsDisplay();

        // 启动统计信息更新
        this.startStatsUpdate();
    }

    /**
     * 设置相机控制
     */
    setupCameraControls() {
        const cameraFolder = this.gui.addFolder('相机控制');
        
        // 相机水平朝向控制（水平旋转角度）
        this.controls.cameraRotation = 0;
        cameraFolder.add(this.controls, 'cameraRotation', -Math.PI, Math.PI, 0.01)
            .name('水平朝向')
            .onChange((value) => {
                this.updateCameraRotation(value);
            });
        
        // 相机垂直朝向控制（俯仰角度）
        this.controls.cameraPitch = 0;
        cameraFolder.add(this.controls, 'cameraPitch', -Math.PI/3, Math.PI/3, 0.01)
            .name('垂直朝向')
            .onChange((value) => {
                this.updateCameraPitch(value);
            });
        
        // 相机Y轴位置控制
        this.controls.cameraY = this.cameraOffset.y;
        cameraFolder.add(this.controls, 'cameraY', 100, 500, 10)
            .name('相机高度')
            .onChange((value) => {
                this.updateCameraY(value);
            });
        
        // 相机距离控制
        this.controls.cameraDistance = 1;
        cameraFolder.add(this.controls, 'cameraDistance', 0, 1, 0.01)
            .name('相机距离')
            .onChange((value) => {
                this.updateCameraDistance(value);
            });
        
        
        cameraFolder.open();
    }

    /**
     * 设置粒子系统控制
     */
    setupParticleSystemControls() {
        const particleFolder = this.gui.addFolder('粒子系统');
        
        // 粒子数量控制
        this.controls.particleCount = this.particleSystem.params.particleCount;
        particleFolder.add(this.controls, 'particleCount', 1000, 5000, 100)
            .name('粒子数量')
            .onChange((value) => {
                this.particleSystem.updateParams({ particleCount: value });
            });
        
        // 波浪强度控制
        this.controls.waveStrength = this.particleSystem.params.waveStrength;
        particleFolder.add(this.controls, 'waveStrength', 0.1, 3.0, 0.1)
            .name('波浪强度')
            .onChange((value) => {
                this.particleSystem.updateParams({ waveStrength: value });
            });
        
        // 地形缩放控制
        this.controls.terrainScale = this.particleSystem.params.terrainScale;
        particleFolder.add(this.controls, 'terrainScale', 0.004, 0.008, 0.001)
            .name('地形缩放')
            .onChange((value) => {
                this.particleSystem.updateParams({ terrainScale: value });
            });
        
        // 地形振幅控制
        this.controls.terrainAmplitude = this.particleSystem.params.terrainAmplitude;
        particleFolder.add(this.controls, 'terrainAmplitude', 80, 300, 10)
            .name('地形振幅')
            .onChange((value) => {
                this.particleSystem.updateParams({ terrainAmplitude: value });
            });
        
        // 地形八度控制
        this.controls.terrainOctaves = this.particleSystem.params.terrainOctaves;
        particleFolder.add(this.controls, 'terrainOctaves', 1, 6, 1)
            .name('地形八度')
            .onChange((value) => {
                this.particleSystem.updateParams({ terrainOctaves: value });
            });
        
        particleFolder.open();
    }

    /**
     * 设置区块控制
     */
    setupChunkControls() {
        const chunkFolder = this.gui.addFolder('区块系统');
        
        // 区块大小控制
        this.controls.chunkSize = this.particleSystem.chunkSize;
        chunkFolder.add(this.controls, 'chunkSize', 100, 300, 10)
            .name('区块大小')
            .onChange((value) => {
                this.updateChunkSize(value);
            });
        
        // 每个区块的粒子数量
        this.controls.particlesPerChunk = this.particleSystem.particlesPerChunk;
        chunkFolder.add(this.controls, 'particlesPerChunk', 1000, 3000, 100)
            .name('区块粒子数')
            .onChange((value) => {
                this.updateParticlesPerChunk(value);
            });
        
        // 加载距离控制
        this.controls.loadDistance = this.particleSystem.loadDistance;
        chunkFolder.add(this.controls, 'loadDistance', 200, 800, 50)
            .name('加载距离')
            .onChange((value) => {
                this.updateLoadDistance(value);
            });
        
        // 卸载距离控制
        this.controls.unloadDistance = this.particleSystem.unloadDistance;
        chunkFolder.add(this.controls, 'unloadDistance', 400, 1000, 50)
            .name('卸载距离')
            .onChange((value) => {
                this.updateUnloadDistance(value);
            });
        
        chunkFolder.open();
    }

    /**
     * 设置视觉效果控制
     */
    setupVisualEffectsControls() {
        const visualFolder = this.gui.addFolder('视觉效果');
        
        // 颜色混合控制
        this.controls.colorBlend = 0.5;
        visualFolder.add(this.controls, 'colorBlend', 0.0, 1.0, 0.1)
            .name('颜色混合')
            .onChange((value) => {
                this.particleSystem.updateParams({ colorBlend: value });
            });
        
        // 粒子大小控制
        this.controls.particleSize = 1.0;
        visualFolder.add(this.controls, 'particleSize', 0.5, 3.0, 0.1)
            .name('粒子大小')
            .onChange((value) => {
                this.particleSystem.updateParams({ particleSize: value });
            });
        
        // 集聚效应控制
        this.controls.clusterIntensity = this.particleSystem.params.clusterIntensity;
        visualFolder.add(this.controls, 'clusterIntensity', 0.0, 1.0, 0.05)
            .name('集聚强度')
            .onChange((value) => {
                this.particleSystem.updateParams({ clusterIntensity: value });
            });
        
        this.controls.clusterRadius = this.particleSystem.params.clusterRadius;
        visualFolder.add(this.controls, 'clusterRadius', 10.0, 200.0, 5.0)
            .name('集聚半径')
            .onChange((value) => {
                this.particleSystem.updateParams({ clusterRadius: value });
            });
        
        this.controls.clusterRandomness = this.particleSystem.params.clusterRandomness;
        visualFolder.add(this.controls, 'clusterRandomness', 0.0, 1.0, 0.05)
            .name('随机概率')
            .onChange((value) => {
                this.particleSystem.updateParams({ clusterRandomness: value });
            });
        
        // 雾效距离控制
        this.controls.fogNear = 1000;
        this.controls.fogFar = 3000;
        visualFolder.add(this.controls, 'fogNear', 500, 2000, 100)
            .name('雾效近距')
            .onChange((value) => {
                this.updateFog(value, this.controls.fogFar);
            });
        visualFolder.add(this.controls, 'fogFar', 2000, 5000, 100)
            .name('雾效远距')
            .onChange((value) => {
                this.updateFog(this.controls.fogNear, value);
            });
        
        visualFolder.open();
    }

    /**
     * 设置辉光效果控制
     */
    setupBloomControls() {
        const bloomFolder = this.gui.addFolder('辉光效果');

        // 辉光强度控制
        this.controls.bloomStrength = 1.5;
        bloomFolder.add(this.controls, 'bloomStrength', 0.0, 3.0, 0.1)
            .name('辉光强度')
            .onChange((value) => {
                this.updateBloomStrength(value);
            });

        // 辉光半径控制
        this.controls.bloomRadius = 0.4;
        bloomFolder.add(this.controls, 'bloomRadius', 0.0, 2.0, 0.1)
            .name('辉光半径')
            .onChange((value) => {
                this.updateBloomRadius(value);
            });

        // 辉光阈值控制
        this.controls.bloomThreshold = 0.85;
        bloomFolder.add(this.controls, 'bloomThreshold', 0.0, 1.0, 0.01)
            .name('辉光阈值')
            .onChange((value) => {
                this.updateBloomThreshold(value);
            });

        bloomFolder.open();
    }

    /**
     * 设置辉光效果通道
     */
    setBloomPass(bloomPass) {
        this.bloomPass = bloomPass;
    }

    /**
     * 更新辉光强度
     */
    updateBloomStrength(strength) {
        if (this.bloomPass) {
            this.bloomPass.strength = strength;
        }
    }

    /**
     * 更新辉光半径
     */
    updateBloomRadius(radius) {
        if (this.bloomPass) {
            this.bloomPass.radius = radius;
        }
    }

    /**
     * 更新辉光阈值
     */
    updateBloomThreshold(threshold) {
        if (this.bloomPass) {
            this.bloomPass.threshold = threshold;
        }
    }

    /**
     * 设置统计信息显示
     */
    setupStatsDisplay() {
        const statsFolder = this.gui.addFolder('统计信息');
        
        // 实时统计信息
        this.controls.stats = {
            loadedChunks: 0,
            totalParticles: 0,
            currentCenter: '0, 0',
            fps: 0
        };
        
        // 只读显示，不提供编辑功能
        statsFolder.add(this.controls.stats, 'loadedChunks')
            .name('已加载区块')
            .listen();
        statsFolder.add(this.controls.stats, 'totalParticles')
            .name('总粒子数')
            .listen();
        statsFolder.add(this.controls.stats, 'currentCenter')
            .name('当前中心')
            .listen();
        statsFolder.add(this.controls.stats, 'fps')
            .name('FPS')
            .listen();
        
        statsFolder.open();
    }

    /**
     * 设置相机更新回调
     */
    setCameraUpdateCallback(callback) {
        this.onCameraUpdate = callback;
    }

    /**
     * 更新相机旋转
     */
    updateCameraRotation(rotation) {
        // 更新内部值
        this.controls.cameraRotation = rotation;
        // 触发相机更新回调
        if (this.onCameraUpdate) {
            this.onCameraUpdate();
        }
    }

    /**
     * 更新相机俯仰角度
     */
    updateCameraPitch(pitch) {
        // 更新内部值
        this.controls.cameraPitch = pitch;
        // 触发相机更新回调
        if (this.onCameraUpdate) {
            this.onCameraUpdate();
        }
    }

    /**
     * 更新相机Y轴位置
     */
    updateCameraY(y) {
        // 更新内部值
        this.controls.cameraY = y;
        this.cameraOffset.y = y;
        // 触发相机更新回调
        if (this.onCameraUpdate) {
            this.onCameraUpdate();
        }
    }

    /**
     * 更新相机距离
     */
    updateCameraDistance(distance) {
        // 更新内部值
        this.controls.cameraDistance = distance;
        // this.cameraOffset.z = distance;
        // this.cameraOffset.x = distance;
        // 触发相机更新回调
        if (this.onCameraUpdate) {
            this.onCameraUpdate();
        }
    }

    /**
     * 更新相机FOV - 改为抛物线移动效果
     */
    updateCameraFOV(fov) {
        console.log('更新相机FOV', fov, this.camera, this.cameraTarget);
        // 取消直接修改FOV，改为抛物线相机移动
        if (this.camera && this.cameraTarget) {
            console.log(this.camera.position)
            // 计算当前相机到目标的水平距离
            const dx = this.camera.position.x - this.cameraTarget.x;
            const dz = this.camera.position.z - this.cameraTarget.z;
            const currentHorizontalDistance = Math.sqrt(dx * dx + dz * dz);
            
            // 计算当前相机的高度
            const currentHeight = this.camera.position.y - this.cameraTarget.y;
            
            // 计算目标水平距离（基于FOV变化）
            // 当FOV减小时，水平距离应该减小（视野拉近）
            const fovFactor = fov / this.controls.cameraFOV;
            const targetHorizontalDistance = currentHorizontalDistance * fovFactor;
            
            // 计算目标高度（略微缩小）
            // 使用抛物线函数，当距离减小时，高度也略微减小
            const targetHeight = currentHeight * (0.9 + fovFactor * 0.1);
            
            // 计算相机移动方向（保持水平方向）
            const normalizedX = dx / currentHorizontalDistance;
            const normalizedZ = dz / currentHorizontalDistance;
            
            // 计算新的相机位置 - 抛物线移动
            this.camera.position.x = this.cameraTarget.x + normalizedX * targetHorizontalDistance;
            this.camera.position.z = this.cameraTarget.z + normalizedZ * targetHorizontalDistance;
            this.camera.position.y = this.cameraTarget.y + targetHeight;
            
            // 计算新的俯仰角度，使朝向逐渐与xz平面平行
            // 当距离减小时，俯仰角度应该减小
            const newPitch = Math.atan2(targetHeight, targetHorizontalDistance);
            
            // 更新相机俯仰角度
            this.controls.cameraPitch = newPitch;
            
            // 相机朝向目标点，保持屏幕与抛物线垂直
            this.camera.lookAt(this.cameraTarget);
            
            // 更新相机偏移量
            this.cameraOffset.y = targetHeight;
            
            // 触发相机更新回调
            if (this.onCameraUpdate) {
                this.onCameraUpdate();
            }
        }
    }

    /**
     * 更新区块大小
     */
    updateChunkSize(size) {
        if (this.particleSystem) {
            this.particleSystem.chunkSize = size;
            // 需要重新创建区块
            this.particleSystem.recreateChunks();
        }
    }

    /**
     * 更新每个区块的粒子数量
     */
    updateParticlesPerChunk(count) {
        if (this.particleSystem) {
            this.particleSystem.particlesPerChunk = count;
            // 需要重新创建区块
            this.particleSystem.recreateChunks();
        }
    }

    /**
     * 更新加载距离
     */
    updateLoadDistance(distance) {
        if (this.particleSystem) {
            this.particleSystem.loadDistance = distance;
        }
    }

    /**
     * 更新卸载距离
     */
    updateUnloadDistance(distance) {
        if (this.particleSystem) {
            this.particleSystem.unloadDistance = distance;
        }
    }

    /**
     * 更新雾效
     */
    updateFog(near, far) {
        if (this.particleSystem && this.particleSystem.scene) {
            this.particleSystem.scene.fog.near = near;
            this.particleSystem.scene.fog.far = far;
        }
    }

    /**
     * 启动统计信息更新
     */
    startStatsUpdate() {
        // 每秒更新一次统计信息
        setInterval(() => {
            this.updateStats();
        }, 1000);
    }

    /**
     * 更新统计信息显示
     */
    updateStats() {
        if (!this.particleSystem) return;
        
        try {
            const stats = this.particleSystem.getChunkStats();
            
            this.controls.stats.loadedChunks = stats.loadedChunks;
            this.controls.stats.totalParticles = stats.totalParticles;
            this.controls.stats.currentCenter = `${stats.currentCenter.x.toFixed(0)}, ${stats.currentCenter.y.toFixed(0)}`;
            
            // 计算FPS（简化版本）
            if (this.lastTime) {
                const deltaTime = performance.now() - this.lastTime;
                this.controls.stats.fps = Math.round(1000 / deltaTime);
            }
            this.lastTime = performance.now();
            
        } catch (error) {
            console.warn('无法获取区块统计信息:', error);
        }
    }

    /**
     * 获取当前控制值
     */
    getCurrentValues() {
        return {
            cameraRotation: this.controls.cameraRotation,
            cameraPitch: this.controls.cameraPitch,
            cameraY: this.controls.cameraY,
            cameraDistance: this.controls.cameraDistance,
            cameraFOV: this.controls.cameraFOV,
            particleCount: this.controls.particleCount,
            waveStrength: this.controls.waveStrength,
            terrainScale: this.controls.terrainScale,
            terrainAmplitude: this.controls.terrainAmplitude,
            terrainOctaves: this.controls.terrainOctaves,
            chunkSize: this.controls.chunkSize,
            particlesPerChunk: this.controls.particlesPerChunk,
            loadDistance: this.controls.loadDistance,
            unloadDistance: this.controls.unloadDistance,
            colorBlend: this.controls.colorBlend,
            particleSize: this.controls.particleSize,
            clusterIntensity: this.controls.clusterIntensity,
            clusterRadius: this.controls.clusterRadius,
            clusterRandomness: this.controls.clusterRandomness
        };
    }

    /**
     * 重置所有控制到默认值
     */
    resetToDefaults() {
        const defaults = {
            cameraRotation: 0,
            cameraPitch: 0,
            cameraY: 200,
            cameraDistance: 270,
            cameraFOV: 60,
            particleCount: 2500,
            waveStrength: 1.0,
            terrainScale: 0.01,
            terrainAmplitude: 100.0,
            terrainOctaves: 1,
            chunkSize: 180,
            particlesPerChunk: 180,
            loadDistance: 450,
            unloadDistance: 600,
            colorBlend: 0.5,
            particleSize: 1.0,
            clusterIntensity: 0.8,
            clusterRadius: 50.0,
            clusterRandomness: 0.3
        };

        Object.entries(defaults).forEach(([key, value]) => {
            if (this.controls[key] !== undefined) {
                this.controls[key] = value;
            }
        });
        
        // 更新相机偏移量
        this.cameraOffset.y = defaults.cameraY;
        this.cameraOffset.z = defaults.cameraDistance;
        
        // 触发所有onChange事件
        this.gui.controllers.forEach(controller => {
            if (controller._onChange) {
                controller._onChange(controller.getValue());
            }
        });
    }

    /**
     * 销毁控制面板
     */
    dispose() {
        if (this.gui) {
            this.gui.destroy();
            this.gui = null;
        }
        
        // 清理统计信息更新定时器
        if (this.statsUpdateInterval) {
            clearInterval(this.statsUpdateInterval);
        }
    }
}
