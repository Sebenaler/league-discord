import { expect, test } from "vitest";
import { cleanComment, MAX_COMMENT } from "./comment-text";

test("tidies what someone typed", () => {
  expect(cleanComment("  gg\r\nwp \n")).toBe("gg\nwp");
  expect(cleanComment("a\0b")).toBe("ab");
  expect(cleanComment("🔥")).toBe("🔥");
  expect(cleanComment("x".repeat(MAX_COMMENT))).toHaveLength(MAX_COMMENT);
});

test("refuses anything empty, invisible, too long or not text", () => {
  for (const bad of ["", "  \n", "\u200b\u200b", "\u00a0", "x".repeat(MAX_COMMENT + 1), null, 5, {}]) {
    expect(cleanComment(bad)).toBe(null);
  }
});
