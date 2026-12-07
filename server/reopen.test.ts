import { describe, expect, it, vi } from "vitest";
import { Reopener } from "./reopen";

describe("reopening an agent", () => {
  it("reloads through the attached Paseo plugin connection", async () => {
    const reload = vi.fn(async () => ({ id: "a1" }));
    const paseo = { agents: { ref: vi.fn(() => ({ reload })) } };
    const reopener = new Reopener();

    reopener.attach(paseo as never);

    expect(await reopener.reopen("a1")).toEqual({ ok: true });
    expect(paseo.agents.ref).toHaveBeenCalledWith("a1");
    expect(reload).toHaveBeenCalledOnce();
  });
});
