import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { computed, createSSRApp, defineComponent, h, nextTick, readonly, ref, watch } from "vue";
import { renderToString } from "vue/server-renderer";

import "../../support/render-page";
import { moneyText } from "../../../apps/web/app/domain/usage";
import KO from "../../fixtures/app/components/UsageMeters.test.ko.json";

import type { Component } from "vue";
import type { UsageView } from "../../../apps/web/shared/types";

// What the title bar carries, and what it does with it when there is no room. The bar is one
// axis — the two limit windows, as percentages — and a phone has no room to carry even those
// beside the room's own name, which is what must not be cut, so below the width this console
// folds at the two become the one mark that opens them. The rule is read off the file that
// ships, because what makes it true is a pair of variants on two elements and nothing a
// rendered screen would name.

const source = await Bun.file(new URL("../../../apps/web/app/components/UsageMeters.vue", import.meta.url)).text();
const template = source.slice(0, source.indexOf("<script"));
const pinButton = await Bun.file(new URL("../../../apps/web/app/components/UsagePinButton.vue", import.meta.url)).text();
// Every item the bar stands — what is pinned, and the one login whose reading stands — is drawn as this segment.
const segment = await Bun.file(new URL("../../../apps/web/app/components/UsageTitleSegment.vue", import.meta.url)).text();
// What one group of the panel holds is the figures component the providers tab shows too.
const figuresSource = await Bun.file(new URL("../../../apps/web/app/components/UsageFigures.vue", import.meta.url)).text();
const figures = figuresSource.slice(0, figuresSource.indexOf("<script"));

// The one element of a template, with its classes: by default the bar's, whose button opens the figures.
function tagOf(mark: string, within: string = template): string {
  const at = within.indexOf(mark);

  expect(at).toBeGreaterThan(-1);

  const opened = within.lastIndexOf("<", at);

  return within.slice(opened, within.indexOf(">", at) + 1);
}

describe("the mark the figures fold into", () => {
  test("there is a template to read, so nothing below passes on an empty string", () => {
    expect(template.length).toBeGreaterThan(500);
    expect(template).toContain("i-material-symbols-speed");
    expect(template).toContain('<UsageTitleSegment v-for="item in items"');
  });

  test("stands only on a short bar, and the figures only on a bar that is not", () => {
    // The fold is the bar's own width, the one every part of the bar folds by (docs/web.md, 「The title bar」).
    expect(tagOf("i-material-symbols-speed")).toContain("@3xl/title-bar:hidden");
    expect(template).toContain('<span v-else class="hidden @3xl/title-bar:contents">');
  });

  // Folded there is nowhere on the bar to name the provider and the login, and the mark is named on hover like
  // every icon button, so they are said there, each item of the bar under the name the bar gives it.
  test("names what the figures are of in the tooltip it already carries", () => {
    expect(source).toContain('t("usage.title.remaining_of", { name: names.join(", ") })');
    expect(source).toContain("items.value.map((item) => (item.group !== null ? groupName(item.group) : item.source.name))");
    expect(tagOf(':text="tipText"')).toContain(':disabled="!short && !pinned"');
  });

  test("carries the loudest of the figures in its colour, so folding hides no warning", () => {
    expect(tagOf("i-material-symbols-speed")).toContain("toneClass(loudest)");
  });

  // What is pinned decides the bar, the folded mark's colour and the wait before it is drawn.
  test("follows what is pinned, and the login whose reading stands where nothing stands pinned", () => {
    expect(source).toContain("const standing = itemsLoudest(items.value, now.value)");
    expect(source).toContain("const tones = [standing, sourcesLoudest(sources.value)]");
    expect(source).toContain("const group = titleSlot(groups.value, now.value)");
    expect(source).toContain("pinned.value ? pinnedNow.value : slot.value === null ? [] : [slot.value]");
    expect(template).toContain('<SkeletonStatus v-if="titleInitial"');
    expect(source).toContain("!pinsSettled.value");
  });

  test("puts a pin on each group of the popover, pressed while it stands on the bar", () => {
    expect(tagOf("<UsagePinButton")).toContain(':pinned="pins.includes(groupPin(group))"');
    expect(pinButton).toContain(':aria-pressed="props.pinned"');
    expect(pinButton).toContain("i-material-symbols-keep-outline");
  });

  test("opens the same popover the figures always opened", () => {
    // The mark is inside the button, not beside it: one press, and the whole of what the bar
    // was saying stands in the popover.
    expect(template.indexOf("<UPopover")).toBeLessThan(template.indexOf("i-material-symbols-speed"));
    expect(template.indexOf("i-material-symbols-speed")).toBeLessThan(template.indexOf("</UButton>"));
  });

  // The press is the library's own button, so its hover fills its own rounded shape, and folded it is
  // the library's square, the one every icon button of the bar is.
  test("is the library's own button, square once the figures fold away", () => {
    const press = tagOf(`:aria-label="$t('usage.title.remaining')"`);

    expect(press.startsWith("<UButton")).toBe(true);
    expect(press).toContain('variant="ghost"');
    expect(press).toContain(':square="short"');
    expect(template).not.toContain("<button");
    expect(template).not.toContain("hover:");
  });
});

// One axis on the bar and no second one. A count of tokens set beside a percentage is read as
// another percentage, so the counts stand with the totals in the popover instead.
describe("what the wide bar carries", () => {
  // The wide shape of the bar: what stands where the fold is not in force.
  const wide = template.slice(template.indexOf('<span v-else class="hidden @3xl/title-bar:contents">'), template.indexOf("</UButton>"));

  test("the limit windows, each by its own name and as a share", () => {
    // A window is named by the account's own word for it, so a provider that names its windows otherwise — a
    // codex login's primary and secondary — is not read out as another provider's two.
    expect(segment).toContain("windowLabel($t, window)");
    expect(segment).toContain("shareText(liveWindow(window, props.now))");
    expect(wide).not.toContain('$t("usage.label.window_session")');
    expect(wide).not.toContain('$t("usage.label.window_weekly")');
  });

  // A window belongs to the login that reported it, and the reader holds more than one. So the bar says whose the
  // figures are — the provider and the login whose reading stands — and the name and the figures beside it are read
  // off the one group, never a name from one login and a figure from another.
  test("and the provider and login those figures belong to, as one pair", () => {
    expect(wide).toContain(':item="item"');
    expect(wide).toContain(':name="item.group !== null ? slotName(item.group) : item.source.name"');
    expect(segment).toContain("loginText($t, props.item.group.name, props.item.group.loginNumber)");
    expect(segment).toContain("props.item.group.windows");
  });

  // A provider with no login and no window has no limit, so it stands as its balance or as one dash rather than as
  // windows it does not have, and a reader who holds no account at all is told as much.
  test("and one dash where what stands has no limit to show", () => {
    expect(segment).toContain('$t("usage.label.balance")');
    expect(segment).toContain('$t("usage.title.remaining")');
    expect(wide).toContain('<span v-else class="text-muted"><span class="text-sm text-muted">{{ $t("usage.title.remaining") }}</span> —</span>');
  });

  test("and no figure of tokens beside them", () => {
    for (const figure of [KO.line_81, "tokenText", "totalText", "kindFigures"]) {
      expect(wide).not.toContain(figure);
      expect(segment).not.toContain(figure);
    }
  });

  test("the letters stand in the interface's own face, and only the digits are held to a width", () => {
    // What this bar wants is columns of digits that do not shove the bar along as they change,
    // and tabular figures are that. A fixed-width face is the other thing — the face code is read
    // in — and the words here are not code: they are the interface's own, and they read in the
    // interface's own face.
    expect(template).not.toContain("font-mono");
    expect(tagOf(`:aria-label="$t('usage.title.remaining')"`)).toContain("tabular-nums");
  });
});

describe("what the popover holds", () => {
  test("each account's remaining windows by name, and no account marked as the one in use", () => {
    expect(template).toContain("usage.title.remaining");
    expect(template).toContain('v-for="group in groups"');
    expect(template).toContain("groupName(group)");
    expect(template).toContain('<UsageFigures :group="group" :now="now" />');
    expect(figures).toContain("windowLabel($t, window)");
    expect(template).not.toContain("usage.label.in_use");
    // An account the agency states no window for says so, and with none at all the panel says there is none.
    expect(figures).toContain("$t('usage.status.no_info')");
    expect(template).toContain("$t('usage.status.no_accounts')");
  });

  // The panel is what the accounts have left and nothing else: no tally of tokens and no list of sessions.
  test("and no tally of tokens and no list of sessions", () => {
    for (const absent of ["<UsageSplit", "totalText", "kindFigures(", "sessionGroups", "usage.title.weekly_by_gate", "usage.title.weekly_by_user", "usage.title.saved_sessions"]) {
      expect({ absent, said: template.includes(absent) }).toEqual({ absent, said: false });
    }
  });

  // The room a popover has was worked out for it before it was drawn, and this console takes its
  // ceiling from there in one place for every popover there is. A height written on this one
  // would be a second answer to a question already answered, and the answer that loses is
  // whichever of the two the reader is not looking at.
  test("and no ceiling, no height and no overflow of its own on what it opens", () => {
    const popover = tagOf("<UPopover");

    // What it does say about itself is its width and its padding, which is the shape it wants
    // where there is room for it.
    expect(popover).toContain("w-96");

    for (const rule of ["max-h-", "h-full", "overflow", "overscroll"]) {
      expect({ rule, said: popover.includes(rule) }).toEqual({ rule, said: false });
    }
  });

  // A mark that stands on every screen leads to what it is about, and a panel opened from one
  // carries the way to that thing's own page. What these figures are read against is the list of
  // logins, their order and their switches: the reader's own on their own supply, the administrator's as well,
  // since these figures are their own logins alone.
  test("and the way to the accounts the figures are of", () => {
    expect(tagOf(':to="OWN_ACCOUNTS_ADDRESS"')).toContain(`:label="$t('usage.label.claude_accounts')"`);
  });

  test("a window says how long is left of it, and keeps the hour behind that", () => {
    const row = tagOf(':text="resetClock($t, window)"', figures);

    // The length is what stands on the row; the clock face the account gave is in the shared
    // tooltip on it, for the reader who wants the hour rather than the length.
    expect(row.startsWith("<HintTip")).toBe(true);
    expect(row).toContain(':text="resetClock($t, window)"');
    // It counts down while it is read, so its digits are the fixed-width ones.
    expect(row).toContain("tabular-nums");
  });
});

const UsageMeters = ((await import(new URL("../../../apps/web/app/components/UsageMeters.vue", import.meta.url).pathname)) as { default: Component }).default;
const UsageFigures = ((await import(new URL("../../../apps/web/app/components/UsageFigures.vue", import.meta.url).pathname)) as { default: Component }).default;

// The view the panel reads in this file's rendered check: one road that keeps a balance and nothing else.
let panelView: UsageView = {
  active: null,
  roads: [{ provider: "provider-y", label: "Provider Y", balance: { amount: 3, currency: "USD", seenAt: 0, requests: null } }],
  accounts: [],
  agents: [],
  contexts: [],
  platform: null
};

const translate = (key: string, named?: Record<string, unknown>): string => (named === undefined ? key : `${key}${JSON.stringify(named)}`);
const realSetInterval = globalThis.setInterval;
const globals: Record<string, unknown> = globalThis;

beforeAll(() => {
  GlobalRegistrator.register();
  globals.setInterval = () => 0;
  Object.assign(globalThis, {
    computed,
    ref,
    watch,
    readonly,
    nextTick,
    inject: () => null,
    provide: () => {},
    onMounted: () => {},
    onScopeDispose: () => {},
    useState: <T>(_key: string, init?: () => T) => ref(init?.()),
    useI18n: () => ({ t: translate }),
    useFetch: (url: string) => ({ data: ref(url === "/api/usage" ? panelView : []), refresh: async () => {}, status: ref("success"), error: ref(null) }),
    useNuxtData: () => ({ data: ref(null) }),
    $fetch: async () => ({ state: { pins: [] } })
  });
});

afterAll(async () => {
  globalThis.setInterval = realSetInterval;
  await GlobalRegistrator.unregister();
});

const slot = defineComponent({ setup: (_, { slots }) => () => h("div", [slots.default?.(), slots.content?.()]) });

async function renderPanel(view: UsageView): Promise<HTMLElement> {
  panelView = view;
  const app = createSSRApp({ render: () => h(UsageMeters) });

  app.config.globalProperties.$t = (key: string) => translate(key);
  app.component("UsageFigures", UsageFigures);
  for (const name of ["UPopover", "UTooltip", "UButton", "UIcon", "SkeletonStatus", "SkeletonBar", "UAlert", "ContentSkeleton", "SkeletonLine", "ReadFailure", "EmptyState", "USeparator", "UsagePinButton", "UsageTitleSegment", "UsageSourcesSection", "UProgress", "HintTip"]) {
    app.component(name, slot);
  }

  const holder = document.createElement("div");

  holder.innerHTML = await renderToString(app);

  return holder;
}

describe("a provider that keeps a balance on its own road", () => {
  test("stands in the panel under its name, with its balance as a row of its own", async () => {
    const balance = { amount: 3, currency: "USD", seenAt: 0, requests: null };
    const shown = await renderPanel({
      active: null,
      roads: [{ provider: "provider-y", label: "Provider Y", balance }],
      accounts: [],
      agents: [],
      contexts: [],
      platform: null
    });
    const text = shown.textContent ?? "";

    expect(text).toContain("Provider Y");
    expect(text).toContain("usage.label.balance");
    expect(text).toContain(moneyText(balance));
  });
});
