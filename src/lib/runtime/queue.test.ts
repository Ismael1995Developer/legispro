import { describe, expect, it } from "vitest";
import { createQueue } from "./queue";

describe("createQueue — limite de concorrência", () => {
  it("nunca roda mais tarefas simultâneas do que o `concurrency` configurado", async () => {
    const queue = createQueue({ concurrency: 2 });
    let running = 0;
    let maxObserved = 0;

    const task = () =>
      new Promise<void>((resolve) => {
        running++;
        maxObserved = Math.max(maxObserved, running);
        setTimeout(() => {
          running--;
          resolve();
        }, 20);
      });

    await Promise.all([
      queue.add(task),
      queue.add(task),
      queue.add(task),
      queue.add(task),
      queue.add(task),
    ]);

    expect(maxObserved).toBeLessThanOrEqual(2);
  });

  it("propaga o resultado de cada tarefa para quem chamou add()", async () => {
    const queue = createQueue({ concurrency: 1 });
    const result = await queue.add(() => Promise.resolve(42));
    expect(result).toBe(42);
  });

  it("propaga rejeição — a fila não engole erro de uma tarefa", async () => {
    const queue = createQueue({ concurrency: 1 });
    await expect(
      queue.add(() => Promise.reject(new Error("falhou"))),
    ).rejects.toThrow("falhou");
  });
});

describe("createQueue — timeout", () => {
  it("rejeita uma tarefa que ultrapassa o timeout configurado", async () => {
    const queue = createQueue({ concurrency: 1, timeoutMs: 10 });
    await expect(
      queue.add(() => new Promise((resolve) => setTimeout(resolve, 100))),
    ).rejects.toThrow();
  });

  it("sem timeout configurado, uma tarefa longa não é interrompida", async () => {
    const queue = createQueue({ concurrency: 1 });
    const result = await queue.add(
      () => new Promise((resolve) => setTimeout(() => resolve("ok"), 30)),
    );
    expect(result).toBe("ok");
  });
});
