import { expect, test } from "vitest";
import { compareRank, formatRank, type Rank } from "./rank";

test("names ranks, with a division only below Master", () => {
  expect(formatRank({ tier: "GOLD", division: "IV", lp: 10 })).toBe("Gold IV");
  expect(formatRank({ tier: "MASTER", lp: 250 })).toBe("Master");
  expect(formatRank(null)).toBe("Unranked");
});

test("orders by tier, then division, then LP, with unranked last", () => {
  const best: (Rank | null)[] = [
    { tier: "CHALLENGER", lp: 900 },
    { tier: "MASTER", lp: 300 },
    { tier: "MASTER", lp: 20 },
    { tier: "GOLD", division: "I", lp: 5 },
    { tier: "GOLD", division: "II", lp: 99 },
    { tier: "IRON", division: "IV", lp: 0 },
    null,
  ];
  expect(best.toReversed().sort(compareRank)).toEqual(best);
});
