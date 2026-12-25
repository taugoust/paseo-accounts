import { describe, expect, it, vi } from "vitest";
import { Reopener } from "./reopen";

describe("reopening an agent", () => {
  function reopener(reload: () => Promise<unknown>, wait = vi.fn(async (_ms: number) => {})) {
    const paseo = { agents: { ref: vi.fn(() => ({ reload })) } };
    const instance = new Reopener(wait);
    instance.attach(paseo as never);
    return { instance, paseo };
  }

  it("reloads through the attached Paseo plugin connection", async () => {
    const reload = vi.fn(async () => ({ id: "a1" }));
    const { instance, paseo } = reopener(reload);

    expect(await instance.reopen("a1")).toEqual({ ok: true });
    expect(paseo.agents.ref).toHaveBeenCalledWith("a1");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("reports a null reload result as a failure", async () => {
    const { instance } = reopener(async () => null);

    expect(await instance.reopen("a1")).toEqual({
      ok: false,
      error: "Paseo could not reload the agent.",
      timedOut: false,
    });
  });

  it("reports a rejected reload as a failure", async () => {
    const { instance } = reopener(async () => {
      throw new Error("reload rejected");
    });

    expect(await instance.reopen("a1")).toEqual({
      ok: false,
      error: "reload rejected",
      timedOut: false,
    });
  });

  it("reports when no Paseo connection has been attached", async () => {
    expect(await new Reopener().reopen("a1")).toEqual({
      ok: false,
      error: "The Paseo plugin connection is not available.",
      timedOut: false,
    });
  });
});
