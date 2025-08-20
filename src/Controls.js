import * as THREE from 'three';

/**
 * 控制面板类
 * 提供实时调整粒子系统参数的UI界面
 */
export class Controls {
    constructor(particleSystem) {
        this.particleSystem = particleSystem;
        this.statsDisplay = null;
        this.init();
    }

    /**
     * 初始化控制面板
     */
    init() {
        this.setupTerrainScaleControl();
        this.setupTerrainAmplitudeControl();
        this.setupWaveStrengthControl();
        this.setupColorBlendControl();
        this.setupStatsDisplay();
        
        // 启动统计信息更新
        this.startStatsUpdate();
    }

    /**
     * 设置地形缩放控制
     */
    setupTerrainScaleControl() {
        const slider = document.getElementById('terrain-scale-slider');
        const display = document.getElementById('terrain-scale');
        
        if (slider && display) {
            slider.addEventListener('input', (event) => {
                const value = parseFloat(event.target.value);
                display.textContent = value.toFixed(3);
                
                this.particleSystem.updateParams({
                    terrainScale: value
                });
            });
        }
    }

    /**
     * 设置地形振幅控制
     */
    setupTerrainAmplitudeControl() {
        const slider = document.getElementById('terrain-amplitude-slider');
        const display = document.getElementById('terrain-amplitude');
        
        if (slider && display) {
            slider.addEventListener('input', (event) => {
                const value = parseFloat(event.target.value);
                display.textContent = value.toFixed(1);
                
                this.particleSystem.updateParams({
                    terrainAmplitude: value
                });
            });
        }
    }

    /**
     * 设置波浪强度控制
     */
    setupWaveStrengthControl() {
        const slider = document.getElementById('wave-strength');
        const display = document.getElementById('wave-intensity');
        
        if (slider && display) {
            slider.addEventListener('input', (event) => {
                const value = parseFloat(event.target.value);
                display.textContent = value.toFixed(1);
                
                this.particleSystem.updateParams({
                    waveStrength: value
                });
            });
        }
    }

    /**
     * 设置颜色混合控制
     */
    setupColorBlendControl() {
        const slider = document.getElementById('color-blend');
        const display = document.getElementById('color-mix');
        
        if (slider && display) {
            slider.addEventListener('input', (event) => {
                const value = parseFloat(event.target.value);
                display.textContent = value.toFixed(1);
                
                this.particleSystem.updateParams({
                    colorBlend: value
                });
            });
        }
    }

    /**
     * 设置统计信息显示
     */
    setupStatsDisplay() {
        // 查找或创建统计信息显示区域
        let statsContainer = document.getElementById('chunk-stats');
        if (!statsContainer) {
            statsContainer = document.createElement('div');
            statsContainer.id = 'chunk-stats';
            statsContainer.className = 'stats-display';
            statsContainer.innerHTML = `
                <h3>区块统计</h3>
                <p>已加载区块: <span id="loaded-chunks">0</span></p>
                <p>总粒子数: <span id="total-particles">0</span></p>
                <p>当前中心: <span id="current-center">0, 0</span></p>
            `;
            
            // 插入到控制面板中
            const controlsPanel = document.querySelector('.controls-panel');
            if (controlsPanel) {
                controlsPanel.appendChild(statsContainer);
            }
        }
        
        this.statsDisplay = statsContainer;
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
        if (!this.particleSystem || !this.statsDisplay) return;
        
        try {
            const stats = this.particleSystem.getChunkStats();
            
            const loadedChunks = document.getElementById('loaded-chunks');
            const totalParticles = document.getElementById('total-particles');
            const currentCenter = document.getElementById('current-center');
            
            if (loadedChunks) loadedChunks.textContent = stats.loadedChunks;
            if (totalParticles) totalParticles.textContent = stats.totalParticles.toLocaleString();
            if (currentCenter) currentCenter.textContent = `${stats.currentCenter.x}, ${stats.currentCenter.y}`;
        } catch (error) {
            console.warn('无法获取区块统计信息:', error);
        }
    }

    /**
     * 获取当前控制值
     */
    getCurrentValues() {
        return {
            terrainScale: document.getElementById('terrain-scale-slider')?.value || 0.01,
            terrainAmplitude: document.getElementById('terrain-amplitude-slider')?.value || 100.0,
            waveStrength: document.getElementById('wave-strength')?.value || 1.0,
            colorBlend: document.getElementById('color-blend')?.value || 0.5
        };
    }

    /**
     * 重置所有控制到默认值
     */
    resetToDefaults() {
        const defaults = {
            'terrain-scale-slider': 0.01,
            'terrain-amplitude-slider': 100.0,
            'wave-strength': 1.0,
            'color-blend': 0.5
        };

        Object.entries(defaults).forEach(([id, value]) => {
            const slider = document.getElementById(id);
            if (slider) {
                slider.value = value;
                slider.dispatchEvent(new Event('input'));
            }
        });
    }

    /**
     * 销毁控制面板
     */
    dispose() {
        // 清理统计信息更新定时器
        if (this.statsUpdateInterval) {
            clearInterval(this.statsUpdateInterval);
        }
    }
}
