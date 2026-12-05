import type { FlightPath, Vec3 } from "../../../shared/document";
export function buildPath(
  drone: number,
  start: Vec3,
  end: Vec3,
  lift: number,
  bend: number,
): FlightPath {
  const side = drone % 2 ? 1 : -1;
  return {
    drone,
    points: [
      start,
      {
        x: start.x + (end.x - start.x) / 3,
        y: start.y + side * bend,
        z: start.z + (end.z - start.z) / 3 + lift,
      },
      {
        x: start.x + ((end.x - start.x) * 2) / 3,
        y: end.y + side * bend,
        z: start.z + ((end.z - start.z) * 2) / 3 + lift,
      },
      end,
    ],
  };
}
export function makePaths(from: Vec3[], to: Vec3[], lift: number, bend: number): FlightPath[] {
  return from.map((start, drone) => buildPath(drone, start, to[drone], lift, bend));
}
