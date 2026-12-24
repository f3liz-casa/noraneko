// SPDX-License-Identifier: MPL-2.0
// 台本を一つ、この窓で演じる。

import { along, type Point, travelMs, typingMs } from "./ops/motion.ts";
import { parseKey, problems, type Script, type Step, type Target } from "./ops/script.ts";
import * as input from "./io/input.ts";
import * as scene from "./io/scene.ts";
import { createStage } from "./ui/stage.ts";

export type Ending = "done" | "stopped";
const STOP = Symbol("stop");

let running: (() => void) | null = null;

/** いまの実演を止める。後始末のあと、play の返事が "stopped" で返る */
export const stop = (): void => running?.();

/** 演じる。人が触ったら "stopped"。台本がおかしい、指す先が見えないときは、片づけてから投げる */
export async function play(script: Script): Promise<Ending> {
  const wrong = problems(script);
  if (wrong.length) throw new Error(`台本が読めない: ${wrong.join(" / ")}`);
  if (running) throw new Error("もう実演中");
  if (script.freshWindow) return playInFreshWindow(script);

  let stopped = false;
  let wake: () => void = () => {};
  running = () => {
    stopped = true;
    wake();
  };
  const sleep = async (ms: number) => {
    if (!stopped) {
      await new Promise<void>((r) => {
        const id = setTimeout(r, ms);
        wake = () => { clearTimeout(id); r(); };
      });
    }
    if (stopped) throw STOP;
  };

  const putBack = scene.remember();
  const stage = createStage({ x: innerWidth / 2, y: innerHeight / 2 });
  const quiet = input.onHuman(stop);
  window.addEventListener("unload", stop, { once: true });

  const until = async (target: Target, limit = 8000) => {
    if (typeof target === "object" && "x" in target) return;
    for (const end = performance.now() + limit; !scene.find(target);) {
      if (performance.now() > end) throw new Error(`見えてこない: ${JSON.stringify(target)}`);
      await sleep(60);
    }
  };

  const moveTo = async (target: Target, ms?: number) => {
    await until(target, 2000);
    const from = stage.at;
    let to: Point = scene.pointOf(target);
    const total = matchMedia("(prefers-reduced-motion: reduce)")!.matches ? 0 : ms ?? travelMs(from, to);
    const began = performance.now();
    for (let t = 0; t < 1;) {
      await sleep(total ? 8 : 0);
      t = total ? Math.min(1, (performance.now() - began) / total) : 1;
      if (t === 1) to = scene.pointOf(target); // 途中で動いていたら、最後に合わせる
      const p = along(from, to, t);
      stage.moveTo(p);
      input.hover(p);
    }
  };

  const act: { [K in Step["do"]]: (s: Extract<Step, { do: K }>) => Promise<void> | void } = {
    move: (s) => moveTo(s.to, s.ms),
    async click({ to, button = 0, count = 1 }) {
      if (to) await moveTo(to);
      await sleep(140);
      if (button !== 2 || scene.openPopups().length) scene.closePopupsAwayFrom(stage.at);
      stage.press(true);
      stage.ripple();
      try {
        for (let n = 1; n <= count; n++) {
          input.press(stage.at, button, n);
          await sleep(80);
          input.release(stage.at, button, n);
        }
      } finally {
        stage.press(false);
      }
      await sleep(260);
    },
    async type({ text }) {
      for (const [i, char] of [...text].entries()) {
        input.key({ key: char, modifiers: [] });
        await sleep(typingMs(char, i));
      }
    },
    async key({ key }) {
      const mac = Services.appinfo.OS === "Darwin";
      stage.keys(key.replace("Accel", mac ? "⌘" : "Ctrl").replaceAll("+", " + "));
      await sleep(350);
      input.key(parseKey(key)!);
      await sleep(550);
      stage.keys("");
    },
    wait: ({ ms }) => sleep(ms),
    until: ({ see }) => until(see),
    caption: ({ text }) => stage.caption(text),
  };

  try {
    for (const [i, step] of script.steps.entries()) {
      try {
        await sleep(0);
        await (act[step.do] as (s: Step) => Promise<void> | void)(step);
      } catch (e) {
        if (e === STOP) throw e;
        throw new Error(`${i + 1} 番目(${step.do}): ${(e as Error).message}`);
      }
    }
    return "done";
  } catch (e) {
    if (e === STOP) return "stopped";
    throw e;
  } finally {
    window.removeEventListener("unload", stop);
    quiet();
    if (!window.closed) {
      input.letGo();
      putBack();
    }
    stage.remove();
    running = null;
  }
}

async function playInFreshWindow(script: Script): Promise<Ending> {
  running = () => {};
  try {
    const { window: w, close } = await scene.freshWindow();
    running = () => w.noraneko.demo.stop();
    try {
      if (script.tabs?.length) await scene.setOut(w, script.tabs);
      return await w.noraneko.demo.play({ steps: script.steps });
    } finally {
      await close();
    }
  } finally {
    running = null;
  }
}
