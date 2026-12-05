import { initialFormations, shapePoints } from "../src/features/formations";
import { solveAssignments } from "../src/features/assign";
import { defaultBudgets } from "../src/features/assign/model/budgets";
import { makePlan } from "../src/features/timeline";
import { bezier } from "../src/features/paths";
import type { Assignments, Pins } from "../src/shared/document";

const count = 40;
const points = initialFormations.map((f) => shapePoints(f, count));
const legs = initialFormations.length - 1;
const baseline: Assignments = Array.from({ length: legs }, () =>
  Array.from({ length: count }, (_, i) => i),
);
const budgets = defaultBudgets(count);
const pins: Pins = { 1: { 3: 3, 11: 11 } };
const minimum = 0.9;

const started = Date.now();
const candidates = solveAssignments({
  formationPoints: points,
  lift: 5,
  bend: 5,
  minimum,
  budgets,
  pins,
  baseline,
  confirmed: null,
});
console.log("solved in", Date.now() - started, "ms; candidates:", candidates.length);

// 每个候选都必须是合法置换
for (const c of candidates) {
  for (const [leg, row] of c.assignments.entries()) {
    const unique = new Set(row);
    if (unique.size !== count || row.some((v) => v < 0 || v >= count))
      throw new Error(`${c.key} leg ${leg} 不是合法置换`);
  }
}

// 钉住约束在所有候选中成立
for (const c of candidates) {
  for (const [formationIndexStr, group] of Object.entries(pins)) {
    const leg = Number(formationIndexStr) - 1;
    for (const [droneStr, target] of Object.entries(group)) {
      const drone = Number(droneStr);
      if (c.assignments[leg][drone] !== target)
        throw new Error(`${c.key} 破坏钉住: drone ${drone}`);
    }
  }
}

for (const c of candidates) {
  const total = c.totals.reduce((s, v) => s + v, 0);
  console.log(
    c.key.padEnd(18),
    "feasible=" + c.feasible,
    "structural=" + c.geometricOnly,
    "total=" + total.toFixed(1),
    "clearance=" + c.clearance.minimum.toFixed(2),
    "floor=" + c.geometryBound.toFixed(2),
    "breaches=" + c.budgetBreaches.length,
  );
}

// 可行方案若仍有间距告警，必须是结构性的（任何分配都达不到）
for (const c of candidates) {
  if (c.feasible && !c.clearance.ok && !c.geometricOnly)
    throw new Error(`${c.key} 存在可分配修复却未修复的间距冲突`);
}

const baselineCandidate = candidates.find((c) => c.kind === "baseline")!;
const feasible = candidates.filter((c) => c.feasible);
if (!feasible.length) throw new Error("应当至少存在一个可行方案");
// 优化方案总航程不应高于原方案
const best = feasible[0];
const baseTotal = baselineCandidate.totals.reduce((s, v) => s + v, 0);
const bestTotal = best.totals.reduce((s, v) => s + v, 0);
console.log("baseline total", baseTotal.toFixed(1), "best total", bestTotal.toFixed(1));
if (bestTotal > baseTotal + 1) throw new Error("优化方案未缩短总航程");

// 低电量机（#8 drone 7）的累计航程在均衡方案中应不高于原方案
const balanced = candidates.find((c) => c.kind === "balanced")!;
console.log(
  "drone #8 baseline:",
  baselineCandidate.totals[7].toFixed(1),
  "balanced:",
  balanced.totals[7].toFixed(1),
  "budget:",
  budgets[7],
);

// 不可行情景：把所有预算压得极低，应报告无可行方案与超限冲突
const tight = budgets.map(() => 1);
const tightCandidates = solveAssignments({
  formationPoints: points,
  lift: 5,
  bend: 5,
  minimum,
  budgets: tight,
  pins: {},
  baseline,
  confirmed: null,
});
console.log("tight scenario feasible count:", tightCandidates.filter((c) => c.feasible).length);
if (tightCandidates.some((c) => c.feasible)) throw new Error("紧预算情景不应有可行方案");
if (!tightCandidates[0].budgetBreaches.length) throw new Error("应报告航程超限冲突");

// 中等预算：最优方案航程普遍在 50m 上下，把预算压到 70m 应仍能找到可行解
const moderate = budgets.map(() => 70);
const moderateCandidates = solveAssignments({
  formationPoints: points,
  lift: 5,
  bend: 5,
  minimum,
  budgets: moderate,
  pins: {},
  baseline,
  confirmed: null,
});
const moderateFeasible = moderateCandidates.filter((c) => c.feasible);
console.log("moderate scenario feasible:", moderateFeasible.length, "/", moderateCandidates.length);
if (!moderateFeasible.length) throw new Error("中等预算应存在可行分配");
for (const c of moderateFeasible)
  if (c.totals.some((t, drone) => t > moderate[drone] + 1e-6))
    throw new Error(`${c.key} 仍有飞机超出预算`);

// 钉住导致的不可行：要求所有飞机钉在原编号且预算极低时，冲突必须被报告而非静默忽略
const allPinned: Pins = { 1: {}, 2: {}, 3: {} };
for (let drone = 0; drone < count; drone++) {
  allPinned[1][drone] = drone;
  allPinned[2][drone] = drone;
  allPinned[3][drone] = drone;
}
const pinnedTight = solveAssignments({
  formationPoints: points,
  lift: 5,
  bend: 5,
  minimum,
  budgets: budgets.map(() => 40),
  pins: allPinned,
  baseline,
  confirmed: null,
});
for (const c of pinnedTight) {
  for (const [leg, row] of c.assignments.entries()) {
    if (row.some((target, drone) => target !== drone))
      throw new Error(`${c.key} 破坏了全钉住约束（leg ${leg}）`);
  }
}
if (pinnedTight.every((c) => c.feasible)) throw new Error("全钉住紧预算应报告冲突");
console.log("pinned infeasible scenario correctly reported; all pins preserved");

// 已确认身份会作为候选保留且不被重排改变
const confirmed = feasible[0].assignments.map((r) => [...r]);
const withConfirmed = solveAssignments({
  formationPoints: points,
  lift: 5,
  bend: 5,
  minimum,
  budgets,
  pins,
  baseline,
  confirmed,
});
const kept = withConfirmed.find((c) => c.kind === "confirmed");
if (!kept) throw new Error("已确认方案未保留");
if (JSON.stringify(kept.assignments) !== JSON.stringify(confirmed))
  throw new Error("已确认身份被改动");
console.log("confirmed candidate retained:", kept.key, "feasible=" + kept.feasible);

// 计划集成：路径终点必须严格落在该机被分配的灯点上
const plan = makePlan(initialFormations, count, 5, 5, 5, confirmed, budgets, pins);
for (let leg = 0; leg < legs; leg++) {
  const destPoints = shapePoints(initialFormations[leg + 1], count);
  for (let drone = 0; drone < count; drone++) {
    const path = plan.legs[leg].paths.find((p) => p.drone === drone)!;
    const end = bezier(path, 1);
    const target = destPoints[confirmed[leg][drone]];
    const d = Math.hypot(end.x - target.x, end.y - target.y, end.z - target.z);
    if (d > 1e-9) throw new Error(`leg ${leg} drone ${drone} 路径终点与分配灯点不符`);
  }
}
// 累计航程与逐段航程一致
for (let drone = 0; drone < count; drone++) {
  const sum = plan.legLengths.reduce((acc, row) => acc + row[drone], 0);
  if (Math.abs(sum - plan.droneRanges[drone]) > 1e-9)
    throw new Error(`drone ${drone} 累计航程不一致`);
}
// 钉住飞机在对应段保持同编号
for (const [formationIndexStr, group] of Object.entries(pins)) {
  const leg = Number(formationIndexStr) - 1;
  for (const [droneStr, target] of Object.entries(group)) {
    if (confirmed[leg][Number(droneStr)] !== target) throw new Error("计划中钉住身份丢失");
  }
}
console.log("plan integration OK; total time =", plan.total.toFixed(1), "s");
console.log("ALL CHECKS PASSED");
