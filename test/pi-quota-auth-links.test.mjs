import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, symlink, chmod, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const compiler = process.env.PASEO_PLUGIN_COMPILER;
assert.ok(compiler, "PASEO_PLUGIN_COMPILER must identify the installed host compiler");
const require = createRequire(compiler);
test("quota auth accepts managed links but rejects unsafe targets and broken links", async () => {
  const dir = await mkdtemp(join(tmpdir(), "quota-auth-links-"));
  try {
    const bundle = join(dir, "quota.mjs");
    await require("esbuild").build({
      entryPoints: [new URL("../server/pi-quota.ts", import.meta.url).pathname],
      outfile: bundle,
      bundle: true,
      platform: "node",
      format: "esm",
      packages: "external",
      alias: { "@getpaseo/plugin/shared": require.resolve("@getpaseo/plugin/shared") },
    });
    const { readQuotaAuthData } = await import(pathToFileURL(bundle));
    const target = join(dir, "private.json"),
      link = join(dir, "auth.json");
    await writeFile(
      target,
      JSON.stringify({
        openai: { type: "oauth", access: "test-openai", expires: Date.now() + 60000 },
        "openai-codex": { type: "oauth", access: "test-codex", expires: Date.now() + 60000 },
      }),
      { mode: 0o600 },
    );
    await symlink(target, join(dir, "managed"));
    await symlink(join(dir, "managed"), link);
    let auth = await readQuotaAuthData(dir);
    assert.deepEqual(Object.keys(auth), ["codexDefaultCredential"]);
    assert.equal(auth.codexDefaultCredential.access, "test-codex");
    await chmod(target, 0o644);
    auth = await readQuotaAuthData(dir);
    assert.equal(auth.codexDefaultCredential, undefined);
    await rm(target);
    assert.equal((await readQuotaAuthData(dir)).codexDefaultCredential, undefined);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
