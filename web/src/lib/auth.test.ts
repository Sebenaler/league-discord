import { afterEach, beforeEach, expect, test, vi } from "vitest";

// Signs in through the real library with a fake Discord.
const SITE = "http://localhost:3000";
const PROFILE = { nick: "Baron Snacks", user: { id: "100", username: "baron", global_name: "Baron" } };
let auth: typeof import("./auth").auth;
let discord: { member: () => Response; asked: string[] };

beforeEach(async () => {
  vi.stubEnv("BETTER_AUTH_SECRET", "0123456789abcdef0123456789abcdef-for-tests");
  vi.stubEnv("BETTER_AUTH_URL", SITE);
  vi.stubEnv("DISCORD_CLIENT_ID", "app");
  vi.stubEnv("DISCORD_CLIENT_SECRET", "shh");
  vi.stubEnv("DISCORD_GUILD_ID", "our-server");
  vi.spyOn(console, "error").mockImplementation(() => {});
  discord = { member: () => Response.json(PROFILE), asked: [] };
  vi.stubGlobal("fetch", async (input: string | URL | Request) => {
    const url = String(input instanceof Request ? input.url : input);
    discord.asked.push(url);
    if (url.endsWith("/oauth2/token")) return Response.json({ access_token: "token", token_type: "Bearer", expires_in: 600 });
    return discord.member();
  });
  await restart();
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// The library keeps users and sessions in memory. Hosting starts new servers often, and they know nothing.
async function restart() {
  vi.resetModules();
  ({ auth } = await import("./auth"));
}
const cookiesFrom = (headers: Headers) => headers.getSetCookie().map((c) => c.split(";")[0]).join("; ");

async function begin() {
  const { headers, response } = await auth.api.signInSocial({
    body: { provider: "discord", callbackURL: "/", errorCallbackURL: "/sign-in" }, returnHeaders: true,
  });
  return { url: new URL(response.url!), cookie: cookiesFrom(headers) };
}
const comeBack = (query: Record<string, string>, cookie: string) =>
  auth.handler(new Request(`${SITE}/api/auth/callback/discord?${new URLSearchParams(query)}`, { headers: { cookie } }));
async function signIn() {
  const { url, cookie } = await begin();
  const res = await comeBack({ code: "code", state: url.searchParams.get("state")! }, cookie);
  return { to: res.headers.get("location"), cookie: cookiesFrom(res.headers), res };
}
const session = (cookie: string) => auth.api.getSession({ headers: new Headers({ cookie }) });

test("asks Discord only for identity and server membership, not email", async () => {
  const { url } = await begin();
  expect(url.origin + url.pathname).toBe("https://discord.com/api/oauth2/authorize");
  expect(url.searchParams.get("scope")).toBe("identify guilds.members.read");
  expect(url.searchParams.get("redirect_uri")).toBe(`${SITE}/api/auth/callback/discord`);
});

test("a member is signed in with their Discord ID and server nickname", async () => {
  const { to, cookie, res } = await signIn();
  expect(to).toBe("/");
  expect((await session(cookie))?.user).toMatchObject({ discordId: "100", name: "Baron Snacks" });
  expect(discord.asked.at(-1)).toContain("/users/@me/guilds/our-server/member");
  for (const c of res.headers.getSetCookie().filter((c) => c.includes("session"))) expect(c).toMatch(/HttpOnly/i);
  expect(cookie).not.toContain("Baron"); // encrypted, not only signed
});

test("the session works on a server that has never seen it", async () => {
  const { cookie } = await signIn();
  await restart();
  expect((await session(cookie))?.user.discordId).toBe("100");
});

test("a new nickname is picked up at the next sign-in", async () => {
  await signIn();
  discord.member = () => Response.json({ ...PROFILE, nick: null });
  expect((await session((await signIn()).cookie))?.user.name).toBe("Baron");
});

test.each([
  ["someone outside the server", () => new Response("", { status: 404 })],
  ["anyone while Discord is down", () => new Response("", { status: 503 })],
  ["anyone if Discord cannot be reached", () => { throw new Error("offline"); }],
])("refuses %s", async (_, member) => {
  discord.member = member;
  const { to, cookie } = await signIn();
  expect(to).toBe("/sign-in?error=unable_to_get_user_info");
  expect(await session(cookie)).toBeNull();
});

test("refuses someone who has left since they last signed in", async () => {
  await signIn();
  discord.member = () => new Response("", { status: 404 });
  expect((await signIn()).to).toContain("error=");
});

test("refuses everyone if the server ID is not set", async () => {
  vi.stubEnv("DISCORD_GUILD_ID", "");
  expect((await signIn()).to).toContain("error=");
});

test("refuses a sign-in that was started in another browser", async () => {
  const { url } = await begin();
  const res = await comeBack({ code: "code", state: url.searchParams.get("state")! }, "");
  expect(res.headers.get("location")).toContain("error=");
  expect(discord.asked).toEqual([]);
});

test("a member cannot change who they are", async () => {
  const { cookie } = await signIn();
  const res = await auth.handler(new Request(`${SITE}/api/auth/update-user`, {
    method: "POST", headers: { cookie, origin: SITE, "content-type": "application/json" }, body: JSON.stringify({ discordId: "999" }),
  }));
  expect(res.status).toBe(404);
  expect((await session(cookie))?.user.discordId).toBe("100");
});

test.each(["session_token", "session_data"])("refuses a changed %s cookie", async (name) => {
  const { cookie } = await signIn();
  await restart();
  const at = cookie.indexOf(`${name}=`) + name.length + 30;
  const changed = cookie.slice(0, at) + (cookie[at] === "A" ? "B" : "A") + cookie.slice(at + 1);
  expect(await session(cookie)).not.toBeNull();
  expect(await session(changed)).toBeNull();
});

test("a session ends after a week, however often it is used", async () => {
  const { cookie } = await signIn();
  await restart();
  vi.useFakeTimers({ now: Date.now() + 6 * 86_400_000, toFake: ["Date"] });
  expect(await session(cookie)).not.toBeNull();
  vi.setSystemTime(Date.now() + 2 * 86_400_000);
  expect(await session(cookie)).toBeNull();
});
