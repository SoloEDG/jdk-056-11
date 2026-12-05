import { useEffect, useMemo, useState } from "react";
import type { Assignments, Formation, Pins } from "../shared/document";
import { FormationPanel, initialFormations, shapePoints } from "../features/formations";
import { PathPanel } from "../features/paths";
import { makePlan, TimelinePanel } from "../features/timeline";
import { checkPlan, SafetyPanel } from "../features/safety";
import { PreviewPanel, ShowCanvas } from "../features/preview";
import { AssignPanel, defaultBudgets, solveAssignments } from "../features/assign";

const DRONE_COUNT = 40;
const identityAssignments = (count: number, legs: number): Assignments =>
  Array.from({ length: legs }, () => Array.from({ length: count }, (_, drone) => drone));

export function Workspace() {
  const [formations, setFormations] = useState(initialFormations);
  const [active, setActive] = useState("heart");
  const [lift, setLift] = useState(5);
  const [bend, setBend] = useState(5);
  const [minimum, setMinimum] = useState(0.9);
  const [maxSpeed, setMaxSpeed] = useState(5);
  const [time, setTime] = useState(0);
  const [running, setRunning] = useState(false);
  const [top, setTop] = useState(false);
  const [trails, setTrails] = useState(true);
  const [pins, setPins] = useState<Pins>({ 1: { 3: 3, 11: 11 } });
  const [budgets, setBudgets] = useState<number[]>(() => defaultBudgets(DRONE_COUNT));
  const [confirmed, setConfirmed] = useState<Assignments | null>(null);
  const [selectedKey, setSelectedKey] = useState("baseline");

  const baseline = useMemo(
    () => identityAssignments(DRONE_COUNT, formations.length - 1),
    [formations.length],
  );
  const solverInput = useMemo(
    () => ({
      formationPoints: formations.map((formation) => shapePoints(formation, DRONE_COUNT)),
      lift,
      bend,
      minimum,
      budgets,
      pins,
      baseline,
      confirmed,
    }),
    [formations, lift, bend, minimum, budgets, pins, baseline, confirmed],
  );
  const candidates = useMemo(() => solveAssignments(solverInput), [solverInput]);

  // 当前编辑中的候选；确认后该候选即成为演出方案
  const selected =
    candidates.find((candidate) => candidate.key === selectedKey) ?? candidates[0];
  const preferCandidateKey = () =>
    candidates.find((candidate) => candidate.feasible && candidate.kind !== "confirmed")?.key ??
    candidates[0].key;

  const plan = useMemo(
    () => makePlan(formations, DRONE_COUNT, maxSpeed, lift, bend, selected.assignments, budgets, pins),
    [formations, maxSpeed, lift, bend, selected, budgets, pins],
  );
  const conflicts = useMemo(() => checkPlan(plan, minimum), [plan, minimum]);

  useEffect(() => {
    if (!running) return;
    const timer = setInterval(() => setTime((value) => value + 0.08), 80);
    return () => clearInterval(timer);
  }, [running]);
  useEffect(() => {
    if (time >= plan.total) {
      setTime(plan.total);
      setRunning(false);
    }
  }, [time, plan.total]);

  function update(formation: Formation) {
    setRunning(false);
    setFormations((previous) =>
      previous.map((item) => (item.id === formation.id ? formation : item)),
    );
  }
  function seek(value: number) {
    setRunning(false);
    setTime(value);
  }
  function togglePin(formationIndex: number, drone: number) {
    setPins((previous) => {
      const next: Pins = JSON.parse(JSON.stringify(previous));
      const group = { ...(next[formationIndex] ?? {}) };
      if (group[drone] !== undefined) delete group[drone];
      else group[drone] = drone;
      next[formationIndex] = group;
      return next;
    });
    setSelectedKey(preferCandidateKey());
  }
  function setBudget(drone: number, value: number) {
    setBudgets((previous) => previous.map((item, index) => (index === drone ? value : item)));
  }
  function confirmCandidate() {
    if (!selected.feasible) return;
    setConfirmed(selected.assignments.map((row) => [...row]));
    setSelectedKey("confirmed");
    setRunning(false);
    setTime(0);
  }
  function resetAll() {
    setConfirmed(null);
    setPins({});
    setSelectedKey("baseline");
    setTime(0);
    setRunning(false);
  }

  return (
    <div className="drone-app">
      <header>
        <div>
          <span className="eyebrow">SKY CHOREOGRAPHY</span>
          <h1>
            星序 <span>无人机夜空编队设计器</span>
          </h1>
        </div>
        <span className="mono">{DRONE_COUNT} AIRCRAFT / 3D</span>
      </header>
      <main className="drone-layout">
        <aside>
          <FormationPanel
            formations={formations}
            active={active}
            select={setActive}
            update={update}
          />
          <PathPanel
            lift={lift}
            bend={bend}
            update={(nextLift, nextBend) => {
              setLift(nextLift);
              setBend(nextBend);
              setRunning(false);
            }}
          />
          <AssignPanel
            formations={formations}
            count={DRONE_COUNT}
            candidates={candidates}
            selectedKey={selected.key}
            confirmedKey={confirmed ? "confirmed" : null}
            select={setSelectedKey}
            confirm={confirmCandidate}
            pins={pins}
            togglePin={togglePin}
            budgets={budgets}
            setBudget={setBudget}
            reset={resetAll}
          />
        </aside>
        <div className="show-center">
          <PreviewPanel
            plan={plan}
            top={top}
            setTop={setTop}
            trails={trails}
            setTrails={setTrails}
            dirty={confirmed !== null && selected.key !== "confirmed"}
          />
          <ShowCanvas plan={plan} time={time} top={top} trails={trails} pins={pins} />
          <TimelinePanel
            plan={plan}
            time={time}
            seek={seek}
            running={running}
            toggle={() => {
              if (time >= plan.total) setTime(0);
              setRunning((value) => !value);
            }}
            active={active}
            update={update}
          />
        </div>
        <aside>
          <SafetyPanel
            plan={plan}
            conflicts={conflicts}
            minimum={minimum}
            maxSpeed={maxSpeed}
            seek={seek}
            limits={(nextMinimum, nextSpeed) => {
              setMinimum(nextMinimum);
              setMaxSpeed(nextSpeed);
              setRunning(false);
            }}
          />
        </aside>
      </main>
    </div>
  );
}
