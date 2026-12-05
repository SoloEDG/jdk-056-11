import type { ShowPlan, Vec3 } from "../../../shared/document";
import { locationAt } from "../../timeline";
import { shapePoints } from "../../formations";
import { bezier } from "../../paths";
export function positionsAt(plan: ShowPlan, time: number): Vec3[] {
  const location = locationAt(plan, time);
  if (location.leg)
    return location.leg.paths.map((path) => bezier(path, location.progress));
  const formationIndex = plan.formations.indexOf(location.formation!);
  const points = shapePoints(location.formation!, plan.count);
  if (formationIndex <= 0) return points;
  // 停留阶段：每架飞机停在它被分配到的灯点上，而非同编号点
  const mapping = plan.assignments[formationIndex - 1];
  return points.map((_, drone) => points[mapping[drone]]);
}
