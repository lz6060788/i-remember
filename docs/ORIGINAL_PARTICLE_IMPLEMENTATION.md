# I Remember 原站粒子系统结构

## 1. 结论

原站不是由一套粒子着色器承担全部场景，而是至少包含两套职责不同的系统：

1. `ParticleField + particleWave`：常驻、可循环移动的背景粒子地形。
2. `fakeParticles`：搜索结果或记忆展示期间触发的对数极坐标过渡特效。

此前把 `fakeParticles` 当成常驻地形，并把 `ParticleField` 的 3×3 区块结构套到
`fakeParticles` 上，是最近两次视觉回归的根本原因。

可验证源码：

- 原站主包：`https://i-remember.org/js/main.js?v=0`
- 本地提取的 `fakeParticles` 顶点着色器：`example/fakeparticle-vertex.js`
- 本地提取的 `fakeParticles` 片元着色器：`example/fakeparticle-fragm.js`

## 2. 常驻 ParticleField

### 2.1 几何和循环区块

原站配置为：

- `PARTICLE_FIELD_SEGMENT_SIZE = 200`
- `PARTICLE_FIELD_GRID_SEG = 3`
- `PARTICLE_FIELD_GRID_SIZE = 2000`
- 每个区块包含 `200 × 200 = 40,000` 个笛卡尔网格点
- 场景同时维护 `3 × 3 = 9` 个区块

每个区块的局部点位是 `(x * 10, 0, z * 10)`。区块在相机浏览中心跨越
6000 世界单位边界时循环搬移；噪声采样坐标包含搬移后的场坐标，因此不会在
区块回收时滑动或跳变。

### 2.2 地形和空洞

`particleWave` 以多个频率的 Simplex Noise 计算固定空间噪声。噪声为负的点
会在 Y 轴增加 `99999`，直接移出可见范围；可见点再叠加两层低频高度和一层
高频颗粒。这是原站大面积空洞和聚落边缘的主要来源。

### 2.3 颜色、尺寸与闪烁

粒子颜色来自一张 256×256、以 200 世界单位重复采样的九色离散噪声贴图。
当前现代实现直接内置原站 `colorMap.png`，保留原始像素排列、重复采样和线性过滤。
纹理使用 `NoColorSpace`，以复现旧版 Three.js 在未启用颜色管理时的快速加法饱和；
若按 sRGB 纹理解码，暗红色粒子会难以叠加成原版常见的橙白亮点。

点尺寸直接受相机距离和 zoom 控制：

```glsl
mix(500.0, 5000.0, pow(zoom, 2.1)) / distanceToCamera
```

这使远景成为细密地形，近景则展开为独立的大光点。片元使用四段径向 alpha，
并在高 zoom 时降低整体透明度。

## 3. 临时 fakeParticles

原站 `fakeParticles` 的 CPU 初始化已经可以从主包确认：

```text
数量：60,000
position.x：0..59,999 的连续整数
skip：5
heightPower：0.9
d：40
```

它是单个 `ParticleSystem`，不是九批，也没有 3×3 批次偏移。`time` 默认是 0，
需要由搜索/展示流程 tween 到 1 才会显现。

顶点着色器通过 `log2(position.x + skip)` 生成面向相机的扇区。这一系统出现的
外圈集中是连续整数对数映射的自然结果，不应该通过黄金比例采样、随机径向分层
或多项式环权重来改写。

## 4. 当前现代实现

`src/experience/ParticleTerrain.js` 只承担常驻 `ParticleField` 职责：

- 桌面端保持原版每区块 200×200；触摸设备降为 142×142。
- 保留原版 3×3 循环区块和空间噪声公式。
- 使用帧率无关的时间与淡入阻尼。
- 使用手动 `FogExp2` 适配现代 Three.js：严格按视空间深度雾化 RGB，不按欧氏距离
  裁掉 alpha，也不丢弃远景粒子。

`src/experience/FakeParticles.js` 作为独立系统接入搜索结果流程：

- 保持原版单批 60,000 点、连续整数索引和对数极坐标着色器参数。
- 搜索结果出现时，以当前观察中心为 `posOffset`，用水平相机方向乘以 750 作为
  `cameraVector`，将 `time` 以 `easeOutSine` 推进到 1。
- 入场时长按原站结果卡片的随机入场时长折算，上限 8 秒；离开搜索模式时以
  `easeInSine` 将 `time` 退回 0，退出上限 10 秒。
- 在搜索结果中打开或关闭记忆详情不会重置该系统；只有离开搜索结果模式才收束。

## 5. 验收标准

- 首屏是连续起伏、带大片空洞的粒子地形，而不是对数弧线或白色薄带。
- zoom 增大时粒子逐渐变大并散开，颜色保持红、橙、黄、白的离散斑点。
- 拖拽跨越区块边界时没有明显接缝或噪声跳变。
- 浏览器控制台没有 shader 编译、程序链接或运行时异常。
- `npm run build` 通过。
