export const EPHEMERAL = 64;
export const GOLD = 0xc8aa6e;
export const TEAL = 0x0ac8b9;

const respond = (type, data) => Response.json({ type, data: { allowed_mentions: { parse: [] }, ...data } });
export const post = (data) => respond(4, data);
export const whisper = (content) => respond(4, { content, flags: EPHEMERAL });
export const update = (data) => respond(7, data);

export const mention = (id) => `<@${id}>`;
export const row = (...components) => ({ type: 1, components });
export const button = (custom_id, label, style, disabled = false) =>
  ({ type: 2, custom_id, label, style, disabled });
export const GREY = 2, GREEN = 3, RED = 4;

export const isStaff = (i) => (BigInt(i.member.permissions ?? 0) & (1n << 13n)) !== 0n; // Manage Messages
export const option = (i, name) => i.data.options?.find((o) => o.name === name)?.value;

export const pick = (list) => list[Math.floor(Math.random() * list.length)];
