// The whole server design. Edit this, then run `npm run setup`.
// Setup only adds what is missing: it never deletes, and it leaves existing
// roles and channels alone. If you rename something here after setup, a new one
// is created, so rename it in Discord too.

export const staffRole = {
  name: 'Baron Nashor',
  color: 0x8e44ad,
  permissions: [
    'ManageMessages', 'ManageThreads', 'ModerateMembers',
    'KickMembers', 'BanMembers', 'ViewAuditLog',
  ],
};

// true: ranks come from Riot through /link. false: members pick their own.
export const verifiedRanks = true;

// Listed highest first.
export const ranks = [
  { name: 'Challenger', color: 0xf4c874, emoji: '👑' },
  { name: 'Grandmaster', color: 0xcd4545, emoji: '🔥' },
  { name: 'Master', color: 0x9d48e0, emoji: '🔮' },
  { name: 'Diamond', color: 0x576bce, emoji: '💎' },
  { name: 'Emerald', color: 0x2bac76, emoji: '💚' },
  { name: 'Platinum', color: 0x4e9996, emoji: '🌊' },
  { name: 'Gold', color: 0xcd8837, emoji: '🥇' },
  { name: 'Silver', color: 0x80989d, emoji: '🥈' },
  { name: 'Bronze', color: 0x8c523a, emoji: '🥉' },
  { name: 'Iron', color: 0x6b5f5c, emoji: '⚙️' },
  { name: 'Unranked', color: 0x95a5a6, emoji: '🌱' },
];

export const lanes = [
  { name: 'Top', emoji: '🛡️' },
  { name: 'Jungle', emoji: '🌿' },
  { name: 'Mid', emoji: '✨' },
  { name: 'Bot', emoji: '🏹' },
  { name: 'Support', emoji: '💖' },
  { name: 'Fill', emoji: '🎲' },
];

// People opt in to be pinged for games. Members can @mention it themselves.
export const lfgRole = { name: 'Queue Ping', color: 0x0ac8b9, mentionable: true };

// Titles bought with gold in /shop. The color shows on the member's name if the role is above
// their rank; `npm run prepare-worker` moves it there when the bot's own role is high enough.
export const shop = [
  { name: 'Certified Inter', price: 500, color: 0xe74c3c },
  { name: '0/10 Power Spike', price: 750, color: 0xe67e22 },
  { name: 'Baron Thief', price: 1000, color: 0xb14bf4 },
  { name: 'Jungle Diff', price: 1500, color: 0x2ecc71 },
  { name: 'Hardstuck and Proud', price: 2500, color: 0xff6fb5 },
  { name: "Faker's Alt Account", price: 5000, color: 0xff2e4d },
];

export const rulesChannel = 'rules';
export const rolesChannel = 'choose-your-role';
export const lfgChannel = 'looking-for-group';
export const staffChannel = 'staff-chat'; // the bot reports problems here
export const chatChannel = 'all-chat'; // rank-up alerts and recaps go here

// readOnly: only staff and the bot can post. staffOnly: hidden from everyone else.
// Voice `limit` is the maximum number of people.
export const categories = [
  {
    name: '🏰 THE NEXUS',
    readOnly: true,
    text: [
      { name: rulesChannel, topic: 'Read before you load in.' },
      { name: 'announcements', topic: 'Server news, events and tournaments.' },
      { name: rolesChannel, topic: 'Pick your rank, lanes and pings.' },
    ],
  },
  {
    name: '📊 RANKED',
    readOnly: true,
    text: [
      { name: 'leaderboard', topic: 'Solo/Duo ranks. Type /link in all-chat to join.' },
      { name: 'live-games', topic: 'Who is in a Solo/Duo game right now.' },
      { name: 'match-results', topic: 'How Solo/Duo games ended.' },
    ],
  },
  {
    name: "🌿 SUMMONER'S RIFT",
    text: [
      { name: 'all-chat', topic: 'General chat. Be nicer than real all chat.' },
      { name: 'pentakills', topic: 'Clips, screenshots and highlights.' },
      { name: 'ff15', topic: 'Memes and tilt.' },
    ],
  },
  {
    name: '⚔️ CHAMPION SELECT',
    text: [
      { name: lfgChannel, topic: 'Use /lfg to find a team.' },
    ],
    voice: [
      { name: 'Duo Queue 1', limit: 2 },
      { name: 'Duo Queue 2', limit: 2 },
      { name: 'Flex Stack', limit: 5 },
      { name: 'Howling Abyss (ARAM)', limit: 5 },
    ],
  },
  {
    name: '🍻 BILGEWATER',
    text: [
      { name: 'other-games', topic: 'Everything that is not League.' },
    ],
    voice: [{ name: 'The Fountain' }, { name: 'Other Games' }],
  },
  {
    name: '🐉 BARON PIT',
    staffOnly: true,
    text: [{ name: staffChannel, topic: 'Moderators only.' }],
    voice: [{ name: 'Staff Voice' }],
  },
];

// Moved to a hidden category with their messages kept. To bring one back, take it
// off this list, add it to a category above, and move it in Discord.
export const archiveCategory = '📦 ARCHIVE';
export const archived = ['general', 'builds-and-matchups', 'patch-talk', 'esports', 'off-topic'];

export const rules = [
  '**Play nice.** Trash talk is fine; harassment, hate speech and slurs are not.',
  '**Do not flame teammates.** Everyone has 0/10 games.',
  '**No spam, scams or advertising,** including unsolicited DMs.',
  '**Keep it safe for work.**',
  '**No cheats, scripting, boosting or account selling.**',
  '**Listen to the Barons.** Contact a moderator if something is wrong.',
];
