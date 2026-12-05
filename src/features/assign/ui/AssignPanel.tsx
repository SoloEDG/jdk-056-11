import type { Pins } from "../../../shared/document";
import type { Candidate } from "../model/types";
function pinLabel(pins: Pins, formationIndex: number, drone: number): number | null {
  return pins[formationIndex]?.[drone] ?? null;
}
export function AssignPanel({
  formations,
  count,
  candidates,
  selectedKey,
  confirmedKey,
  select,
  confirm,
  pins,
  togglePin,
  budgets,
  setBudget,
  reset,
}: {
  formations: { id: string; name: string }[];
  count: number;
  candidates: Candidate[];
  selectedKey: string;
  confirmedKey: string | null;
  select: (key: string) => void;
  confirm: () => void;
  pins: Pins;
  togglePin: (formationIndex: number, drone: number) => void;
  budgets: number[];
  setBudget: (drone: number, value: number) => void;
  reset: () => void;
}) {
  const selected = candidates.find((candidate) => candidate.key === selectedKey) ?? candidates[0];
  const anyFeasible = candidates.some((candidate) => candidate.feasible);
  const rows = Array.from({ length: count }, (_, drone) => drone).sort(
    (a, b) => Math.abs(selected.deltas[b]) - Math.abs(selected.deltas[a]),
  );
  return (
    <section className="assign-panel">
      <h2>
        整场身份分配
        <span className={anyFeasible ? "success" : "warning"}>
          {anyFeasible ? "存在可行方案" : "无满足全部约束的方案"}
        </span>
      </h2>

      <div className="candidate-list">
        {candidates.map((candidate) => (
          <button
            key={candidate.key}
            aria-pressed={candidate.key === selectedKey}
            className="candidate-card"
            onClick={() => select(candidate.key)}
          >
            <div className="candidate-head">
              <strong>{candidate.title}</strong>
              {confirmedKey === candidate.key && <span className="badge">已确认</span>}
            </div>
            <span className={candidate.feasible ? "success mono" : "warning mono"}>
              {candidate.feasible ? "可行" : "存在冲突"} · 总航程{" "}
              {candidate.totals.reduce((sum, value) => sum + value, 0).toFixed(0)} m
            </span>
            <span className="mono muted">
              最小间距 {candidate.clearance.minimum.toFixed(2)} m · 航程超限{" "}
              {candidate.budgetBreaches.length} 架
            </span>
          </button>
        ))}
      </div>

      {!selected.feasible && (
        <div className="conflict-box" role="alert">
          <strong>冲突提示</strong>
          {selected.budgetBreaches.slice(0, 4).map((item) => (
            <p key={"b" + item.drone}>
              #{item.drone + 1} 累计 {item.used.toFixed(1)} m，超出剩余航程 {item.budget.toFixed(1)} m
            </p>
          ))}
          {!selected.clearance.ok && !selected.geometricOnly && selected.clearance.worst && (
            <p>
              第 {selected.clearance.worst.leg + 1} 段 #{selected.clearance.worst.first + 1} / #
              {selected.clearance.worst.second + 1} 间距仅{" "}
              {selected.clearance.worst.distance.toFixed(2)} m，低于安全间距
            </p>
          )}
        </div>
      )}
      {selected.geometricOnly && (
        <div className="conflict-box geometry" role="status">
          <strong>几何下限提示</strong>
          <p>
            末两段在所有满足钉住约束的身份重排下，间距最高只能达到{" "}
            {selected.geometryBound.toFixed(2)} m，低于当前安全间距要求；
            该限制来自编队灯点几何与转场曲线形状，身份分配无法突破，
            请放宽安全间距、增大编队尺度或减小交错侧移。其余航程约束均已满足。
          </p>
        </div>
      )}

      <div className="actions">
        <button className="primary" disabled={!selected.feasible} onClick={confirm}>
          确认并应用该分配
        </button>
        <button onClick={reset}>恢复原方案</button>
      </div>

      <h3>钉住特殊颜色飞机</h3>
      <p className="hint">点亮图钉后，该机会固定占据该编队的同编号灯点，求解与逐段重排都不会改变它。</p>
      <div className="pin-grid">
        {formations.slice(1).map((formation, formationIndex) => (
          <div key={formation.id} className="pin-column">
            <span>{formation.name.split(" · ")[0]}</span>
            <div className="pin-buttons">
              {Array.from({ length: count }, (_, drone) => {
                const pinned = pinLabel(pins, formationIndex + 1, drone) !== null;
                return (
                  <button
                    key={drone}
                    aria-label={`${formation.name} 钉住 ${drone + 1} 号机`}
                    aria-pressed={pinned}
                    className={pinned ? "pin pinned" : "pin"}
                    onClick={() => togglePin(formationIndex + 1, drone)}
                  >
                    {drone + 1}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      <h3>各机累计航程与变化</h3>
      <div className="range-table">
        <table>
          <thead>
            <tr>
              <th>飞机</th>
              <th>累计航程</th>
              <th>较原方案</th>
              <th>剩余航程</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((drone) => {
              const breach = selected.totals[drone] > budgets[drone];
              return (
                <tr key={drone} className={breach ? "row-breach" : ""}>
                  <td className="mono">#{drone + 1}</td>
                  <td className="mono">{selected.totals[drone].toFixed(1)} m</td>
                  <td className={"mono " + (selected.deltas[drone] >= 0 ? "warning" : "success")}>
                    {selected.deltas[drone] >= 0 ? "+" : ""}
                    {selected.deltas[drone].toFixed(1)}
                  </td>
                  <td>
                    <input
                      aria-label={`${drone + 1} 号机剩余航程`}
                      type="number"
                      value={budgets[drone]}
                      onChange={(event) => setBudget(drone, +event.target.value)}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
