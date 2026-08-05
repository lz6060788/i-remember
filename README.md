# I Remember

对已下线的阿兹海默症公益网站 **i-remember.fr** 的沉浸式前端复刻。项目围绕原站最有辨识度的体验重新实现：一片会随视角流动、逐渐消隐的记忆粒子海，以及悬浮其上的私人记忆卡片。

## 已实现

- 3×3 循环拼接的 GPU 粒子地形、噪声起伏与随机消隐
- 拖拽漫游、滚轮推进、双击随机跳转和触摸操作
- 记忆卡片的远近显现、指针悬停、射线拾取和镜头聚焦
- 搜索结果弧形排布、记忆详情、三步添加记忆流程
- 原站风格的序章、教学、导航、信息页、鸣谢、加载与过场动画
- RGB 偏移、景深倾斜、残影、暗角、噪点与冷暖色调后期处理
- Web Audio 环境声、声音开关、响应式移动端界面
- 完全本地的程序化图片素材，无外部资源依赖

## 运行

```bash
npm install
npm run dev
```

启动后访问 <http://localhost:4173>。

生产构建：

```bash
npm run build
npm run preview
```

## GitHub Pages 部署

仓库包含 GitHub Pages 自动部署工作流。推送到 `master` 后，GitHub Actions 会安装依赖、构建站点并发布 `dist/`。

首次部署前，在仓库的 **Settings → Pages → Build and deployment → Source** 中选择 **GitHub Actions**。工作流也支持在 Actions 页面手动触发。

## 操作

- 拖动场景：改变观察方向并穿行粒子海
- 滚轮或触控板：靠近或远离记忆
- 双击场景：跳到另一片记忆区域
- 悬停 / 点击照片：揭开并进入一段记忆
- 左侧按钮：返回地图、搜索或添加新的记忆
- 右下角：开启或关闭环境声

## 结构

```text
src/
├── data/memories.js             # 本地记忆内容与程序化图像
├── experience/CameraRig.js      # 相机、漫游与聚焦状态
├── experience/ParticleTerrain.js# 无限粒子地形着色器
├── experience/MemoryCloud.js    # 3D 记忆卡片与拾取
├── experience/MemoryPostFX.js   # 后期处理链
├── experience/MemoryExperience.js
├── main.js                      # 页面流程与 UI 状态机
└── styles.css                   # 完整界面与响应式样式
```

## 技术文档

- [无限粒子地表与拖动漫游](docs/INFINITE_PARTICLE_TERRAIN.md)
- [图片节点的地表融合与消融](docs/MEMORY_NODE_TERRAIN_DISSOLVE.md)
- [原站粒子系统结构](docs/ORIGINAL_PARTICLE_IMPLEMENTATION.md)

早期设计说明和实现计划位于 `docs/superpowers/specs/`。
