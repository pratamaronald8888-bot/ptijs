export type StreakTierInfo = {
  label: "Seed" | "Sprout" | "Tree" | "Bodhi";
  abbreviation: "SD" | "SP" | "TR" | "BD";
  badgeClassName: string;
  textClassName: string;
  borderClassName: string;
};

export const STREAK_TIERS: Array<StreakTierInfo & { min: number; description: string }> = [
  {
    min: 0,
    label: "Seed",
    abbreviation: "SD",
    badgeClassName: "bg-gray-100 text-gray-700",
    textClassName: "text-gray-700",
    borderClassName: "border-gray-200",
    description: "0-9 event",
  },
  {
    min: 10,
    label: "Sprout",
    abbreviation: "SP",
    badgeClassName: "bg-green-100 text-green-700",
    textClassName: "text-green-700",
    borderClassName: "border-green-200",
    description: "10-19 event",
  },
  {
    min: 20,
    label: "Tree",
    abbreviation: "TR",
    badgeClassName: "bg-blue-100 text-blue-700",
    textClassName: "text-blue-700",
    borderClassName: "border-blue-200",
    description: "20-29 event",
  },
  {
    min: 30,
    label: "Bodhi",
    abbreviation: "BD",
    badgeClassName: "bg-[#F4A024] text-white",
    textClassName: "text-[#F4A024]",
    borderClassName: "border-[#F4A024]",
    description: "30+ event",
  },
];

export const getTierInfo = (streak: number): StreakTierInfo => {
  if (streak >= 30) {
    return STREAK_TIERS[3];
  }

  if (streak >= 20) {
    return STREAK_TIERS[2];
  }

  if (streak >= 10) {
    return STREAK_TIERS[1];
  }

  return STREAK_TIERS[0];
};
