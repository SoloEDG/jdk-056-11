# 无人机夜空编队设计器

使用 Node.js 22。

```sh
npm ci
npm run dev
```

Docker 启动

```sh
docker compose up --build
```

打开 http://localhost:8056。

## 整场身份分配

不再固定“同编号对点”，而是在所有转场段上一次性求解每架飞机占据的目标灯点身份：

- **钉住特殊颜色飞机**：在“整场身份分配”面板按编队钉住任意飞机，求解与逐段修复都不会改动其身份。
- **逐机剩余航程**：每架飞机有独立航程预算（可在表中调整），低电量机会在“整场均衡”候选中被优先安排到更近的灯点。
- **末两段共同间距检查**：对最后两段转场做统一采样检查；当冲突低于任何可行重排都能达到的间距下限时，标记为图形/曲线结构性冲突并提示调整编队，而不是反复无效重排。
- **并列候选方案**：同时给出原方案、整场最优（总航程最短）、整场均衡（照顾低电量）以及已确认方案，显示每架飞机累计航程与相较原方案的变化。
- **确认后联动**：确认可行分配后路径、时间轴、预览与安全检查一起更新；未确认前画布仅预览候选并标注“尚未确认”。
- **可追溯下载**：下载的 JSON（version 2）含 `droneTraces`，可逐架追到它在每个编队实际占据的灯点编号、坐标、时间窗与逐段航程。

## 校验脚本

```sh
# 求解器场景校验（钉住、预算、结构性间距、已确认身份保留、计划集成）
npx esbuild scripts/solver-check.ts --bundle --platform=node --format=esm --outfile=/tmp/solver-out/check.js
node /tmp/solver-out/check.js

# 下载载荷校验
npx esbuild scripts/download-check.ts --bundle --platform=node --format=esm --outfile=/tmp/solver-out/dl.js
node /tmp/solver-out/dl.js
```
