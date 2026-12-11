import { liveWindow, loudestTone } from "./usage";
import { sourcesLoudest } from "./usage-sources";

import type { UsageGroup, UsageTone } from "./usage";
import type { UsageSource } from "#shared/types";

// What a person pins from the usage popover to the title bar (docs/web.md, 「Usage in the title bar」): a login, a
// provider that holds none, or one of their usage sources. A pin is a key kept against the account, and a key
// outlives what it names, so an account switched off and on again finds its pin where it left it.

/** The key a group is pinned by: its account, or its provider where it is no account's, slot and road alike. */
export function groupPin(group: UsageGroup): string {
  return group.account !== null ? `account:${group.account}` : `provider:${group.provider}`;
}

/** The key a usage source is pinned by. */
export function sourcePin(source: UsageSource): string {
  return `source:${source.id}`;
}

/** The pins as the server kept them: strings only, each once, in the order kept; nothing kept is none. */
export function readPins(state: unknown): string[] {
  const kept = (state as { pins?: unknown } | null)?.pins;

  if (!Array.isArray(kept)) return [];

  return [...new Set(kept.filter((pin): pin is string => typeof pin === "string" && pin !== ""))];
}

/** The pins with one key pinned where it was not, and taken out where it was. */
export function togglePin(pins: readonly string[], key: string): string[] {
  return pins.includes(key) ? pins.filter((pin) => pin !== key) : [...pins, key];
}

// One thing the title bar shows: a group of the popover's accounts and providers, or a usage source. What is pinned
// stands as these, and so does the one group the bar stands where nothing is pinned.
export type TitleItem = { key: string; group: UsageGroup; source: null } | { key: string; group: null; source: UsageSource };

/** What the pins stand for now, in the popover's order — the groups, then the sources — and not the order they were
 * pinned in. A pin whose target is not there now is skipped, and stays kept. */
export function pinnedItems(pins: readonly string[], groups: readonly UsageGroup[], sources: readonly UsageSource[]): TitleItem[] {
  const kept = new Set(pins);

  return [
    ...groups.filter((group) => kept.has(groupPin(group))).map((group): TitleItem => ({ key: groupPin(group), group, source: null })),
    ...sources.filter((source) => kept.has(sourcePin(source))).map((source): TitleItem => ({ key: sourcePin(source), group: null, source }))
  ];
}

/** The loudest tone of what the bar stands: a group by its two windows as they stand now, a source by its meters
 * while it is on. A balance and a request allowance state no share, so they stand out of it. */
export function itemsLoudest(items: readonly TitleItem[], now: number): UsageTone {
  const tones = items.map((item) => (item.group !== null ? loudestTone(item.group.windows.map((window) => liveWindow(window, now))) : sourcesLoudest([item.source])));

  if (tones.includes("error")) return "error";

  return tones.includes("warning") ? "warning" : "muted";
}
