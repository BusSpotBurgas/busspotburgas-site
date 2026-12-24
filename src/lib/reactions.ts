/** Реакциите под снимките – същият списък е и в базата (0050_reactions.sql). */
export const REACTIONS = {
  heart: { icon: "❤️", bg: "Харесва ми", en: "Love it" },
  fire: { icon: "🔥", bg: "Огън", en: "Fire" },
  wow: { icon: "😮", bg: "Уау", en: "Wow" },
  laugh: { icon: "😂", bg: "Смешно", en: "Funny" },
  clap: { icon: "👏", bg: "Браво", en: "Well done" },
} as const;
export type Reaction = keyof typeof REACTIONS;
export const REACTION_KEYS = Object.keys(REACTIONS) as Reaction[];
export const isReaction = (x: unknown): x is Reaction => typeof x === "string" && Object.hasOwn(REACTIONS, x);
export type ReactionCounts = Partial<Record<Reaction, number>>;
