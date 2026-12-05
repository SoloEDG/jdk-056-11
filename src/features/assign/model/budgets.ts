// 各机剩余航程（米）：模拟不同电量的机队，少数飞机电量明显更紧张
export function defaultBudgets(count: number): number[] {
  return Array.from({ length: count }, (_, drone) => {
    const factor = 0.92 + 0.16 * ((drone * 37) % 100) / 100;
    const lowBattery = drone === 7 || drone === 23;
    return Math.round((lowBattery ? 78 : 118) * factor * 10) / 10;
  });
}
