export function PathPanel({
  lift,
  bend,
  update,
}: {
  lift: number;
  bend: number;
  update: (lift: number, bend: number) => void;
}) {
  return (
    <section>
      <h2>飞行路径</h2>
      <label>
        过渡抬升 <output>{lift} m</output>
        <input
          aria-label="过渡抬升"
          type="range"
          min="0"
          max="20"
          value={lift}
          onChange={(event) => update(+event.target.value, bend)}
        />
      </label>
      <label>
        交错侧移 <output>{bend} m</output>
        <input
          aria-label="交错侧移"
          type="range"
          min="0"
          max="16"
          value={bend}
          onChange={(event) => update(lift, +event.target.value)}
        />
      </label>
      <p>曲线与抵达时间随图形与整场身份分配重算；钉住的飞机始终保持其指定灯点。</p>
    </section>
  );
}
