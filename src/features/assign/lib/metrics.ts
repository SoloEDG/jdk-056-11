import type { Assignments, FlightPath, Pins, Vec3 } from "../../../shared/document";
import { bezier, bezierLength, buildPath } from "../../paths";
import { distance } from "../../../shared/vector";
import type { ClearanceResult } from "../model/types";

// 按整场身份分配，为某一转场段构建每架飞机的实际曲线
export function legPaths(
  points: Vec3[][],
  leg: number,
  assignments: Assignments,
  lift: number,
  bend: number,
): FlightPath[] {
  const count = points[0].length;
  return Array.from({ length: count }, (_, drone) => {
    const start = leg === 0 ? points[0][drone] : points[leg][assignments[leg - 1][drone]];
    const end = points[leg + 1][assignments[leg][drone]];
    return buildPath(drone, start, end, lift, bend);
  });
}

export function measureLegs(
  points: Vec3[][],
  assignments: Assignments,
  lift: number,
  bend: number,
): { legLengths: number[][]; totals: number[] } {
  const count = points[0].length;
  const legLengths = assignments.map((_, leg) => {
    const paths = legPaths(points, leg, assignments, lift, bend);
    return paths.map((path) => bezierLength(path));
  });
  const totals = Array.from({ length: count }, (_, drone) =>
    legLengths.reduce((sum, row) => sum + row[drone], 0),
  );
  return { legLengths, totals };
}

// 编队灯点自身的最小间距：由图形几何决定，任何身份分配都无法突破
export function geometryBound(points: Vec3[][]): number {
  let minimum = Infinity;
  for (const formation of points) {
    for (let i = 0; i < formation.length; i++)
      for (let j = i + 1; j < formation.length; j++)
        minimum = Math.min(minimum, distance(formation[i], formation[j]));
  }
  return minimum;
}

// 随机探测：在满足钉住约束的前提下，末两段身份重排实际能达到的最高间距下限。
// 用于区分“可由分配修复的冲突”与“曲线/几何结构性冲突”。
export function achievableFloor(
  points: Vec3[][],
  assignments: Assignments,
  lift: number,
  bend: number,
  pins: Pins,
  tries = 24,
): number {
  let best = checkClearance(points, assignments, lift, bend, 0).minimum;
  const probe = assignments.map((row) => [...row]);
  for (let seed = 1; seed <= tries; seed++) {
    assignments.forEach((row, leg) => {
      if (leg < assignments.length - 2) {
        probe[leg] = [...row];
        return;
      }
      const locked = new Set(Object.keys(pins[leg + 1] ?? {}).map(Number));
      const free = row.map((_, drone) => drone).filter((drone) => !locked.has(drone));
      const targets = free.map((drone) => row[drone]);
      // 确定性伪随机洗牌
      let state = seed * 1000003 + leg * 9176 + 7;
      const rand = () => {
        state = (state * 1103515245 + 12345) & 0x7fffffff;
        return state / 0x7fffffff;
      };
      for (let i = targets.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [targets[i], targets[j]] = [targets[j], targets[i]];
      }
      probe[leg] = [...row];
      free.forEach((drone, index) => (probe[leg][drone] = targets[index]));
    });
    best = Math.max(best, checkClearance(points, probe, lift, bend, 0).minimum);
  }
  return best;
}

type PairWorst = { first: number; second: number; distance: number; t: number };

// 只检查转场内部（不含端点），这部分间距可以通过身份交换改善
export function interiorPairWorst(
  points: Vec3[][],
  assignments: Assignments,
  leg: number,
  lift: number,
  bend: number,
  first: number,
  second: number,
  samples = 40,
): PairWorst {
  const paths = legPaths(points, leg, assignments, lift, bend);
  let worstDistance = Infinity;
  let worstT = 0;
  for (let sample = 1; sample < samples; sample++) {
    const t = sample / samples;
    const separation = distance(bezier(paths[first], t), bezier(paths[second], t));
    if (separation < worstDistance) {
      worstDistance = separation;
      worstT = t;
    }
  }
  return { first, second, distance: worstDistance, t: worstT };
}

// 对最后两段转场做共同安全间距采样检查（含端点，用于最终判定）
export function checkClearance(
  points: Vec3[][],
  assignments: Assignments,
  lift: number,
  bend: number,
  minimum: number,
): ClearanceResult {
  const count = points[0].length;
  const checkedLegs = assignments.slice(-2);
  let minimumFound = Infinity;
  let worst: ClearanceResult["worst"] = null;
  checkedLegs.forEach((_, offset) => {
    const leg = assignments.length - checkedLegs.length + offset;
    const paths = legPaths(points, leg, assignments, lift, bend);
    for (let i = 0; i < paths.length; i++) {
      for (let j = i + 1; j < count; j++) {
        for (let sample = 0; sample <= 80; sample++) {
          const t = sample / 80;
          const separation = distance(bezier(paths[i], t), bezier(paths[j], t));
          if (separation < minimumFound) {
            minimumFound = separation;
            worst = { leg, first: i, second: j, distance: separation, t };
          }
        }
      }
    }
  });
  return { minimum: minimumFound, ok: minimumFound >= minimum, worst };
}
