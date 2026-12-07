import { describe, expect, it, vi } from "vitest";
import { Reopener } from "./reopen";

describe("reopening an agent", () => {
  function reopener(reload: () => Promise<unknown>, wait = vi.fn(async (_ms: number) => {})) {
    const paseo = { agents: { ref: vi.fn(() => ({ reload })) } };
    const instance = new Reopener(wait);
    instance.attach(paseo as never);
    return { instance, paseo, wait };
  }

  it("reloads through the attached Paseo plugin connection", async () => {
    const reload = vi.fn(async () => ({ id: "a1" }));
    const { instance, paseo } = reopener(reload);

    expect(await instance.reopen("a1")).toEqual({ ok: true });
    expect(paseo.agents.ref).toHaveBeenCalledWith("a1");
    expect(reload).toHaveBeenCalledOnce();
  });

  it("retries when the old session times out closing, then succeeds", async () => {
    const reload = vi
      .fn()
      .mockRejectedValueOnce(new Error("Timed out closing previous session during refresh"))
      .mockResolvedValueOnce({ id: "a1" });
    const { instance, wait } = reopener(reload);

    expect(await instance.reopen("a1")).toEqual({ ok: true });
    expect(reload).toHaveBeenCalledTimes(2);
    expect(wait.mock.calls).toEqual([[3_000]]);
  });

  it("stops after the two close-timeout retries", async () => {
    const error = "Timed out closing previous session during refresh";
    const reload = vi.fn().mockRejectedValue(new Error(error));
    const { instance, wait } = reopener(reload);

    expect(await instance.reopen("a1")).toEqual({ ok: false, error, timedOut: false });
    expect(reload).toHaveBeenCalledTimes(3);
    expect(wait.mock.calls).toEqual([[3_000], [10_000]]);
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
