import * as THREE from 'three';

/**
 * 粒子系统类
 * 负责创建和管理粒子效果，包括波浪状的山丘地形粒子分布
 * 实现真正的无限粒子效果，使用区块计算加载与卸载
 */
export class ParticleSystem {
    constructor(scene) {
        this.scene = scene;
        this.particles = null;
        this.material = null;
        this.geometry = null;
        
        // 粒子系统参数
        this.params = {
            particleCount: 2500,        // 单次渲染的粒子数量
            waveStrength: 1.0,
            terrainScale: 0.01,        // 地形缩放
            terrainAmplitude: 100.0,    // 地形振幅
            terrainOctaves: 3,          // 噪声八度
            fade: 1.0,
            fov: 60,
            d: 0.5
        };
        
        // 区块系统参数
        this.chunkSize = 120;           // 增加区块大小，从100增加到120
        this.chunkGridSize = 7;         // 区块网格大小（7x7=49个区块）
        this.particlesPerChunk = 120;   // 增加每个区块的粒子数量，从100增加到120
        this.loadDistance = 250;        // 增加加载距离，从200增加到250
        this.unloadDistance = 400;      // 增加卸载距离，从300增加到400
        
        // 区块管理
        this.chunks = new Map();        // 已加载的区块
        this.chunkKeys = [];            // 区块键名数组，用于快速查找
        this.currentChunkCenter = new THREE.Vector2(0, 0);
        
        // 粒子几何体管理
        this.particleGeometries = new Map(); // 每个区块对应一个几何体
        this.particleGroups = new Map();      // 每个区块对应一个粒子组
        
        this.init();
    }

    /**
     * 初始化粒子系统
     */
    init() {
        this.createMaterial();
        this.createInitialChunks();
    }

    /**
     * 创建初始区块
     */
    createInitialChunks() {
        // 创建以原点为中心的初始区块网格
        const halfGrid = Math.floor(this.chunkGridSize / 2);
        
        for (let x = -halfGrid; x <= halfGrid; x++) {
            for (let z = -halfGrid; z <= halfGrid; z++) {
                const chunkKey = `${x},${z}`;
                this.createChunk(x, z);
            }
        }
    }

    /**
     * 创建区块
     */
    createChunk(chunkX, chunkZ) {
        const chunkKey = `${chunkX},${chunkZ}`;
        
        if (this.chunks.has(chunkKey)) {
            return; // 区块已存在
        }
        
        // 计算区块的世界坐标
        const worldX = chunkX * this.chunkSize;
        const worldZ = chunkZ * this.chunkSize;
        
        // 创建区块几何体
        const geometry = this.createChunkGeometry(worldX, worldZ);
        const particleGroup = new THREE.Points(geometry, this.material);
        
        // 保存区块信息
        this.chunks.set(chunkKey, {
            x: chunkX,
            z: chunkZ,
            worldX: worldX,
            worldZ: worldZ,
            geometry: geometry,
            particleGroup: particleGroup,
            lastUsed: Date.now()
        });
        
        this.particleGeometries.set(chunkKey, geometry);
        this.particleGroups.set(chunkKey, particleGroup);
        
        // 添加到场景
        this.scene.add(particleGroup);
    }

    /**
     * 创建区块几何体
     */
    createChunkGeometry(worldX, worldZ) {
        const geometry = new THREE.BufferGeometry();
        
        // 为每个区块创建粒子
        const positions = new Float32Array(this.particlesPerChunk * 3);
        const indices = new Uint32Array(this.particlesPerChunk);
        
        for (let i = 0; i < this.particlesPerChunk; i++) {
            // 在区块内随机分布粒子
            const x = worldX + (Math.random() - 0.5) * this.chunkSize;
            const z = worldZ + (Math.random() - 0.5) * this.chunkSize;
            const y = 0; // 高度将在着色器中计算
            
            positions[i * 3] = x;
            positions[i * 3 + 1] = y;
            positions[i * 3 + 2] = z;
            indices[i] = i;
        }
        
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setIndex(new THREE.BufferAttribute(indices, 1));
        
        return geometry;
    }

    /**
     * 卸载区块
     */
    unloadChunk(chunkKey) {
        const chunk = this.chunks.get(chunkKey);
        if (!chunk) return;
        
        // 从场景中移除
        this.scene.remove(chunk.particleGroup);
        
        // 释放资源
        chunk.geometry.dispose();
        
        // 从映射中移除
        this.chunks.delete(chunkKey);
        this.particleGeometries.delete(chunkKey);
        this.particleGroups.delete(chunkKey);
    }

    /**
     * 创建着色器材质
     */
    createMaterial() {
        // 顶点着色器 - 基于世界坐标的地形生成
        const vertexShader = `
            varying float pAlpha;
            varying float alphaIntensity;
            varying float distanceToCamera;
            
            uniform float time;
            uniform float terrainScale;
            uniform float terrainAmplitude;
            uniform float waveStrength;
            uniform float fade;
            
            const float PI = 3.14159265358979323846264;
            
            // 改进的噪声函数 - 多层噪声
            float hash(vec2 p) {
                return fract(sin(dot(p, vec2(127.1, 78.233))) * 43758.5453);
            }
            
            float noise(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                vec2 u = f * f * (3.0 - 2.0 * f);
                
                float a = hash(i);
                float b = hash(i + vec2(1.0, 0.0));
                float c = hash(i + vec2(0.0, 1.0));
                float d = hash(i + vec2(1.0, 1.0));
                
                return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
            }
            
            // 分形噪声 - 多层噪声叠加，增加随机性
            float fbm(vec2 p) {
                float value = 0.0;
                float amplitude = 0.5;
                float frequency = 1.0;
                
                for (int i = 0; i < 5; i++) {
                    value += amplitude * noise(p * frequency);
                    amplitude *= 0.5;
                    frequency *= 2.0;
                }
                
                return value;
            }
            
            // 额外的随机噪声层，增加不规则性
            float extraNoise(vec2 p) {
                float n1 = noise(p * 0.7 + vec2(12.3, 45.6));
                float n2 = noise(p * 1.3 + vec2(78.9, 23.4));
                float n3 = noise(p * 2.1 + vec2(34.5, 67.8));
                return (n1 + n2 + n3) / 3.0;
            }
            
            void main() {
                // 基础位置 - 使用世界坐标
                vec3 pos = position;
                
                // 计算地形高度 - 基于世界坐标
                vec2 worldPos = pos.xz;
                vec2 terrainPos = worldPos * terrainScale;
                
                // 基础地形高度
                float height = fbm(terrainPos) * terrainAmplitude;
                
                // 添加额外的随机噪声层，增加不规则性
                float extraHeight = extraNoise(terrainPos * 0.5) * terrainAmplitude * 0.3;
                height += extraHeight;
                
                // 添加波浪效果 - 静态波浪，但增加随机性
                float wave1 = sin(pos.x * 0.02 + 12.3) * 20.0;
                float wave2 = sin(pos.z * 0.03 + 45.6) * 15.0;
                float wave3 = sin((pos.x + pos.z) * 0.01 + 78.9) * 10.0;
                
                // 添加更多随机波浪
                float wave4 = sin(pos.x * 0.015 + 23.4) * 12.0;
                float wave5 = sin(pos.z * 0.025 + 67.8) * 8.0;
                
                // 组合高度 - 增加随机性
                height += (wave1 + wave2 + wave3 + wave4 + wave5) * waveStrength * 0.3;
                
                // 应用高度 - 位置固定，不进行动画
                pos.y = height;
                
                // 计算到相机的距离
                vec4 modelViewPos = modelViewMatrix * vec4(pos, 1.0);
                distanceToCamera = length(modelViewPos.xyz);
                
                // 计算透明度 - 基于距离和高度
                float centerRatio = 1.0 - abs(pos.x) / (1500.0 * 0.5); // 中心到边缘的渐变
                centerRatio = clamp(centerRatio, 0.0, 1.0);
                
                // 基于高度的透明度变化
                float heightAlpha = smoothstep(0.0, 100.0, height) * 0.5 + 0.5;
                
                // 距离衰减
                float distanceAlpha = smoothstep(0.0, 3000.0, distanceToCamera);
                
                pAlpha = centerRatio * heightAlpha * distanceAlpha * fade;
                
                // 设置最终位置
                gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                
                // 粒子大小 - 基于距离和高度，增强发光效果
                float baseSize = 10.0; // 增加基础大小
                float heightSize = smoothstep(0.0, 100.0, height) * 6.0; // 增加高度影响
                float distanceSize = 3000.0 / max(distanceToCamera, 1.0);
                
                gl_PointSize = (baseSize + heightSize) * distanceSize * 0.4; // 增加整体大小系数
                
                // 透明度强度 - 固定值，不随时间变化
                alphaIntensity = 1.0;
            }
        `;

        // 片段着色器
        const fragmentShader = `
            varying float pAlpha;
            varying float alphaIntensity;
            varying float distanceToCamera;
            
            uniform float colorBlend;
            
            void main() {
                // 计算到粒子中心的距离
                float distanceToCenter = length(gl_PointCoord.xy - 0.5) * 2.0;
                
                // 创建柔和的圆形粒子
                float alpha = smoothstep(1.0, 0.0, distanceToCenter);
                alpha = pow(alpha, 1.2); // 稍微锐化边缘，增强发光效果
                alpha *= pAlpha;
                
                // 颜色混合：白色到橙色的渐变
                vec3 color = mix(
                    vec3(1.0, 1.0, 1.0),      // 白色
                    vec3(1.0, 0.5, 0.1),      // 橙色
                    distanceToCenter * colorBlend
                );
                
                // 增强发光效果 - 多层发光
                float glow1 = smoothstep(1.0, 0.0, distanceToCenter);
                glow1 = pow(glow1, 1.5); // 内层发光
                
                float glow2 = smoothstep(1.0, 0.0, distanceToCenter);
                glow2 = pow(glow2, 3.0); // 外层发光，更柔和
                
                // 添加多层发光颜色
                color += glow1 * vec3(1.0, 0.8, 0.4) * 0.6; // 内层橙色发光
                color += glow2 * vec3(1.0, 0.9, 0.6) * 0.4; // 外层暖白色发光
                
                // 添加中心亮点
                float centerGlow = smoothstep(1.0, 0.0, distanceToCenter * 0.5);
                centerGlow = pow(centerGlow, 2.0);
                color += centerGlow * vec3(1.0, 1.0, 1.0) * 0.8; // 中心白色亮点
                
                // 增强整体亮度
                color = color * 1.3; // 整体亮度提升30%
                
                // 确保颜色值在合理范围内
                color = clamp(color, 0.0, 1.0);
                
                gl_FragColor = vec4(color, alpha);
            }
        `;

        // 创建着色器材质
        this.material = new THREE.ShaderMaterial({
            vertexShader,
            fragmentShader,
            uniforms: {
                time: { value: 0.0 },
                terrainScale: { value: this.params.terrainScale },
                terrainAmplitude: { value: this.params.terrainAmplitude },
                waveStrength: { value: this.params.waveStrength },
                fade: { value: this.params.fade },
                colorBlend: { value: 0.5 }
            },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            vertexColors: false
        });
    }

    /**
     * 更新粒子系统
     */
    update(time, deltaTime) {
        // 不再需要时间更新，粒子位置固定
    }

    /**
     * 更新相机位置 - 检查是否需要加载/卸载区块
     */
    updateCameraPosition(cameraPosition) {
        // 计算当前相机所在的区块
        const currentChunkX = Math.floor(cameraPosition.x / this.chunkSize);
        const currentChunkZ = Math.floor(cameraPosition.z / this.chunkSize);
        
        // 检查是否需要更新区块
        if (currentChunkX !== this.currentChunkCenter.x || currentChunkZ !== this.currentChunkCenter.y) {
            this.currentChunkCenter.set(currentChunkX, currentChunkZ);
            this.updateChunks(cameraPosition);
        }
    }

    /**
     * 更新区块 - 加载新区块，卸载旧区块
     */
    updateChunks(cameraPosition) {
        const currentChunkX = Math.floor(cameraPosition.x / this.chunkSize);
        const currentChunkZ = Math.floor(cameraPosition.z / this.chunkSize);
        
        // 计算需要加载的区块范围 - 使用更大的加载半径确保覆盖
        const loadRadius = Math.ceil(this.loadDistance / this.chunkSize);
        const unloadRadius = Math.ceil(this.unloadDistance / this.chunkSize);
        
        // 需要加载的区块 - 确保覆盖所有方向
        const chunksToLoad = [];
        for (let x = currentChunkX - loadRadius; x <= currentChunkX + loadRadius; x++) {
            for (let z = currentChunkZ - loadRadius; z <= currentChunkZ + loadRadius; z++) {
                chunksToLoad.push({ x, z });
            }
        }
        
        // 加载新区块
        chunksToLoad.forEach(({ x, z }) => {
            const chunkKey = `${x},${z}`;
            if (!this.chunks.has(chunkKey)) {
                this.createChunk(x, z);
            } else {
                // 更新最后使用时间
                this.chunks.get(chunkKey).lastUsed = Date.now();
            }
        });
        
        // 卸载超出范围的区块 - 使用更严格的卸载条件
        const chunksToUnload = [];
        this.chunks.forEach((chunk, key) => {
            const distanceX = Math.abs(chunk.x - currentChunkX);
            const distanceZ = Math.abs(chunk.z - currentChunkZ);
            
            // 只有当区块完全超出卸载范围时才卸载
            if (distanceX > unloadRadius || distanceZ > unloadRadius) {
                chunksToUnload.push(key);
            }
        });
        
        chunksToUnload.forEach(key => {
            this.unloadChunk(key);
        });
        
        // 调试信息
        if (this.chunks.size > 0) {
            console.log(`区块更新: 相机位置(${cameraPosition.x.toFixed(1)}, ${cameraPosition.z.toFixed(1)}), 当前区块(${currentChunkX}, ${currentChunkZ}), 已加载区块: ${this.chunks.size}`);
        }
    }

    /**
     * 更新参数
     */
    updateParams(newParams) {
        Object.assign(this.params, newParams);
        
        if (this.material && this.material.uniforms) {
            this.material.uniforms.terrainScale.value = this.params.terrainScale;
            this.material.uniforms.terrainAmplitude.value = this.params.terrainAmplitude;
            this.material.uniforms.waveStrength.value = this.params.waveStrength;
        }
    }

    /**
     * 获取当前参数
     */
    getParams() {
        return { ...this.params };
    }

    /**
     * 获取区块统计信息
     */
    getChunkStats() {
        return {
            loadedChunks: this.chunks.size,
            totalParticles: this.chunks.size * this.particlesPerChunk,
            currentCenter: { ...this.currentChunkCenter }
        };
    }

    /**
     * 销毁粒子系统
     */
    dispose() {
        // 清理所有区块
        this.chunks.forEach((chunk, key) => {
            this.unloadChunk(key);
        });
        
        if (this.material) {
            this.material.dispose();
        }
    }
}
