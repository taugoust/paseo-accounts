import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ProjectsTab } from "../client/projects-tab";
import type { AccountView, StateView } from "../shared/model";

// Shallow-render the surface and its modal without a native host or account store.
const hooks = vi.hoisted(() => ({ adding: false }));
vi.mock("react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react")>()),
  useState: (initial: unknown) => [
    initial === false ? hooks.adding : initial,
    (value: boolean) => {
      hooks.adding = value;
    },
  ],
  useMemo: (compute: () => unknown) => compute(),
}));
vi.mock("react-native", () => ({ Pressable: "Pressable", Text: "Text", View: "View" }));
vi.mock("@getpaseo/plugin/client/react-native", () => ({
  Modal: Object.assign(() => null, { Content: "ModalContent" }),
  TextInput: "TextInput",
  useToast: () => ({ show: vi.fn(), error: vi.fn() }),
}));
vi.mock("../shared/rpc", () => ({ setAccountFolders: {} }));
vi.mock("../client/store", () => ({ describe: String }));
vi.mock("../client/ui", () => ({
  Button: "Button",
  Dot: "Dot",
  IconButton: "IconButton",
  toneColor: () => "gray",
  useText: () => ({}),
}));

type Element = ReactElement<Record<string, unknown>>;
function elements(node: ReactNode): Element[] {
  return Children.toArray(node).flatMap((child) => {
    if (!isValidElement<Record<string, unknown>>(child)) return [];
    // Only expand the local modal; native and shared UI controls remain shallow.
    if (typeof child.type === "function" && child.type.name === "AddFolderModal") {
      const render = child.type as (props: Record<string, unknown>) => ReactNode;
      return elements(render(child.props));
    }
    return [child, ...elements(child.props.children as ReactNode)];
  });
}

const pi = { id: "pi-test", family: "pi", status: "ready", folders: [] } as unknown as AccountView;
const claude = {
  id: "claude-test",
  family: "claude",
  status: "ready",
  folders: [],
} as unknown as AccountView;
const signedOut = { ...claude, id: "signed-out-test", status: "signed_out" } as AccountView;
const props = (accounts: AccountView[]) => ({
  theme: { colors: {} } as Parameters<typeof ProjectsTab>[0]["theme"],
  state: { accounts, installed: ["pi"] } as StateView,
  store: { rpc: vi.fn() } as unknown as Parameters<typeof ProjectsTab>[0]["store"],
});
function addButton(nodes: Element[]) {
  return nodes.find((node) => node.props.label === "Add folder")!;
}
function accountRows(nodes: Element[]) {
  return nodes.filter((node) => node.props.accessibilityRole === "radio").map((node) => node.key);
}

describe("Projects tab folder eligibility", () => {
  beforeEach(() => {
    hooks.adding = false;
  });

  it("disables Add folder for Pi-only hosts and never offers Pi accounts", () => {
    const input = props([pi]);
    expect(addButton(elements(ProjectsTab(input))).props.disabled).toBe(true);
    // Even an already-open modal must not offer an unsupported account.
    hooks.adding = true;
    expect(accountRows(elements(ProjectsTab(input)))).toEqual([]);
    expect(input.store.rpc).not.toHaveBeenCalled();
  });

  it("keeps supported accounts available on mixed hosts, excluding Pi and signed-out rows", () => {
    const input = props([pi, claude, signedOut]);
    const button = addButton(elements(ProjectsTab(input)));
    expect(button.props.disabled).toBe(false);
    (button.props.onPress as () => void)();
    const rows = accountRows(elements(ProjectsTab(input)));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toContain(claude.id);
    expect(input.store.rpc).not.toHaveBeenCalled();
  });

  it("disables Add folder when the only supported account is signed out", () => {
    expect(addButton(elements(ProjectsTab(props([pi, signedOut])))).props.disabled).toBe(true);
  });
});
