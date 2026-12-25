import { describe, expect, it } from "vitest";
import { run } from "./process";

const NODE = process.execPath;
const MIB = 1024 * 1024;

describe("run", () => {
  it("captures stdout, stderr and the exit code", async () => {
    const result = await run(
      NODE,
      ["-e", 'process.stdout.write("out\\n"); process.stderr.write("err\\n");'],
      {
        timeoutMs: 10_000,
      },
    );
    expect(result).toEqual({ code: 0, stdout: "out\n", stderr: "err\n", timedOut: false });
  });

  it("keeps multi-byte characters intact across chunk boundaries", async () => {
    const result = await run(NODE, ["-e", 'process.stdout.write("€".repeat(100000))'], {
      timeoutMs: 10_000,
    });
    expect(result.code).toBe(0);
    expect(result.stdout).toBe("€".repeat(100000));
  });

  it("caps output past 1 MiB and reports the limit first", async () => {
    const result = await run(
      NODE,
      ["-e", 'process.stdout.write("x".repeat(2 * 1024 * 1024)); process.stderr.write("late\\n");'],
      { timeoutMs: 10_000 },
    );
    expect(result.code).toBeNull();
    expect(result.timedOut).toBe(false);
    expect(result.stderr.split("\n")[0]).toBe("Command output exceeded the 1 MiB limit.");
    expect(Buffer.byteLength(result.stdout, "utf8")).toBeLessThanOrEqual(MIB);
    expect(Buffer.byteLength(result.stdout, "utf8")).toBeGreaterThan(MIB - 8);
  });
});
