import type { PluginHookContext } from "@getpaseo/plugin/server";

type PaseoApi = PluginHookContext["paseo"];
type ReopenResult = { ok: true } | { ok: false; error: string; timedOut: false };

/** Reopens an agent's provider session so it picks up a new account. */
export class Reopener {
  private paseo: PaseoApi | null = null;

  constructor(
    private readonly wait: (ms: number) => Promise<void> = (ms) =>
      new Promise((resolve) => setTimeout(resolve, ms)),
  ) {}

  attach(paseo: PaseoApi): void {
    this.paseo = paseo;
  }

  async reopen(agentId: string): Promise<ReopenResult> {
    if (!this.paseo) {
      return { ok: false, error: "The Paseo plugin connection is not available.", timedOut: false };
    }
    let result = await this.reload(agentId);
    for (const delay of [3_000, 10_000]) {
      if (result.ok || !/Timed out closing previous session/i.test(result.error)) break;
      await this.wait(delay);
      result = await this.reload(agentId);
    }
    return result;
  }

  private async reload(agentId: string): Promise<ReopenResult> {
    try {
      const snapshot = await this.paseo!.agents.ref(agentId).reload();
      return snapshot
        ? { ok: true }
        : { ok: false, error: "Paseo could not reload the agent.", timedOut: false };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        timedOut: false,
      };
    }
  }
}
