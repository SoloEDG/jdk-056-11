import { initialFormations, shapePoints } from "../src/features/formations";
import { solveAssignments } from "../src/features/assign";
import { defaultBudgets } from "../src/features/assign/model/budgets";
import { makePlan } from "../src/features/timeline";
import { buildPlanPayload } from "../src/features/preview";
import type { Assignments, Pins } from "../src/shared/document";

const count = 40;
const pins: Pins = { 1: { 3: 3, 11: 11 } };
const formationPoints = initialFormations.map((f) => shapePoints(f, count));
const legs = initialFormations.length - 1;
const baseline: Assignments = Array.from({ length: legs }, () =>
  Array.from({ length: count }, (_, i) => i),
);
const candidates = solveAssignments({
  formationPoints,
  lift: 5,
  bend: 5,
  minimum: 0.9,
  budgets: defaultBudgets(count),
  pins,
  baseline,
  confirmed: null,
});
const chosen = candidates.find((c) => c.feasible)!.assignments;
const plan = makePlan(initialFormations, count, 5, 5, 5, chosen, defaultBudgets(count), pins);
const payload = buildPlanPayload(plan);

if (payload.version !== 2) throw new Error("下载版本错误");
if (payload.droneTraces.length !== count) throw new Error("trace 数量错误");
const trace = payload.droneTraces[7];
if (trace.occupied.length !== initialFormations.length) throw new Error("每架应记录每个编队的灯点");
const chain = trace.occupied.map((o) => o.lightIndex);
const expected = [7, ...plan.assignments.map((row) => row[7])];
if (JSON.stringify(chain) !== JSON.stringify(expected)) throw new Error("灯点链与分配不符");
if (trace.occupied[0].formationId !== "opening" || trace.occupied.at(-1)!.formationId !== "finale")
  throw new Error("编队顺序错误");
if (Math.abs(trace.cumulativeRange - plan.droneRanges[7]) > 1e-9)
  throw new Error("累计航程不一致");
if (trace.legRanges.length !== legs) throw new Error("逐段航程数量错误");
// 钉住飞机标记与灯点
if (!payload.droneTraces[3].pinned || plan.assignments[0][3] !== 3)
  throw new Error("钉住标记/身份错误");
// 每条记录都带坐标与时间窗
for (const occupied of trace.occupied) {
  if (typeof occupied.position.x !== "number" || occupied.enteredAt > occupied.leftAt)
    throw new Error("灯点记录坐标/时间窗错误");
}
console.log("drone #8 light chain:", chain.join(" -> "));
console.log("drone #8 cumulative:", trace.cumulativeRange.toFixed(1), "m, budget:", trace.budget);
console.log("DOWNLOAD PAYLOAD OK:", payload.droneTraces.length, "traces,", trace.occupied.length, "light points each");
