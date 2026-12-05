import type { Assignments, Formation, ShowPlan } from "../../../shared/document";
import { shapePoints } from "../../formations";
import { bezierLength, bezierSpeed } from "../../paths";
import { legPaths } from "../../assign/lib/metrics";
export function makePlan(
  formations: Formation[],
  count: number,
  maxSpeed: number,
  lift: number,
  bend: number,
  assignments?: Assignments,
  budgets?: number[],
  pins?: ShowPlan["pins"],
): ShowPlan {
  const points = formations.map((formation) => shapePoints(formation, count));
  const legsCount = formations.length - 1;
  const identity: Assignments = Array.from(
    { length: legsCount },
    () => Array.from({ length: count }, (_, drone) => drone),
  );
  const chosen = assignments ?? identity;
  let time = formations[0].hold;
  const legLengths: number[][] = [];
  const legs = formations.slice(1).map((destination, index) => {
    const source = formations[index];
    const paths = legPaths(points, index, chosen, lift, bend);
    legLengths.push(paths.map((path) => bezierLength(path)));
    const peakParametric = Math.max(
      ...paths.flatMap((path) =>
        Array.from({ length: 65 }, (_, sample) => bezierSpeed(path, sample / 64)),
      ),
    );
    const duration = Math.max(
      destination.duration,
      Math.ceil((peakParametric / maxSpeed) * 10) / 10,
    );
    const leg = {
      from: source.id,
      to: destination.id,
      start: time,
      duration,
      end: time + duration,
      paths,
      peakSpeed: peakParametric / duration,
    };
    time = leg.end + destination.hold;
    return leg;
  });
  const droneRanges = Array.from({ length: count }, (_, drone) =>
    legLengths.reduce((sum, row) => sum + row[drone], 0),
  );
  return {
    formations,
    legs,
    total: time,
    count,
    assignments: chosen,
    legLengths,
    droneRanges,
    budgets,
    pins,
  };
}
