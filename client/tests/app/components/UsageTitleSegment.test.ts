import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { createSSRApp, h } from "vue";
import { renderToString } from "vue/server-renderer";

import "../../support/render-page";
import { knownMode, titleSlot } from "../../../apps/web/app/domain/usage";
import { modeLabel } from "../../../apps/web/app/domain/status";
import { groupPin } from "../../../apps/web/app/domain/usage-pins";
import { wording } from "../../../apps/web/shared/wording";

import type { Component } from "vue";
import type { UsageGroup } from "../../../apps/web/app/domain/usage";
import type { HeadlineWindow } from "../../../apps/web/shared/types";
import type { WordingParams } from "../../../apps/web/shared/wording";

// One line of the title bar as a person reads it (docs/web.md, 「Usage in the title bar」): the login's own name and
// its own figures beside it, whichever provider the login is on, each window under the name its provider gives it.
// The component is rendered as the server renders it, and the words are read out of the pack, so what the bar says
// is read as a person would read it.

const Segment = ((await import(new URL("../../../apps/web/app/components/UsageTitleSegment.vue", import.meta.url).pathname)) as { default: Component }).default;

const AT = 1_788_000_000;

function window(name: string, utilization: number, over: Partial<HeadlineWindow> = {}): HeadlineWindow {
  return { name, utilization, resetsAt: AT + 3_600, durationMinutes: null, limitName: null, ...over };
}

function group(id: string, over: Partial<UsageGroup> = {}): UsageGroup {
  return { id, provider: "claude-code", label: "claude-code", account: id, name: `login-${id}`, loginNumber: null, windows: [], balance: null, ...over };
}

// A claude login the work has left behind: both its windows lapsed and nothing was read of it since. It carries the
// number the console counted for it within its own account, which is what such a login is named by.
const LAPSED = group("1", { loginNumber: 1, windows: [window("five_hour", 0.2, { resetsAt: AT - 60 }), window("seven_day", 0.3, { resetsAt: AT - 60 })] });
// A codex login the runs are on, under the name it holds, its windows named in its provider's own vocabulary and
// measured by their lengths.
const CODEX = group("2", {
  provider: "codex",
  label: "codex",
  windows: [window("codex:codex:primary", 0.75, { durationMinutes: 300 }), window("codex:codex:secondary", 0.26, { durationMinutes: 7 * 24 * 60 })]
});

beforeAll(() => {
  GlobalRegistrator.register();
});

afterAll(async () => {
  await GlobalRegistrator.unregister();
});

// The name the bar gives a group, as the bar works it out: this console's own name for a provider it has one for.
function barName(one: UsageGroup): string {
  const mode = knownMode(one.provider);

  return mode === null ? one.label : modeLabel(wording, mode);
}

// The named words of what `$t` was handed, where it was handed any: a string or a number for each name and nothing
// else, which is what the pack interpolates.
function namedWords(named: unknown): WordingParams | undefined {
  if (typeof named !== "object" || named === null || Array.isArray(named)) return undefined;

  const words: WordingParams = {};

  for (const [name, value] of Object.entries(named)) {
    if (typeof value === "string" || typeof value === "number") words[name] = value;
  }

  return words;
}

async function render(one: UsageGroup): Promise<string> {
  const app = createSSRApp({ render: () => h(Segment, { item: { key: groupPin(one), group: one, source: null }, name: barName(one), now: AT }) });

  // The library's own `$t` takes a count, a list or a message of its own as well as named words, so the pack's
  // reader is handed in under a signature every one of those forms can call; only named words name anything, and
  // any other form reads the key alone.
  app.config.globalProperties.$t = (key: string, named?: unknown) => wording(key, namedWords(named));

  const holder = document.createElement("div");

  holder.innerHTML = await renderToString(app);

  return (holder.textContent ?? "").replace(/\s+/g, " ").trim();
}

describe("what one line of the title bar says", () => {
  // The whole of the goal in one place: the login whose reading stands is the one named, and its figures stand
  // beside its name. With a claude login lapsed and a codex login read, the bar is the codex login's name and its
  // numbers, never the claude login's name and a dash.
  test("the login whose reading stands, under its own provider's name and with its own figures", async () => {
    const standing = titleSlot([LAPSED, CODEX], AT);

    expect(standing?.id).toBe("2");

    const said = await render(standing!);

    expect(said).toContain(modeLabel(wording, "codex"));
    expect(said).toContain("login-2");
    expect(said).toContain("25%");
    expect(said).toContain("74%");
    expect(said).not.toContain(modeLabel(wording, "claude-code"));
    expect(said).not.toContain("—");
  });

  // A codex login's windows are its provider's primary and secondary, and the bar reads them by their lengths, as
  // the five hours and the week they are.
  test("each window under the name its own provider gives it", async () => {
    const said = await render(CODEX);

    expect(said).toContain(wording("usage.label.window_session"));
    expect(said).toContain(wording("usage.label.window_weekly"));
  });

  test("a window whose reset has passed stands as a dash under its own name", async () => {
    const said = await render(LAPSED);

    expect(said).toContain(wording("supply.label.login_numbered", { number: "01" }));
    expect(said).toContain(`${wording("usage.label.window_session")} —`);
    expect(said).toContain(`${wording("usage.label.window_weekly")} —`);
  });

  test("a provider with no login and no window stands as its balance, and as one dash where it has none", async () => {
    const paid = group("3", { provider: "provider-x", label: "Provider X", account: null, name: null, loginNumber: null });

    expect(await render({ ...paid, balance: { amount: 25.6, currency: "USD", seenAt: AT, requests: null } })).toContain(wording("usage.label.balance"));

    // The words are the whole of the line — the spaces between them are drawn, not written.
    const said = await render(paid);

    expect(said).toContain("Provider X");
    expect(said).toContain(`${wording("usage.title.remaining")} —`);
    expect(said).not.toContain("%");
  });
});
