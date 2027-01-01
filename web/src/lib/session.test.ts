import { beforeEach, expect, test, vi } from "vitest";

const askBot = vi.hoisted(() => vi.fn());
const getSession = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/cache", () => ({ cacheLife: () => {} }));
vi.mock("next/navigation", () => ({ redirect: (to: string) => { throw new Error(`redirect ${to}`); } }));
vi.mock("./auth", () => ({ auth: { api: { getSession } } }));
vi.mock("./bot", () => ({ askBot }));
import { getMember, requireMember } from "./session";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  getSession.mockReset().mockResolvedValue({ user: { discordId: "100", name: "Baron" } });
  askBot.mockReset().mockResolvedValue({ member: true, staff: false });
});

test("lets in someone who is still in the server", async () => {
  expect(await requireMember()).toEqual({ id: "100", name: "Baron" });
  expect(askBot).toHaveBeenCalledWith("/api/staff/100");
});

test("refuses someone who was kicked or left, although their cookie is still good", async () => {
  askBot.mockResolvedValue({ member: false, staff: false });
  expect(await getMember()).toBeNull();
  await expect(requireMember()).rejects.toThrow("redirect /sign-in");
});

test("an outage, or a bot that is not updated yet, signs nobody out", async () => {
  askBot.mockRejectedValue(new Error("offline"));
  expect(await getMember()).not.toBeNull();
  askBot.mockResolvedValue({ staff: false });
  expect(await getMember()).not.toBeNull();
});

test("does not ask about someone who is signed out", async () => {
  getSession.mockResolvedValue(null);
  expect(await getMember()).toBeNull();
  expect(askBot).not.toHaveBeenCalled();
});
