export type Vec3 = { x: number; y: number; z: number };
export type ShapeKind = "ring" | "heart" | "wave" | "star";
export type Formation = {
  id: string;
  name: string;
  kind: ShapeKind;
  center: Vec3;
  scale: number;
  hold: number;
  duration: number;
};
export type FlightPath = { drone: number; points: [Vec3, Vec3, Vec3, Vec3] };
// assignments[leg][drone] = 该转场段结束后该机占据的目标编队灯点编号
export type Assignments = number[][];
// pins[formationIndex][drone] = 被钉住的灯点编号（formationIndex 从 1 开始）
export type Pins = Record<number, Record<number, number>>;
export type Leg = {
  from: string;
  to: string;
  start: number;
  duration: number;
  end: number;
  paths: FlightPath[];
  peakSpeed: number;
};
export type ShowPlan = {
  formations: Formation[];
  legs: Leg[];
  total: number;
  count: number;
  assignments: Assignments;
  legLengths: number[][];
  droneRanges: number[];
  budgets?: number[];
  pins?: Pins;
};
export type Conflict = {
  first: number;
  second: number;
  time: number;
  distance: number;
  leg: number;
};
