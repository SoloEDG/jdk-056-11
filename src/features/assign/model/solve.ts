import type { Assignments, Pins, Vec3 } from "../../../shared/document";
import { hungarian, straightCost } from "../lib/hungarian";
import {
  achievableFloor,
  checkClearance,
  interiorPairWorst,
  measureLegs,
} from "../lib/metrics";
import type { Candidate, ClearanceResult, SolverInput } from "./types";

const BIG = 1e6;
const REPAIR_TIME_MS = 220;
const INTERIOR_SAMPLES = 36;

// 单段带钉住约束的最优分配；fairness 给已经飞得远的飞机加罚，避免低电量机被甩到最远点
function assignLeg(
  from: Vec3[],
  to: Vec3[],
  pins: Record<number, number> | undefined,
  accumulated: number[],
  fairness: number,
): number[] {
  const maxAcc = Math.max(1, ...accumulated);
  const cost = from.map((start, drone) =>
    to.map((end, target) => {
      const value = Math.hypot(start.x - end.x, start.y - end.y, start.z - end.z);
      if (pins && pins[drone] !== undefined && pins[drone] !== target) return BIG + value;
      return value + fairness * (accumulated[drone] / maxAcc) * value;
    }),
  );
  return hungarian(cost);
}

function buildGreedy(points: Vec3[][], pins: Pins, fairness: number): Assignments {
  const count = points[0].length;
  const assignments: Assignments = [];
  const accumulated = new Array(count).fill(0);
  for (let leg = 0; leg < points.length - 1; leg++) {
    const actualFrom =
      leg === 0
        ? points[0]
        : points[leg].map((_, drone) => points[leg][assignments[leg - 1][drone]]);
    const choice = assignLeg(actualFrom, points[leg + 1], pins[leg + 1], accumulated, fairness);
    assignments.push(choice);
    const matrix = straightCost(actualFrom, points[leg + 1]);
    choice.forEach((target, drone) => (accumulated[drone] += matrix[drone][target]));
  }
  return assignments;
}

function baselineAssignments(count: number, legs: number): Assignments {
  return Array.from({ length: legs }, () => Array.from({ length: count }, (_, i) => i));
}

function swapAllowed(pins: Pins, leg: number, a: number, b: number, assignments: Assignments) {
  const pin = pins[leg + 1];
  if (!pin) return true;
  if (pin[a] !== undefined && pin[a] !== assignments[leg][b]) return false;
  if (pin[b] !== undefined && pin[b] !== assignments[leg][a]) return false;
  return true;
}

function applySwap(assignments: Assignments, leg: number, a: number, b: number) {
  const tmp = assignments[leg][a];
  assignments[leg][a] = assignments[leg][b];
  assignments[leg][b] = tmp;
}

function budgetBreaches(
  points: Vec3[][],
  assignments: Assignments,
  input: SolverInput,
): Candidate["budgetBreaches"] {
  const { totals } = measureLegs(points, assignments, input.lift, input.bend);
  return totals
    .map((used, drone) => ({ drone, used, budget: input.budgets[drone] }))
    .filter((item) => item.used > item.budget + 1e-6);
}

// 增量修复：只针对当前冲突对与超限机做交换，钉住的身份始终保留
function repair(
  points: Vec3[][],
  initial: Assignments,
  input: SolverInput,
  floor: number,
): { assignments: Assignments; clearance: ClearanceResult; budgetBreach: Candidate["budgetBreaches"] } {
  const assignments = initial.map((row) => [...row]);
  const count = points[0].length;
  const lastLeg = assignments.length - 1;
  const deadline = performance.now() + REPAIR_TIME_MS;
  let clearance = checkClearance(points, assignments, input.lift, input.bend, input.minimum);
  let breaches = budgetBreaches(points, assignments, input);

  for (let iteration = 0; iteration < 40 && performance.now() < deadline; iteration++) {
    let swapped = false;
    const structural = !clearance.ok && clearance.minimum <= floor + 1e-9;

    if (!clearance.ok && clearance.worst && !structural) {
      // 间距仍有改善空间：优先尝试把冲突对拉开到要求以上
      const { leg, first, second } = clearance.worst;
      const move = bestPairSwap(points, assignments, input, leg, first, second, deadline);
      if (move) {
        applySwap(assignments, leg, move.a, move.b);
        swapped = true;
      }
    } else if (breaches.length) {
      // 间距已达可探测下限（或已达标），转而处理航程超限
      const drone = breaches[0].drone;
      const move = bestRangeSwap(points, assignments, input, lastLeg, drone, floor, deadline);
      if (move) {
        applySwap(assignments, lastLeg, move.a, move.b);
        swapped = true;
      }
    }

    clearance = checkClearance(points, assignments, input.lift, input.bend, input.minimum);
    breaches = budgetBreaches(points, assignments, input);
    const stillStructural = !clearance.ok && clearance.minimum <= floor + 1e-9;
    if (stillStructural && breaches.length === 0) break;
    if (clearance.ok && breaches.length === 0) break;
    if (!swapped) break;
  }
  return { assignments, clearance, budgetBreach: breaches };
}

// 用少量采样评估一次交换对冲突对内部间距的改善
function bestPairSwap(
  points: Vec3[][],
  assignments: Assignments,
  input: SolverInput,
  leg: number,
  first: number,
  second: number,
  deadline: number,
): { a: number; b: number } | null {
  const count = points[0].length;
  let best: { a: number; b: number; gain: number } | null = null;
  for (const anchor of [first, second]) {
    for (let b = 0; b < count && performance.now() < deadline; b++) {
      if (b === anchor || !swapAllowed(input.pins, leg, anchor, b, assignments)) continue;
      const before = interiorPairWorst(
        points,
        assignments,
        leg,
        input.lift,
        input.bend,
        first,
        second,
        INTERIOR_SAMPLES,
      ).distance;
      applySwap(assignments, leg, anchor, b);
      const after = interiorPairWorst(
        points,
        assignments,
        leg,
        input.lift,
        input.bend,
        first,
        second,
        INTERIOR_SAMPLES,
      ).distance;
      applySwap(assignments, leg, anchor, b);
      const gain = after - before;
      if (gain > 1e-6 && (!best || gain > best.gain))
        best = { a: anchor, b, gain };
    }
  }
  return best;
}

// 为超限机寻找能降低其累计航程、且不使间距恶化的交换
function bestRangeSwap(
  points: Vec3[][],
  assignments: Assignments,
  input: SolverInput,
  leg: number,
  drone: number,
  floor: number,
  deadline: number,
): { a: number; b: number } | null {
  const count = points[0].length;
  const { totals: beforeTotals } = measureLegs(points, assignments, input.lift, input.bend);
  const beforeClearance = checkClearance(
    points,
    assignments,
    input.lift,
    input.bend,
    input.minimum,
  ).minimum;
  let best: { a: number; b: number; relief: number } | null = null;
  for (let b = 0; b < count && performance.now() < deadline; b++) {
    if (b === drone || !swapAllowed(input.pins, leg, drone, b, assignments)) continue;
    applySwap(assignments, leg, drone, b);
    const { totals: afterTotals } = measureLegs(points, assignments, input.lift, input.bend);
    const afterClearance = checkClearance(
      points,
      assignments,
      input.lift,
      input.bend,
      input.minimum,
    ).minimum;
    applySwap(assignments, leg, drone, b);
    const relief = beforeTotals[drone] - afterTotals[drone];
    // 已达标则不得制造冲突；处于结构性下限时只要求不进一步恶化
    const safe =
      afterClearance >= input.minimum - 1e-9 || afterClearance >= Math.min(beforeClearance, floor) - 1e-9;
    if (relief > 1e-6 && safe && (!best || relief > best.relief))
      best = { a: drone, b, relief };
  }
  return best;
}

function makeCandidate(
  key: string,
  title: string,
  kind: Candidate["kind"],
  assignments: Assignments,
  input: SolverInput,
  baselineTotals: number[],
  floor: number,
): Candidate {
  const points = input.formationPoints;
  const { legLengths, totals } = measureLegs(points, assignments, input.lift, input.bend);
  const clearance = checkClearance(points, assignments, input.lift, input.bend, input.minimum);
  const breach = budgetBreaches(points, assignments, input);
  // 探测下限以内的间距冲突不是身份分配能解决的，不计入“分配可行性”
  const geometricOnly = !clearance.ok && clearance.minimum <= floor + 1e-9;
  return {
    key,
    title,
    kind,
    assignments: assignments.map((row) => [...row]),
    feasible: (clearance.ok || geometricOnly) && breach.length === 0,
    geometricOnly,
    geometryBound: floor,
    legLengths,
    totals,
    deltas: totals.map((value, drone) => value - baselineTotals[drone]),
    budgetBreaches: breach,
    clearance,
    score: totals.reduce((sum, value) => sum + value, 0),
  };
}

export function solveAssignments(input: SolverInput): Candidate[] {
  const points = input.formationPoints;
  const count = points[0].length;
  const legs = points.length - 1;
  const baseline = input.baseline.length ? input.baseline : baselineAssignments(count, legs);
  const floor = achievableFloor(points, baseline, input.lift, input.bend, input.pins);
  const { totals: baselineTotals } = measureLegs(points, baseline, input.lift, input.bend);
  const candidates: Candidate[] = [];
  const seen = new Set<string>();
  const push = (candidate: Candidate) => {
    const signature = candidate.assignments.map((row) => row.join(",")).join("|");
    if (seen.has(signature)) return;
    seen.add(signature);
    candidates.push(candidate);
  };

  push(
    makeCandidate("baseline", "原方案 · 同编号对点", "baseline", baseline, input, baselineTotals, floor),
  );
  if (input.confirmed)
    push(
      makeCandidate(
        "confirmed",
        "已确认身份方案",
        "confirmed",
        input.confirmed,
        input,
        baselineTotals,
        floor,
      ),
    );

  for (const [key, title, kind, fairness] of [
    ["optimal", "整场最优 · 总航程最短", "optimal", 0],
    ["balanced", "整场均衡 · 照顾低电量", "balanced", 0.35],
  ] as const) {
    const raw = buildGreedy(points, input.pins, fairness);
    const direct = makeCandidate(key, title, kind, raw, input, baselineTotals, floor);
    if (direct.feasible) {
      push(direct);
    } else {
      const fixed = repair(points, raw, input, floor);
      push(
        makeCandidate(
          key + "-repaired",
          title + "（已修复间距/航程）",
          kind,
          fixed.assignments,
          input,
          baselineTotals,
          floor,
        ),
      );
    }
  }
  return candidates.sort((a, b) => Number(b.feasible) - Number(a.feasible) || a.score - b.score);
}
