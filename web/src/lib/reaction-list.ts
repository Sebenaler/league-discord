// To offer another emoji, add it here. Ones already saved stay in the database if removed, but are not shown.
export const EMOJIS = [
  { emoji: "🔥", label: "Fire" },
  { emoji: "👏", label: "Clap" },
  { emoji: "😂", label: "Funny" },
  { emoji: "💀", label: "Dead" },
  { emoji: "😭", label: "Crying" },
] as const;

export type Reaction = {
  emoji: string;
  label: string;
  mine: boolean;
  others: string[]; // names
};

export const isEmoji = (x: unknown): x is string => EMOJIS.some((e) => e.emoji === x);

// One entry for every emoji on offer, in the order above, even with no reactions.
export const groupReactions = (rows: { emoji: string; memberId: string; name: string }[], me: string): Reaction[] => (
  EMOJIS.map(({ emoji, label }) => {
    const these = rows.filter((r) => r.emoji === emoji);
    return {
      emoji, label,
      mine: these.some((r) => r.memberId === me),
      others: these.filter((r) => r.memberId !== me).map((r) => r.name),
    };
  })
);
