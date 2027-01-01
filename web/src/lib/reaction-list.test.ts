import { expect, test } from "vitest";
import { EMOJIS, groupReactions, isEmoji } from "./reaction-list";

test("groups by emoji and keeps yours apart, even if someone shares your name", () => {
  const row = (emoji: string, memberId: string, name: string) => ({ emoji, memberId, name });
  const list = groupReactions([row("🔥", "1", "Ann"), row("🔥", "2", "Ann"), row("💀", "2", "Ann"), row("🦆", "1", "Ann")], "1");
  expect(list.map((r) => r.emoji)).toEqual(EMOJIS.map((e) => e.emoji));
  expect(list[0]).toEqual({ emoji: "🔥", label: "Fire", mine: true, others: ["Ann"] });
  expect(list[3]).toMatchObject({ mine: false, others: ["Ann"] });
  expect(list[1]).toMatchObject({ mine: false, others: [] });
});

test("knows which emoji are on offer", () => {
  expect(["🔥", "🦆", "", "🔥🔥", null, 5].map(isEmoji)).toEqual([true, false, false, false, false, false]);
});
