import type { Assignments, Pins, Vec3 } from "../../../shared/document";
export type Candidate = {
  key: string;
  title: string;
  kind: "baseline" | "confirmed" | "optimal" | "balanced";
  assignments: Assignments;
  feasible: boolean;
  // 每架飞机逐段航程与累计航程（米）
  legLengths: number[][];
  totals: number[];
  // 相较原方案的累计航程变化（米，正为增加）
  deltas: number[];
  budgetBreaches: { drone: number; used: number; budget: number }[];
  // 末两段共同安全间距检查结果
  clearance: ClearanceResult;
  // 间距冲突仅来自编队几何下限（任何分配都无法突破）
  geometricOnly: boolean;
  geometryBound: number;
  score: number;
};
export type ClearanceResult = {
  minimum: number;
  ok: boolean;
  worst: { leg: number; first: number; second: number; distance: number; t: number } | null;
};
export type SolverInput = {
  formationPoints: Vec3[][];
  lift: number;
  bend: number;
  minimum: number;
  budgets: number[];
  pins: Pins;
  baseline: Assignments;
  confirmed: Assignments | null;
};
