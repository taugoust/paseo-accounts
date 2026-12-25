import assert from "node:assert/strict";
import test, { after } from "node:test";
import { createRequire, stripTypeScriptTypes } from "node:module";
import { readFile, cp, mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const compilerPath = process.env.PASEO_PLUGIN_COMPILER;
assert.ok(compilerPath, "PASEO_PLUGIN_COMPILER must identify the installed host compiler");
const require = createRequire(resolve(compilerPath));
const { compilePlugin } = await import(pathToFileURL(resolve(compilerPath)));
const jsx = (type, props) => ({ type, props: props ?? {} });
let slots = [],
  cursor = 0;
const hooks = {
  useState(initial) {
    const i = cursor++;
    if (!(i in slots)) slots[i] = typeof initial === "function" ? initial() : initial;
    return [
      slots[i],
      (value) => {
        slots[i] = typeof value === "function" ? value(slots[i]) : value;
      },
    ];
  },
  useRef(initial) {
    const [value] = hooks.useState(() => ({ current: initial }));
    return value;
  },
  useMemo: (fn) => fn(),
  useCallback: (fn) => fn,
  useEffect() {},
  useSyncExternalStore: (_subscribe, snapshot) => snapshot(),
};
const Modal = Object.assign("Modal", { Content: "ModalContent" });
const load = (name) => {
  if (name === "react") return hooks;
  if (name === "react/jsx-runtime") return { jsx, jsxs: jsx, Fragment: "Fragment" };
  if (name === "react-native")
    return Object.fromEntries(
      ["View", "Text", "Pressable", "ActivityIndicator", "ScrollView"].map((n) => [n, n]),
    );
  if (name === "@getpaseo/plugin/client/react-native")
    return {
      Icon: "Icon",
      Modal,
      TextInput: "TextInput",
      useToast: () => ({ show() {} }),
      copyText: async () => {},
    };
  if (name === "@getpaseo/plugin/client/ui")
    return Object.fromEntries(
      [
        "SettingsSection",
        "SettingsGroup",
        "SettingsCard",
        "SettingsRow",
        "SettingsAction",
        "SettingsSwitch",
        "SettingsSelect",
        "SettingsInput",
        "SidebarRow",
      ].map((n) => [n, n]),
    );
  if (name === "@getpaseo/plugin")
    return { defineRpc: (value) => value, defineSettings: (value) => value };
  if (name === "@getpaseo/plugin/client")
    return {
      useHosts: () => [{ serverId: "fixture", status: "online" }],
      useRpc: () => async () => {
        throw Error("No remote action is authorized in presentation tests");
      },
    };
  return require(name);
};
// Real compiler boundaries are relative to index.client.tsx, not a nested module.
// Copy unmodified production modules and use a root-only export entry for each view.
const fixtureRoot = await mkdtemp(join(tmpdir(), "accounts-native-presentation-"));
after(() => rm(fixtureRoot, { recursive: true, force: true }));
for (const directory of ["client", "shared"])
  await cp(
    fileURLToPath(new URL(`../${directory}`, import.meta.url)),
    join(fixtureRoot, directory),
    { recursive: true },
  );
async function compile(relative) {
  await writeFile(
    join(fixtureRoot, "index.client.tsx"),
    `export * from '${relative.replace("../", "./")}';\n`,
  );
  const { clientBundle } = await compilePlugin({ client: join(fixtureRoot, "index.client.tsx") });
  return (0, eval)(clientBundle)(load);
}
const addAccount = await compile("../client/add-account.tsx");
const pills = await compile("../client/pills.ts");
const sampleSource = stripTypeScriptTypes(
  await readFile(new URL("../preview/sample.ts", import.meta.url), "utf8"),
  { mode: "transform" },
);
const { sample } = await import(
  `data:text/javascript;base64,${Buffer.from(sampleSource).toString("base64")}`
);
const nodes = (value) =>
  Array.isArray(value)
    ? value.flatMap(nodes)
    : !value || typeof value !== "object"
      ? []
      : typeof value.type === "function"
        ? nodes(value.type(value.props))
        : [value, ...nodes(value.props.children)];
const text = (value) =>
  nodes(value)
    .filter((n) => n.type === "Text")
    .map((n) =>
      [n.props.children]
        .flat(Infinity)
        .filter((v) => typeof v === "string" || typeof v === "number")
        .join(""),
    )
    .join(" ");
function render(Component, props, reset = true) {
  if (reset) slots = [];
  cursor = 0;
  return Component(props);
}
const palettes = [
  {
    foreground: "#eeeeee",
    foregroundMuted: "#999999",
    surface0: "#151619",
    surface1: "#1d1e22",
    surface2: "#28292d",
    border: "#333438",
    statusDanger: "#ef8888",
    statusWarning: "#e7b35c",
    statusSuccess: "#68b981",
    accent: "#5caaf6",
    accentForeground: "#111111",
  },
];
const snapshot = { state: sample, error: null, offline: false, refreshing: false };
const store = {
  subscribe: () => () => {},
  getSnapshot: () => snapshot,
  refresh: async () => {},
  watch: () => () => {},
  rpc: async () => {
    throw Error("Unexpected account action");
  },
};

test("compiled Pi account setup adds Codex profiles only, no provider choice", async () => {
  const calls = [];
  const props = {
    theme: { colors: palettes[0] },
    layout: { compact: true, platform: "ios" },
    host: { id: "fixture", label: "Local host" },
    multiHost: false,
    family: "pi",
    onClose() {},
    store: {
      ...store,
      rpc: async (rpc, input) => {
        calls.push({ rpc, input });
        return { accountId: "same-name" };
      },
    },
  };
  let tree = render(addAccount.AddAccountModal, props);
  const all = nodes(tree);
  assert.equal(
    all.some((n) => n.type === "SettingsSelect"),
    false,
  );
  assert.match(text(tree), /Codex profile/);
  assert.doesNotMatch(text(tree), /API key/);
  all.find((n) => n.type === "TextInput").props.onChangeText("same-name");
  tree = render(addAccount.AddAccountModal, props, false);
  const signIn = nodes(tree).find(
    (n) => n.type === "Pressable" && n.props.accessibilityLabel === "ChatGPT sign-in",
  );
  assert.equal(Boolean(signIn.props.disabled), false);
  signIn.props.onPress();
  await Promise.resolve();
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0].input, { operation: "add", accountName: "same-name", method: "oauth" });
});

// The Subagents section of the Pi pill. Fixtures are at the end of this block.
const subagentItems = (mounted) =>
  mounted.items().filter((item) => item.id.startsWith("subagent-"));
const CODEX_WORK = "subagent-codex-native-account-id";

test("compiled Pi pill offers only usable Claude and Codex subagent routes", async () => {
  const status = routingStatus();
  status.providers.push("amazon-bedrock", "groq", "openai", "xiaomi");
  const mounted = await mountPills(status);
  try {
    // The session already runs on the default Claude login, so it is listed once.
    const choices = subagentItems(mounted);
    assert.deepEqual(
      choices.map((item) => item.id),
      ["subagent-follow", "subagent-codex", CODEX_WORK, "subagent-codex-second-native-id"],
    );
    assert.equal(new Set(choices.map((item) => item.title)).size, choices.length);
    assert.equal(mounted.item("subagent-follow").icon, "CircleCheck");

    const base = mounted.button.label;
    await mounted.item(CODEX_WORK).behavior.onPress();
    const codexWork = { providerId: "openai-codex", accountId: "native-account-id" };
    assert.deepEqual(mounted.sets()[0].input.request.selection, codexWork);
    assert.equal(mounted.item(CODEX_WORK).icon, "CircleCheck");
    assert.notEqual(mounted.button.label, base, "another provider shows on the pill");
    assert.ok(mounted.button.title.includes("Work label"));

    await mounted.item("subagent-follow").behavior.onPress();
    assert.equal(mounted.sets()[1].input.request.selection, null);
    assert.equal(mounted.button.label, base);
    const routingOnly = mounted.calls.every((call) => call.rpc.name.includes(".subagent-routing."));
    assert.ok(routingOnly, "subagent choices never switch the parent account");
  } finally {
    mounted.stop();
  }
});

test("compiled Pi pill keeps a saved choice visible after its login is removed", async () => {
  const status = routingStatus({ providerId: "openai-codex", accountId: "saved-native-id" });
  status.providers = ["openai-codex"];
  const mounted = await mountPills(status, { family: "pi" });
  try {
    assert.ok(mounted.button);
    assert.equal(
      mounted.items().some((item) => item.id === "subagent-claude"),
      false,
    );
    assert.ok(mounted.button.title.includes("saved-native-id"));
    const saved = mounted.item("subagent-saved");
    assert.equal(saved.icon, "CircleCheck");
    assert.equal(saved.disabled, true, "a missing saved login can only be replaced");
    await mounted.item("subagent-follow").behavior.onPress();
    assert.equal(mounted.sets()[0].input.request.selection, null);
  } finally {
    mounted.stop();
  }
});

test("compiled Pi pill works when the session has no managed account route", async () => {
  const status = routingStatus({ providerId: "claude-bridge", accountId: null });
  const mounted = await mountPills(status, { unrouted: true });
  try {
    assert.ok(mounted.button);
    assert.equal(mounted.item("subagent-claude").icon, "CircleCheck");
    await mounted.item("subagent-follow").behavior.onPress();
    assert.equal(mounted.sets()[0].input.request.selection, null);
  } finally {
    mounted.stop();
  }
});

test("compiled Pi pill hides the choice without Pi support and skips other agents", async () => {
  const unsupported = await mountPills({ ...routingStatus(), available: false, snapshot: null });
  try {
    assert.equal(subagentItems(unsupported).length, 0);
  } finally {
    unsupported.stop();
  }

  const claudeAgent = await mountPills(routingStatus(), { provider: "claude" });
  try {
    assert.equal(claudeAgent.button, null, "a single-account Claude agent keeps no pill");
    assert.equal(claudeAgent.calls.length, 0);
  } finally {
    claudeAgent.stop();
  }
});

test("compiled Pi pill blocks double saves and refreshes before a retry", async () => {
  let finishSet;
  const onSet = async (_input, current) => {
    await new Promise((resolve) => {
      finishSet = resolve;
    });
    current.snapshot.revision = 7;
    throw Error("stale-selection");
  };
  const mounted = await mountPills(routingStatus(), { onSet });
  try {
    const action = mounted.item(CODEX_WORK).behavior.onPress;
    const pending = action();
    assert.ok(subagentItems(mounted).every((item) => item.disabled));
    await action();
    assert.equal(mounted.sets().length, 1);

    finishSet();
    await assert.rejects(pending, (error) => !error.message.includes("stale-selection"));
    const statusReads = mounted.calls.filter((call) => call.rpc.name.endsWith(".status"));
    assert.equal(statusReads.length, 2);
    assert.equal(mounted.item(CODEX_WORK).disabled, false);

    const retry = mounted.item(CODEX_WORK).behavior.onPress();
    assert.equal(mounted.sets()[1].input.request.expectedRevision, 7);
    finishSet();
    await assert.rejects(retry);
  } finally {
    mounted.stop();
  }
});

test("compiled Pi pill ignores a late poll after saving a newer choice", async () => {
  let finishRead;
  const onStatus = async (current, read) => {
    const status = structuredClone(current);
    if (read === 2)
      await new Promise((resolve) => {
        finishRead = resolve;
      });
    return status;
  };
  const mounted = await mountPills(routingStatus(), { onStatus });
  try {
    const now = Date.now;
    try {
      Date.now = () => now() + 16_000;
      mounted.poll();
    } finally {
      Date.now = now;
    }
    await mounted.item(CODEX_WORK).behavior.onPress();
    finishRead();
    await settle();
    assert.equal(mounted.item(CODEX_WORK).icon, "CircleCheck");
    await mounted.item("subagent-follow").behavior.onPress();
    assert.equal(mounted.sets()[1].input.request.expectedRevision, 3);
  } finally {
    mounted.stop();
  }
});

test("compiled Pi pill ignores status replies after disposal", async () => {
  let finishRead;
  const onStatus = (current) =>
    new Promise((resolve) => {
      finishRead = () => resolve(current);
    });
  const mounted = await mountPills(routingStatus(), { onStatus });
  mounted.stop();
  finishRead();
  await settle();
  assert.equal(mounted.button, null);
  assert.equal(mounted.calls.length, 1);
});

function routingStatus(selection = null) {
  return {
    available: true,
    sessionId: "session",
    runtimeEpoch: "11111111-1111-4111-8111-111111111111",
    snapshot: {
      protocol: 1,
      sessionId: "session",
      serviceEpoch: "service",
      revision: 2,
      selection,
    },
    providers: ["claude-bridge", "openai-codex"],
    codexAccounts: [
      { id: "native-account-id", label: "Work label" },
      { id: "second-native-id", label: "Personal label" },
    ],
    reason: null,
  };
}

async function settle() {
  for (let i = 0; i < 8; i++) await new Promise((resolve) => setImmediate(resolve));
}

/**
 * Mounts the pill for one agent with a fake RPC client. `family` is the account
 * family the agent runs on, `provider` its Paseo provider.
 */
async function mountPills(initial, options = {}) {
  const {
    family = "claude",
    provider = "pi",
    unrouted = false,
    onSet = async () => {},
    onStatus = async (current) => structuredClone(current),
  } = options;
  const calls = [];
  const listeners = new Set();
  let current = structuredClone(initial);
  let button = null;

  const account = {
    ...sample.accounts[0],
    family,
    id: family === "pi" ? "pi-native:codex:default" : "claude-default",
    status: "ready",
    isDefault: true,
    usage: null,
  };
  const route = {
    agentId: "pi-agent",
    family,
    accountId: account.id,
    movable: true,
    canSwitch: true,
  };
  const state = {
    ...sample,
    showComposerPill: true,
    accounts: [account],
    providers: { pi: "pi", claude: "claude" },
    agents: unrouted ? [] : [route],
  };

  const statusReads = () => calls.filter((call) => call.rpc.name.endsWith(".status")).length;
  const rpc = async (contract, input) => {
    calls.push({ rpc: contract, input });
    if (contract.name.endsWith(".status")) return onStatus(current, statusReads());
    await onSet(input, current);
    const snapshot = {
      ...current.snapshot,
      revision: current.snapshot.revision + 1,
      selection: input.request.selection,
    };
    current = { ...current, snapshot };
    return snapshot;
  };
  const agent = { id: "pi-agent", workspaceId: "workspace", provider };
  const subscription = {
    subscribe(observer) {
      observer.snapshot({ entries: [{ agent }], pageInfo: { hasMore: false } });
    },
  };
  const client = {
    rpc,
    paseo: { agents: { list: async () => ({ subscription }) } },
    addComposerPill(contribution) {
      button = contribution.button;
      return {
        update(next) {
          button = next;
        },
        remove() {
          button = null;
        },
      };
    },
    openSurface() {},
  };
  const fixtureStore = {
    current: { state, error: null },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    refresh: async () => {},
    rpc,
  };

  const stop = pills.contributePills(client, fixtureStore);
  await settle();
  const items = () => button?.behavior.items ?? [];
  return {
    get button() {
      return button;
    },
    items,
    item(id) {
      const found = items().find((item) => item.id === id);
      assert.ok(found, `missing ${id}`);
      return found;
    },
    calls,
    sets: () => calls.filter((call) => call.rpc.name.endsWith(".set")),
    poll: () => listeners.forEach((listener) => listener()),
    stop,
  };
}
