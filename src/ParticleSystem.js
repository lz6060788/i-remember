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
            particleCount: 4000,        // 单次渲染的粒子数量
            waveStrength: 1.5,
            terrainScale: 0.004,        // 地形缩放
            terrainAmplitude: 120,    // 地形振幅
            terrainOctaves: 4,          // 噪声八度
            fade: 1.0,
            fov: 120,
            d: 0.5,
            // 集聚效应参数
            clusterIntensity: 0.9,      // 集聚强度 (0-1)
            clusterRadius: 100.0,        // 集聚半径
            clusterRandomness: 0.1      // 随机概率 (0-1)，不受集聚约束的概率
        };
        
        // 区块系统参数
        this.chunkSize = 180;           // 进一步增加区块大小，从150增加到180，大幅减少边界感
        this.chunkGridSize = 11;        // 增加区块网格大小，从9x9增加到11x11=121个区块
        this.particlesPerChunk = 180;   // 增加每个区块的粒子数量，从150增加到180
        this.loadDistance = 450;        // 增加加载距离，从350增加到450，确保更远的预加载
        this.unloadDistance = 600;      // 增加卸载距离，从500增加到600，避免频繁加载/卸载
        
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
     * 优化：创建更大的初始覆盖范围，确保任何方向移动都有足够的区块
     */
    createInitialChunks() {
        // 创建以原点为中心的初始区块网格
        const halfGrid = Math.floor(this.chunkGridSize / 2);
        
        // 创建完整的网格覆盖
        for (let x = -halfGrid; x <= halfGrid; x++) {
            for (let z = -halfGrid; z <= halfGrid; z++) {
                const chunkKey = `${x},${z}`;
                this.createChunk(x, z);
            }
        }
        
        // 额外创建一些关键方向的区块，确保初始覆盖更全面
        const extraRadius = Math.ceil(this.loadDistance / this.chunkSize);
        for (let x = -extraRadius; x <= extraRadius; x++) {
            for (let z = -extraRadius; z <= extraRadius; z++) {
                const chunkKey = `${x},${z}`;
                if (!this.chunks.has(chunkKey)) {
                    this.createChunk(x, z);
                }
            }
        }
        
        console.log(`初始区块创建完成: 网格区块 ${this.chunkGridSize}x${this.chunkGridSize} = ${this.chunkGridSize * this.chunkGridSize} 个, 额外区块 ${(extraRadius * 2 + 1) * (extraRadius * 2 + 1)} 个, 总计: ${this.chunks.size} 个区块`);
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
        
        // 调试信息：确认区块被创建和添加
        console.log(`区块创建成功: (${chunkX}, ${chunkZ}), 世界坐标: (${worldX}, ${worldZ}), 粒子数量: ${this.particlesPerChunk}, 场景中的对象数量: ${this.scene.children.length}`);
        
        // 验证粒子组是否真的被添加到场景中
        const sceneChildren = Array.from(this.scene.children);
        const particleGroups = sceneChildren.filter(child => child instanceof THREE.Points);
        console.log(`场景中的粒子组数量: ${particleGroups.length}, 当前区块的粒子组:`, particleGroup);
        
        // 验证粒子位置范围
        const positions = geometry.attributes.position.array;
        const xPositions = [];
        const zPositions = [];
        for (let i = 0; i < positions.length; i += 3) {
            xPositions.push(positions[i]);
            zPositions.push(positions[i + 2]);
        }
        const xRange = [Math.min(...xPositions), Math.max(...xPositions)];
        const zRange = [Math.min(...zPositions), Math.max(...zPositions)];
        console.log(`区块粒子位置范围: X=[${xRange[0].toFixed(1)}, ${xRange[1].toFixed(1)}], Z=[${zRange[0].toFixed(1)}, ${zRange[1].toFixed(1)}]`);
    }

    /**
     * 创建区块几何体
     */
    createChunkGeometry(worldX, worldZ) {
        const geometry = new THREE.BufferGeometry();
        
        // 为每个区块创建粒子
        const positions = new Float32Array(this.particlesPerChunk * 3);
        
        for (let i = 0; i < this.particlesPerChunk; i++) {
            // 在区块内随机分布粒子
            const x = worldX + (Math.random() - 0.5) * this.chunkSize;
            const z = worldZ + (Math.random() - 0.5) * this.chunkSize;
            const y = 0; // 高度将在着色器中计算
            
            positions[i * 3] = x;
            positions[i * 3 + 1] = y;
            positions[i * 3 + 2] = z;
        }
        
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        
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
            varying float randomColor; // 添加随机颜色变化
            varying float clusterFactor; // 添加集聚因子
            
            uniform float time;
            uniform float terrainScale;
            uniform float terrainAmplitude;
            uniform float waveStrength;
            uniform float fade;
            uniform float clusterIntensity;
            uniform float clusterRadius;
            uniform float clusterRandomness;
            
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
                vec2 worldPos = vec2(pos.x, pos.z);
                vec2 terrainPos = worldPos * terrainScale;
                
                // 基础地形高度
                float height = fbm(terrainPos) * terrainAmplitude;
                
                // 添加额外的随机噪声层，增加不规则性
                float extraHeight = extraNoise(terrainPos * 0.5) * terrainAmplitude * 0.3;
                height += extraHeight;
                
                // 修改波浪效果 - 波长变长（减小频率系数）
                float wave1 = sin(pos.x * 0.005 + 12.3) * 20.0;  // 从0.02改为0.005，波长变长
                float wave2 = sin(pos.z * 0.008 + 45.6) * 15.0;  // 从0.03改为0.008，波长变长
                float wave3 = sin((pos.x + pos.z) * 0.003 + 78.9) * 10.0;  // 从0.01改为0.003，波长变长
                
                // 添加更多随机波浪，同样减小频率
                float wave4 = sin(pos.x * 0.004 + 23.4) * 12.0;  // 从0.015改为0.004
                float wave5 = sin(pos.z * 0.006 + 67.8) * 8.0;   // 从0.025改为0.006
                
                // 组合高度 - 增加随机性
                height += (wave1 + wave2 + wave3 + wave4 + wave5) * waveStrength * 0.3;
                
                // 应用高度 - 位置固定，不进行动画
                pos.y = height;
                
                // 计算到相机的距离
                vec4 modelViewPos = modelViewMatrix * vec4(pos, 1.0);
                distanceToCamera = length(modelViewPos.xyz);
                
                // 计算透明度 - 移除基于X轴位置的渐变，改为基于相机距离
                // 移除centerRatio，因为它会让远离原点的粒子不可见
                
                // 基于高度的透明度变化
                float heightAlpha = smoothstep(0.0, 100.0, height) * 0.5 + 0.5;
                
                // 距离衰减 - 基于到相机的距离，而不是到原点的距离
                float distanceAlpha = 1.0 - smoothstep(1000.0, 3000.0, distanceToCamera);
                
                pAlpha = heightAlpha * distanceAlpha * fade;
                
                // 设置最终位置
                gl_Position = projectionMatrix * modelViewMatrix * vec4(pos, 1.0);
                
                // 粒子大小 - 体积变小，增强锐利度
                float baseSize = 3.0; // 从10.0减小到3.0，体积变小
                float heightSize = smoothstep(0.0, 100.0, height) * 2.0; // 从6.0减小到2.0
                float distanceSize = 3000.0 / max(distanceToCamera, 1.0);
                
                gl_PointSize = (baseSize + heightSize) * distanceSize * 0.15; // 从0.4减小到0.15，进一步减小体积
                
                // 透明度强度 - 固定值，不随时间变化
                alphaIntensity = 1.0;
                
                // 生成随机颜色值 - 基于粒子位置生成稳定的随机值
                randomColor = hash(worldPos + vec2(123.4, 567.8));
                
                // 计算集聚因子 - 基于空间位置和噪声
                // 使用多层噪声创建集聚模式
                float clusterNoise1 = noise(worldPos * 0.01 + vec2(12.3, 45.6));
                float clusterNoise2 = noise(worldPos * 0.02 + vec2(78.9, 23.4));
                float clusterNoise3 = noise(worldPos * 0.04 + vec2(34.5, 67.8));
                
                // 组合多层噪声，创建复杂的集聚模式
                float baseCluster = (clusterNoise1 * 0.5 + clusterNoise2 * 0.3 + clusterNoise3 * 0.2);
                
                // 添加波浪状的集聚模式
                float waveCluster1 = sin(worldPos.x * 0.008 + 12.3) * 0.3;
                float waveCluster2 = sin(worldPos.y * 0.012 + 45.6) * 0.2;
                float waveCluster3 = sin((worldPos.x + worldPos.y) * 0.006 + 78.9) * 0.25;
                
                // 组合所有集聚因素
                float combinedCluster = baseCluster + waveCluster1 + waveCluster2 + waveCluster3;
                
                // 应用集聚强度和随机性
                float randomFactor = hash(worldPos + vec2(98.7, 65.4));
                float randomness = step(clusterRandomness, randomFactor); // 随机性控制
                
                // 最终集聚因子：结合噪声模式、波浪模式和随机性
                clusterFactor = randomness * combinedCluster * clusterIntensity + (1.0 - randomness) * 0.5;
                
                // 确保集聚因子在合理范围内
                clusterFactor = clamp(clusterFactor, 0.0, 1.0);
            }
        `;

        // 片段着色器
        const fragmentShader = `
            varying float pAlpha;
            varying float alphaIntensity;
            varying float distanceToCamera;
            varying float randomColor; // 接收随机颜色值
            varying float clusterFactor; // 接收集聚因子
            
            uniform float colorBlend;
            
            void main() {
                // 计算到粒子中心的距离
                float distanceToCenter = length(gl_PointCoord.xy - 0.5) * 2.0;
                
                // 创建锐利的圆形粒子 - 移除模糊效果
                float alpha = step(distanceToCenter, 1.0); // 使用step函数创建锐利边缘，替代smoothstep
                alpha *= pAlpha;
                
                // 颜色混合：橙黄色到白色之间的随机颜色
                vec3 orangeYellow = vec3(1.0, 0.7, 0.2);  // 橙黄色
                vec3 white = vec3(1.0, 1.0, 1.0);         // 白色
                
                // 使用随机值在橙黄色和白色之间插值
                vec3 color = mix(orangeYellow, white, randomColor);
                
                // 应用集聚效应到颜色亮度
                // 集聚因子影响颜色的明度和饱和度
                float brightness = mix(0.6, 1.2, clusterFactor); // 亮度变化范围
                float saturation = mix(0.8, 1.0, clusterFactor); // 饱和度变化范围
                
                // 调整颜色亮度和饱和度
                color *= brightness;
                
                // 简单的饱和度调整（保持色调不变）
                vec3 luminance = vec3(0.299, 0.587, 0.114);
                float gray = dot(color, luminance);
                color = mix(vec3(gray), color, saturation);
                
                // 添加集聚发光效果
                float glowIntensity = clusterFactor * 0.8; // 发光强度
                vec3 glowColor = vec3(1.0, 0.9, 0.6); // 暖色调发光
                color = mix(color, glowColor, glowIntensity * 0.3);
                
                // 确保颜色值在合理范围内
                color = clamp(color, 0.0, 1.5); // 允许稍微超过1.0以增强发光效果
                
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
                colorBlend: { value: 0.5 },
                clusterIntensity: { value: this.params.clusterIntensity },
                clusterRadius: { value: this.params.clusterRadius },
                clusterRandomness: { value: this.params.clusterRandomness }
            },
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            vertexColors: false,
            side: THREE.DoubleSide // 确保双面渲染
        });
        
        // 调试信息：确认材质创建成功
        console.log(`材质创建成功:`, this.material);
    }

    /**
     * 更新粒子系统
     */
    update(time, deltaTime) {
        // 不再需要时间更新，粒子位置固定
    }

    /**
     * 更新相机位置 - 检查是否需要加载/卸载区块
     * 优化：添加移动方向检测，智能预加载区块
     */
    updateCameraPosition(cameraPosition) {
        // 计算当前相机所在的区块
        const currentChunkX = Math.floor(cameraPosition.x / this.chunkSize);
        const currentChunkZ = Math.floor(cameraPosition.z / this.chunkSize);
        
        // 检查是否需要更新区块
        if (currentChunkX !== this.currentChunkCenter.x || currentChunkZ !== this.currentChunkCenter.y) {
            // 计算移动方向
            const moveDirection = {
                x: currentChunkX - this.currentChunkCenter.x,
                z: currentChunkZ - this.currentChunkCenter.y
            };
            
            this.currentChunkCenter.set(currentChunkX, currentChunkZ);
            this.updateChunks(cameraPosition, moveDirection);
        }
    }

    /**
     * 更新区块 - 加载新区块，卸载旧区块
     * 优化：根据相机朝向和移动方向智能加载区块，确保所有方向都有足够的覆盖
     */
    updateChunks(cameraPosition, moveDirection = { x: 0, z: 0 }) {
        const currentChunkX = Math.floor(cameraPosition.x / this.chunkSize);
        const currentChunkZ = Math.floor(cameraPosition.z / this.chunkSize);
        
        // 计算需要加载的区块范围 - 使用更大的加载半径确保覆盖
        const loadRadius = Math.ceil(this.loadDistance / this.chunkSize);
        const unloadRadius = Math.ceil(this.unloadDistance / this.chunkSize);
        
        // 需要加载的区块 - 确保覆盖所有方向，包括对角线方向
        const chunksToLoad = [];
        
        // 方法1：圆形加载模式 - 确保所有方向都有均匀覆盖
        for (let x = currentChunkX - loadRadius; x <= currentChunkX + loadRadius; x++) {
            for (let z = currentChunkZ - loadRadius; z <= currentChunkZ + loadRadius; z++) {
                // 计算到中心区块的距离
                const distance = Math.sqrt((x - currentChunkX) ** 2 + (z - currentChunkZ) ** 2);
                if (distance <= loadRadius) {
                    chunksToLoad.push({ x, z });
                }
            }
        }
        
        // 方法2：强制十字形覆盖 - 确保X轴和Z轴方向都有足够的区块
        const crossLoadRadius = Math.ceil(loadRadius * 2.5); // 十字形加载半径增加150%
        
        // 强制加载X轴方向（左右方向）的区块 - 创建一条完整的X轴线
        for (let x = currentChunkX - crossLoadRadius; x <= currentChunkX + crossLoadRadius; x++) {
            // 在X轴上的每个位置，都加载一定范围的Z轴区块
            const zRange = Math.ceil(loadRadius * 1.5); // Z轴范围为基础半径的150%
            for (let z = currentChunkZ - zRange; z <= currentChunkZ + zRange; z++) {
                const alreadyPlanned = chunksToLoad.some(chunk => chunk.x === x && chunk.z === z);
                if (!alreadyPlanned) {
                    chunksToLoad.push({ x, z });
                }
            }
        }
        
        // 强制加载Z轴方向（前后方向）的区块 - 创建一条完整的Z轴线
        for (let z = currentChunkZ - crossLoadRadius; z <= currentChunkZ + crossLoadRadius; z++) {
            // 在Z轴上的每个位置，都加载一定范围的X轴区块
            const xRange = Math.ceil(loadRadius * 1.5); // X轴范围为基础半径的150%
            for (let x = currentChunkX - xRange; x <= currentChunkX + xRange; x++) {
                const alreadyPlanned = chunksToLoad.some(chunk => chunk.x === x && chunk.z === z);
                if (!alreadyPlanned) {
                    chunksToLoad.push({ x, z });
                }
            }
        }
        
        // 方法3：基于移动方向的智能预加载
        if (moveDirection.x !== 0 || moveDirection.z !== 0) {
            const directionLoadRadius = Math.ceil(loadRadius * 1.8); // 移动方向上的加载半径增加80%
            
            // 计算移动方向上的预加载范围
            const moveX = moveDirection.x;
            const moveZ = moveDirection.z;
            const moveMagnitude = Math.sqrt(moveX * moveX + moveZ * moveZ);
            
            if (moveMagnitude > 0) {
                // 归一化移动方向
                const normalizedX = moveX / moveMagnitude;
                const normalizedZ = moveZ / moveMagnitude;
                
                // 在移动方向上预加载更多区块
                for (let i = 1; i <= directionLoadRadius; i++) {
                    const targetX = currentChunkX + Math.round(normalizedX * i);
                    const targetZ = currentChunkZ + Math.round(normalizedZ * i);
                    
                    // 检查是否已经计划加载
                    const alreadyPlanned = chunksToLoad.some(chunk => chunk.x === targetX && chunk.z === targetZ);
                    if (!alreadyPlanned) {
                        chunksToLoad.push({ x: targetX, z: targetZ });
                    }
                    
                    // 在移动方向两侧也预加载更多区块，确保覆盖
                    const perpendicularX = -normalizedZ;
                    const perpendicularZ = normalizedX;
                    
                    // 增加侧向预加载的范围
                    const sideLoadRadius = Math.ceil(loadRadius * 1.2); // 侧向加载半径增加20%
                    for (let j = 1; j <= sideLoadRadius; j++) {
                        const sideX1 = targetX + Math.round(perpendicularX * j);
                        const sideZ1 = targetZ + Math.round(perpendicularZ * j);
                        const sideX2 = targetX - Math.round(perpendicularX * j);
                        const sideZ2 = targetZ - Math.round(perpendicularZ * j);
                        
                        // 检查是否已经计划加载
                        if (!chunksToLoad.some(chunk => chunk.x === sideX1 && chunk.z === sideZ1)) {
                            chunksToLoad.push({ x: sideX1, z: sideZ1 });
                        }
                        if (!chunksToLoad.some(chunk => chunk.x === sideX2 && chunk.z === sideZ2)) {
                            chunksToLoad.push({ x: sideX2, z: sideZ2 });
                        }
                    }
                }
            }
        }
        
        // 方法4：额外X轴覆盖 - 专门确保X轴方向有充足的区块
        const extraXRadius = Math.ceil(loadRadius * 3.0); // X轴额外覆盖半径增加到300%
        
        // 在X轴方向上，创建更宽的覆盖带
        for (let x = currentChunkX - extraXRadius; x <= currentChunkX + extraXRadius; x++) {
            // 对于X轴上的每个位置，都加载更多的Z轴区块
            const zRange = Math.ceil(loadRadius * 2.0); // Z轴范围为基础半径的200%
            for (let z = currentChunkZ - zRange; z <= currentChunkZ + zRange; z++) {
                const alreadyPlanned = chunksToLoad.some(chunk => chunk.x === x && chunk.z === z);
                if (!alreadyPlanned) {
                    chunksToLoad.push({ x, z });
                }
            }
        }
        
        // 额外Z轴覆盖 - 确保Z轴方向也有充足的区块
        const extraZRadius = Math.ceil(loadRadius * 2.5); // Z轴额外覆盖半径增加到250%
        
        // 在Z轴方向上，创建更宽的覆盖带
        for (let z = currentChunkZ - extraZRadius; z <= currentChunkZ + extraZRadius; z++) {
            // 对于Z轴上的每个位置，都加载更多的X轴区块
            const xRange = Math.ceil(loadRadius * 1.8); // X轴范围为基础半径的180%
            for (let x = currentChunkX - xRange; x <= currentChunkX + xRange; x++) {
                const alreadyPlanned = chunksToLoad.some(chunk => chunk.x === x && chunk.z === z);
                if (!alreadyPlanned) {
                    chunksToLoad.push({ x, z });
                }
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
        
        // 卸载超出范围的区块 - 使用更宽松的卸载条件，避免频繁加载/卸载
        const chunksToUnload = [];
        this.chunks.forEach((chunk, key) => {
            const distanceX = Math.abs(chunk.x - currentChunkX);
            const distanceZ = Math.abs(chunk.z - currentChunkZ);
            const distance = Math.sqrt(distanceX ** 2 + distanceZ ** 2);
            
            // 只有当区块完全超出卸载范围时才卸载
            if (distance > unloadRadius) {
                chunksToUnload.push(key);
            }
        });
        
        chunksToUnload.forEach(key => {
            this.unloadChunk(key);
        });
        
        // 调试信息
        if (this.chunks.size > 0) {
            const moveInfo = moveDirection.x !== 0 || moveDirection.z !== 0 ? 
                `, 移动方向(${moveDirection.x}, ${moveDirection.z})` : '';
            console.log(`区块更新: 相机位置(${cameraPosition.x.toFixed(1)}, ${cameraPosition.z.toFixed(1)}), 当前区块(${currentChunkX}, ${currentChunkZ}), 已加载区块: ${this.chunks.size}, 基础半径: ${loadRadius}, 十字形半径: ${crossLoadRadius}, X轴额外半径: ${extraXRadius}${moveInfo}`);
            
            // 额外显示X轴方向的区块覆盖情况
            const xAxisChunks = Array.from(this.chunks.values()).filter(chunk => 
                chunk.z === currentChunkZ && Math.abs(chunk.x - currentChunkX) <= extraXRadius
            );
            console.log(`X轴覆盖: 中心Z=${currentChunkZ}, 已加载X轴区块: ${xAxisChunks.length}, 范围: ${Math.min(...xAxisChunks.map(c => c.x))} 到 ${Math.max(...xAxisChunks.map(c => c.x))}`);
            
            // 显示Z轴方向的区块覆盖情况
            const zAxisChunks = Array.from(this.chunks.values()).filter(chunk => 
                chunk.x === currentChunkX && Math.abs(chunk.z - currentChunkZ) <= extraZRadius
            );
            console.log(`Z轴覆盖: 中心X=${currentChunkX}, 已加载Z轴区块: ${zAxisChunks.length}, 范围: ${Math.min(...zAxisChunks.map(c => c.z))} 到 ${Math.max(...zAxisChunks.map(c => c.z))}`);
            
            // 显示计划加载的区块统计
            console.log(`计划加载区块: ${chunksToLoad.length} 个`);
        }
    }

    /**
     * 更新参数
     */
    updateParams(newParams) {
        Object.assign(this.params, newParams);
        
        if (this.material && this.material.uniforms) {
            // 更新着色器uniforms
            if (this.params.terrainScale !== undefined) {
                this.material.uniforms.terrainScale.value = this.params.terrainScale;
            }
            if (this.params.terrainAmplitude !== undefined) {
                this.material.uniforms.terrainAmplitude.value = this.params.terrainAmplitude;
            }
            if (this.params.waveStrength !== undefined) {
                this.material.uniforms.waveStrength.value = this.params.waveStrength;
            }
            if (this.params.terrainOctaves !== undefined) {
                this.material.uniforms.terrainOctaves = { value: this.params.terrainOctaves };
            }
            if (this.params.colorBlend !== undefined) {
                this.material.uniforms.colorBlend = { value: this.params.colorBlend };
            }
            if (this.params.particleSize !== undefined) {
                this.material.uniforms.particleSize = { value: this.params.particleSize };
            }
            // 更新集聚效应参数
            if (this.params.clusterIntensity !== undefined) {
                this.material.uniforms.clusterIntensity.value = this.params.clusterIntensity;
            }
            if (this.params.clusterRadius !== undefined) {
                this.material.uniforms.clusterRadius.value = this.params.clusterRadius;
            }
            if (this.params.clusterRandomness !== undefined) {
                this.material.uniforms.clusterRandomness.value = this.params.clusterRandomness;
            }
        }
        
        // 更新粒子数量（需要重新创建区块）
        if (newParams.particleCount !== undefined && newParams.particleCount !== this.params.particleCount) {
            this.particlesPerChunk = Math.floor(newParams.particleCount / (this.chunkGridSize * this.chunkGridSize));
            this.recreateChunks();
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
     * 重新创建所有区块
     * 用于动态调整区块参数后重新生成
     */
    recreateChunks() {
        console.log('重新创建区块，参数:', {
            chunkSize: this.chunkSize,
            particlesPerChunk: this.particlesPerChunk,
            loadDistance: this.loadDistance,
            unloadDistance: this.unloadDistance
        });
        
        // 清理所有现有区块
        this.chunks.forEach((chunk, key) => {
            this.unloadChunk(key);
        });
        
        // 清空区块管理
        this.chunks.clear();
        this.chunkKeys = [];
        this.particleGeometries.clear();
        this.particleGroups.clear();
        
        // 重新创建初始区块
        this.createInitialChunks();
        
        console.log('区块重新创建完成');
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
