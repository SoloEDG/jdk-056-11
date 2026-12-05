import { JSDOM } from "jsdom";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import * as React from "react";
import { Workspace } from "../src/app/Workspace";

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: "http://localhost/",
});
const g = globalThis as Record<string, unknown>;
g.window = dom.window;
g.document = dom.window.document;
Object.defineProperty(g, "navigator", { value: dom.window.navigator, configurable: true });
g.HTMLElement = dom.window.HTMLElement;
g.Element = dom.window.Element;
g.Node = dom.window.Node;
g.Event = dom.window.Event;
g.requestAnimationFrame = (cb: FrameRequestCallback) =>
  setTimeout(() => cb(0), 0) as unknown as number;
g.cancelAnimationFrame = (id: number) => clearTimeout(id);

const mockGradient = { addColorStop() {} };
const mockCtx = new Proxy(
  {},
  { get: () => (..._args: unknown[]) => mockGradient },
);
dom.window.HTMLCanvasElement.prototype.getContext = (() => mockCtx) as never;
dom.window.URL.createObjectURL = () => "blob:mock";
dom.window.URL.revokeObjectURL = () => {};
dom.window.HTMLAnchorElement.prototype.click = () => {};

const root = createRoot(dom.window.document.getElementById("root")!);
flushSync(() => root.render(React.createElement(Workspace)));
const tick = () => new Promise((resolve) => setTimeout(resolve, 20));
const doc = dom.window.document;
const text = () => doc.body.textContent ?? "";
const assert = (condition: boolean, message: string) => {
  if (!condition) throw new Error("SMOKE FAIL: " + message);
};
const findButton = (label: string) =>
  Array.from(doc.querySelectorAll("button")).find((el) => el.textContent === label) as
    | HTMLButtonElement
    | undefined;

async function main() {
  assert(text().includes("整场身份分配"), "分配面板未渲染");
  const cards = doc.querySelectorAll(".candidate-card");
  assert(cards.length >= 3, `候选方案数量不足: ${cards.length}`);
  assert(doc.querySelectorAll(".range-table tbody tr").length === 40, "航程表应为 40 架");
  assert(doc.querySelectorAll(".pin-buttons .pin").length === 40 * 3, "钉住按钮数量错误");

  // 切换候选（React 自行处理事件，不再外部 flushSync）
  (cards[1] as HTMLElement).click();
  await tick();
  assert(
    doc.querySelectorAll(".candidate-card[aria-pressed='true']").length === 1,
    "候选单选状态错误",
  );

  // 钉住一架飞机
  const firstPin = doc.querySelector(".pin-buttons .pin") as HTMLElement;
  firstPin.click();
  await tick();
  assert(firstPin.getAttribute("aria-pressed") === "true", "钉住切换失败");

  // 选中可行方案并确认
  const feasibleCard = Array.from(doc.querySelectorAll(".candidate-card")).find((el) =>
    (el.textContent ?? "").includes("可行"),
  ) as HTMLElement;
  feasibleCard.click();
  await tick();
  const confirmBtn = findButton("确认并应用该分配")!;
  assert(!confirmBtn.disabled, "可行方案的确认按钮不应禁用");
  confirmBtn.click();
  await tick();
  assert(text().includes("已确认"), "确认徽标未出现");

  // 下载不抛错
  (Array.from(doc.querySelectorAll("button")).find((el) =>
    (el.textContent ?? "").includes("下载编排"),
  ) as HTMLElement).click();
  await tick();

  // 逐架把剩余航程压到极低，React 在事件内自行批量更新
  const budgetInputs = doc.querySelectorAll(".range-table input") as NodeListOf<HTMLInputElement>;
  budgetInputs.forEach((input) => {
    const setter = Object.getOwnPropertyDescriptor(
      dom.window.HTMLInputElement.prototype,
      "value",
    )!.set!;
    setter.call(input, "1");
    input.dispatchEvent(new dom.window.Event("input", { bubbles: true }));
  });
  await tick();
  const values = Array.from(
    doc.querySelectorAll(".range-table input") as NodeListOf<HTMLInputElement>,
  ).map((i) => i.value);
  assert(values.every((v) => v === "1"), "预算输入未全部生效: " + values.slice(0, 3));

  // 选中原方案候选：预算全面收紧后它必然出现航程超限冲突
  const baselineCard = Array.from(doc.querySelectorAll(".candidate-card")).find((el) =>
    (el.textContent ?? "").includes("原方案"),
  ) as HTMLElement;
  baselineCard.click();
  await tick();
  assert(text().includes("冲突提示"), "预算冲突未提示");
  assert(text().includes("超出剩余航程"), "未列出具体超限飞机");

  // 恢复原方案，确认态应清空
  findButton("恢复原方案")!.click();
  await tick();
  assert(!text().includes("已确认"), "恢复后仍保留确认徽标");

  console.log("SMOKE OK: render", cards.length, "candidates, pin, confirm, download, conflict, reset");
  root.unmount();
}
main().catch((error) => {
  console.error(error);
  process.exit(1);
});
