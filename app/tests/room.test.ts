import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
async function open(room = crypto.randomUUID()) {
  const res = await SELF.fetch("https://game.test/ws/" + room, { headers: { Upgrade: "websocket" } });
  expect(res.status).toBe(101);
  const ws = res.webSocket!;
  ws.accept();
  const frames: any[] = [];
  ws.addEventListener("message", (event: MessageEvent) => {
    if (event.data === "__pong") return;
    try { frames.push(JSON.parse(String(event.data))); } catch {}
  });
  const next = async (pred: (f: any) => boolean) => {
    for (let i = 0; i < 200; i++) {
      const index = frames.findIndex(pred);
      if (index !== -1) return frames.splice(index, 1)[0];
      await scheduler.wait(10);
    }
    throw new Error("No matching protocol frame: " + JSON.stringify(frames));
  };
  return { ws, send: (msg: unknown) => ws.send(JSON.stringify(msg)), next };
}
describe("SHIFT HAPPENS room", () => {
  it("starts solo, rejects forged ticks, and keeps the timer on the server", async () => {
    const a = await open();
    a.send({ type: "join", playerId: "tester" });
    const ready = await a.next(f => f.type === "state");
    expect(ready.status).toBe("playing");
    expect(ready.view.phase).toBe("ready");
    expect(ready.meta.maxPlayers).toBe(1);
    a.send({ type: "action", action: { type: "start", level: 1 } });
    const start = await a.next(f => f.type === "state" && f.view.phase === "running");
    expect(start.view.jobs).toHaveLength(3);
    a.send({ type: "action", action: { type: "tick" } });
    expect((await a.next(f => f.type === "error")).error).toBe("invalid-action");
    const tick = await a.next(f => f.type === "state" && f.view.tick > 0);
    expect(tick.view.tick).toBeGreaterThan(0);
    a.send({ type: "action", action: { type: "pause" } });
    expect((await a.next(f => f.type === "state" && f.view.phase === "paused")).view.phase).toBe("paused");
    a.ws.close();
  });
  it("a spectator can watch but cannot dispatch or reset", async () => {
    const room = crypto.randomUUID();
    const a = await open(room); a.send({ type: "join", playerId: "owner" });
    await a.next(f => f.type === "state");
    const b = await open(room); b.send({ type: "join", playerId: "watcher" });
    const state = await b.next(f => f.type === "state");
    expect(state.view.canAct).toBe(false);
    b.send({ type: "action", action: { type: "start", level: 1 } });
    expect((await b.next(f => f.type === "error")).error).toBe("spectators cannot act");
    b.send({ type: "reset" });
    expect((await b.next(f => f.type === "error")).error).toBe("spectators cannot reset");
    a.ws.close(); b.ws.close();
  });
  it("isolates visitors in different rooms and restores the owner after reconnect", async () => {
    const room = crypto.randomUUID();
    const a = await open(room), b = await open();
    a.send({ type: "join", playerId: "alice" }); b.send({ type: "join", playerId: "bob" });
    expect((await a.next(f => f.type === "state")).seats).toEqual(["alice"]);
    expect((await b.next(f => f.type === "state")).seats).toEqual(["bob"]);
    a.send({ type: "action", action: { type: "start", level: 2 } });
    await a.next(f => f.type === "state" && f.view.phase === "running");
    a.send({ type: "action", action: { type: "pause" } });
    await a.next(f => f.type === "state" && f.view.phase === "paused");
    a.ws.close();
    const again = await open(room); again.send({ type: "join", playerId: "alice" });
    const restored = await again.next(f => f.type === "state");
    expect(restored.view.phase).toBe("paused"); expect(restored.view.level).toBe(2);
    expect(restored.view.canAct).toBe(true);
    again.ws.close(); b.ws.close();
  });
  it("refuses invalid protocol input", async () => {
    const a = await open();
    a.ws.send("not json");
    expect((await a.next(f => f.type === "error")).error).toBe("invalid json");
    a.send({ type: "action", action: { type: "start", level: 1 } });
    expect((await a.next(f => f.type === "error")).error).toBe("join first");
    a.ws.close();
  });
});
