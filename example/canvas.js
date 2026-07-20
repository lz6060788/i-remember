        function initBgCanvas() {
            const canvas = document.getElementById('backgroundCanvas');
            const ctx = canvas.getContext('2d');
            
            // 存储粒子的数组
            let particles = [];
            let particleCount = 0;
            
            // 设置canvas尺寸为窗口大小
            const width = canvas.width = window.innerWidth;
            const height = canvas.height = window.innerHeight;
            
            // 创建径向渐变的模板canvas
            const gradientCanvas = document.createElement('canvas');
            const gradientCtx = gradientCanvas.getContext('2d');
            gradientCanvas.width = 100;
            gradientCanvas.height = 100;
            const centerX = gradientCanvas.width / 2;
            const centerY = gradientCanvas.height / 2;
            
            // 创建径向渐变
            const gradient = gradientCtx.createRadialGradient(centerX, centerY, 0, centerX, centerY, centerX);
            gradient.addColorStop(0.025, '#CCC');
            gradient.addColorStop(0.1, 'hsl(217, 61%, 33%)');
            gradient.addColorStop(0.25, 'hsl(217, 64%, 6%)');
            gradient.addColorStop(1, 'transparent');
            
            // 在模板canvas上绘制圆形渐变
            gradientCtx.fillStyle = gradient;
            gradientCtx.beginPath();
            gradientCtx.arc(centerX, centerY, centerX, 0, 2 * Math.PI);
            gradientCtx.fill();
            
            // 随机数生成函数
            function random(min, max) {
                if (arguments.length < 2) {
                    max = min;
                    min = 0;
                }
                if (min > max) {
                    let temp = max;
                    max = min;
                    min = temp;
                }
                return Math.floor(Math.random() * (max - min + 1)) + min;
            }
            
            // 粒子类定义
            class Particle {
                constructor() {
                    // 计算最大轨道半径（对角线的一半）
                    const maxOrbit = Math.round(Math.sqrt(width * width + height * height) / 2);
                    this.orbitRadius = random(0, maxOrbit);
                    this.radius = random(60, this.orbitRadius) / 8;
                    this.orbitX = width / 2;
                    this.orbitY = height / 2;
                    this.timePassed = random(0, 1300);
                    this.speed = random(0, this.orbitRadius) / 1000000;
                    this.alpha = random(2, 10) / 1000;
                    particleCount++;
                    particles[particleCount] = this;
                }
                
                draw() {
                    // 计算当前位置（基于正弦和余弦函数实现圆形轨道）
                    const x = Math.sin(this.timePassed) * this.orbitRadius + this.orbitX;
                    const y = Math.cos(this.timePassed) * this.orbitRadius + this.orbitY;
                    const randomFactor = random(0, 10);
                    
                    // 随机改变透明度
                    if (randomFactor === 1 && this.alpha > 0) {
                        this.alpha -= 0.05;
                    } else if (randomFactor === 2 && this.alpha < 1) {
                        this.alpha += 0.05;
                    }
                    
                    // 绘制粒子
                    ctx.globalAlpha = this.alpha;
                    ctx.drawImage(
                        gradientCanvas,
                        x - this.radius / 2,
                        y - this.radius / 2,
                        this.radius,
                        this.radius
                    );
                    
                    // 更新时间以产生动画
                    this.timePassed += this.speed;
                }
            }
            
            // 创建1300个粒子
            for (let i = 0; i < 1300; i++) {
                new Particle();
            }
            
            // 动画循环
            function animate() {
                // 清除背景
                ctx.globalCompositeOperation = 'source-over';
                ctx.globalAlpha = 0.5;
                ctx.fillStyle = 'hsla(217, 64%, 6%, 2)';
                ctx.fillRect(0, 0, width, height);
                
                // 设置合成模式使粒子有发光效果
                ctx.globalCompositeOperation = 'lighter';
                
                // 绘制所有粒子
                for (let i = 1, len = particles.length; i < len; i++) {
                    particles[i].draw();
                }
                
                // 请求下一帧动画
                window.requestAnimationFrame(animate);
            }
            
            // 启动动画
            animate();
            
            // 窗口大小改变时重新调整canvas
            window.addEventListener('resize', () => {
                canvas.width = window.innerWidth;
                canvas.height = window.innerHeight;
                // 重新初始化粒子
                particles = [];
                particleCount = 0;
                for (let i = 0; i < 1300; i++) {
                    new Particle();
                }
            });
        }
        