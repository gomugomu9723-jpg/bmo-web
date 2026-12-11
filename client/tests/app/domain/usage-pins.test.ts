import { describe, expect, test } from "bun:test";

import { groupPin, pinnedItems, itemsLoudest, readPins, sourcePin, togglePin } from "../../../apps/web/app/domain/usage-pins";
import { usageGroups } from "../../../apps/web/app/domain/usage";

import type { AccountUsage, ActiveUsage, HeadlineWindow, UsageSource } from "../../../apps/web/shared/types";

const NOW = 1_000_000;

function window(name: string, utilization: number, resetsAt: number | null = NOW + 3600): HeadlineWindow {
  return { name, utilization, resetsAt, durationMinutes: null, limitName: null };
}

function account(id: string, utilization: number): AccountUsage {
  return { id, name: id, loginNumber: null, provider: "provider-b", label: "B", session: window("five_hour", utilization), week: window("seven_day", 0.1), balance: null };
}

const balance = { amount: 5, currency: "USD", seenAt: NOW, requests: null };

function active(provider: string): ActiveUsage {
  return { provider, label: provider, account: null, accountName: null, loginNumber: null, logins: 0, session: null, week: null, balance };
}

function source(id: number, remaining: number, enabled = true): UsageSource {
  return { id, name: `item-${id}`, url: "https://example.test", secret: null, enabled, meters: [{ name: "m", used: 100 - remaining, limit: 100, remaining, unit: null, resetsAt: null }], readAt: NOW, failure: null, failedAt: null };
}

describe("the keys a pin is kept by", () => {
  test("a provider's slot and its road are one key, and a login is its own", () => {
    const slot = usageGroups({ active: active("provider-a"), roads: [], accounts: [account("acc-1", 0.1)] });
    const road = usageGroups({ active: null, roads: [{ provider: "provider-a", label: "A", balance }], accounts: [] });

    expect(groupPin(slot[0]!)).toBe("provider:provider-a");
    expect(groupPin(road[0]!)).toBe("provider:provider-a");
    expect(groupPin(slot[1]!)).toBe("account:acc-1");
    expect(sourcePin(source(7, 50))).toBe("source:7");
  });

  test("reading keeps strings once each and nothing else", () => {
    expect(readPins({ pins: ["a", "a", 3, "", "b"] })).toEqual(["a", "b"]);
    expect(readPins(null)).toEqual([]);
    expect(readPins({ pins: "a" })).toEqual([]);
  });

  test("toggling pins what was not and unpins what was", () => {
    expect(togglePin(["a"], "b")).toEqual(["a", "b"]);
    expect(togglePin(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("what the pins stand for", () => {
  const groups = usageGroups({ active: active("provider-a"), roads: [], accounts: [account("acc-1", 0.1), account("acc-2", 0.95)] });
  const sources = [source(1, 80), source(2, 5)];

  test("stand in the popover's order, not the order they were pinned in", () => {
    const items = pinnedItems(["source:2", "account:acc-2", "source:1", "provider:provider-a"], groups, sources);

    expect(items.map((item) => item.key)).toEqual(["provider:provider-a", "account:acc-2", "source:1", "source:2"]);
  });

  test("a pin whose target is gone is skipped", () => {
    expect(pinnedItems(["account:gone", "source:9"], groups, sources)).toEqual([]);
  });
});

describe("the colour of what the bar stands", () => {
  const groups = usageGroups({ active: null, roads: [], accounts: [account("acc-1", 0.1), account("acc-2", 0.95)] });

  test("is the loudest of the items standing alone", () => {
    expect(itemsLoudest(pinnedItems(["account:acc-1"], groups, []), NOW)).toBe("muted");
    expect(itemsLoudest(pinnedItems(["account:acc-1", "account:acc-2"], groups, []), NOW)).toBe("error");
  });

  test("counts a source's meters only while it is on", () => {
    expect(itemsLoudest(pinnedItems(["source:2"], [], [source(2, 5)]), NOW)).toBe("error");
    expect(itemsLoudest(pinnedItems(["source:2"], [], [source(2, 5, false)]), NOW)).toBe("muted");
  });

  test("leaves out a window whose reset has passed", () => {
    const stale = usageGroups({ active: null, roads: [], accounts: [{ ...account("acc-3", 0.99), session: window("five_hour", 0.99, NOW - 1) }] });

    expect(itemsLoudest(pinnedItems(["account:acc-3"], stale, []), NOW)).toBe("muted");
  });
});
