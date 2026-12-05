import type { ShowPlan } from "../../../shared/document";
import { bezier } from "../../paths";
import { shapePoints } from "../../formations";

type OccupiedPoint = {
  formationId: string;
  formationName: string;
  lightIndex: number;
  position: { x: number; y: number; z: number };
  enteredAt: number;
  leftAt: number;
};

function buildDroneTrace(plan: ShowPlan, drone: number) {
  const points: OccupiedPoint[] = [];
  const opening = shapePoints(plan.formations[0], plan.count)[drone];
  points.push({
    formationId: plan.formations[0].id,
    formationName: plan.formations[0].name,
    lightIndex: drone,
    position: { ...opening },
    enteredAt: 0,
    leftAt: plan.legs[0]?.start ?? plan.total,
  });
  plan.legs.forEach((leg, legIndex) => {
    const destination = plan.formations[legIndex + 1];
    const lightIndex = plan.assignments[legIndex][drone];
    const endPosition = bezier(leg.paths.find((path) => path.drone === drone)!, 1);
    points.push({
      formationId: destination.id,
      formationName: destination.name,
      lightIndex,
      position: { x: endPosition.x, y: endPosition.y, z: endPosition.z },
      enteredAt: leg.end,
      leftAt: legIndex + 1 < plan.legs.length ? plan.legs[legIndex + 1].start : plan.total,
    });
  });
  return {
    drone,
    pinned: Object.values(plan.pins ?? {}).some((group) => group[drone] !== undefined),
    cumulativeRange: plan.droneRanges[drone],
    budget: plan.budgets?.[drone] ?? null,
    legRanges: plan.legLengths.map((row) => Math.round(row[drone] * 100) / 100),
    occupied: points,
  };
}

export function buildPlanPayload(plan: ShowPlan) {
  return {
    version: 2,
    units: "meters-seconds",
    count: plan.count,
    total: plan.total,
    minimumSeparationNote: "间距为采样检查结果，实际飞行需另行专业验证",
    assignments: plan.assignments,
    legs: plan.legs.map((leg) => ({
      from: leg.from,
      to: leg.to,
      start: leg.start,
      duration: leg.duration,
      end: leg.end,
      peakSpeed: leg.peakSpeed,
    })),
    droneTraces: Array.from({ length: plan.count }, (_, drone) => buildDroneTrace(plan, drone)),
  };
}

export function downloadPlan(plan: ShowPlan) {
  const blob = new Blob([JSON.stringify(buildPlanPayload(plan), null, 2)], {
    type: "application/json",
  });
  const href = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = href;
  link.download = "drone-show-plan.json";
  link.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
