import React from 'react';

export function getPlayerStreak(drillLogs: any[] = [], playerId?: string): number {
  if (!playerId || !Array.isArray(drillLogs)) return 0;

  // Extract unique YYYY-MM-DD dates in Eastern Time for this player
  const uniqueDates = Array.from(
    new Set(
      drillLogs
        .filter((log) => (log.player_id || log.user_id) === playerId)
        .map((log) => {
          const rawDate = log.created_at || log.completed_at || log.date;
          if (!rawDate) return null;
          return new Date(rawDate).toLocaleDateString('en-CA', {
            timeZone: 'America/New_York',
          });
        })
        .filter((d): d is string => Boolean(d))
    )
  ).sort((a, b) => (a < b ? 1 : -1)); // Sort newest to oldest

  if (uniqueDates.length === 0) return 0;

  const today = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/New_York',
  });
  const yesterday = new Date(Date.now() - 86400000).toLocaleDateString('en-CA', {
    timeZone: 'America/New_York',
  });

  // Streak must be active today or yesterday
  if (uniqueDates[0] !== today && uniqueDates[0] !== yesterday) {
    return 0;
  }

  let streak = 1;
  const currentCursor = new Date(`${uniqueDates[0]}T12:00:00Z`);

  for (let i = 1; i < uniqueDates.length; i++) {
    currentCursor.setUTCDate(currentCursor.getUTCDate() - 1);
    const expectedPrevDay = currentCursor.toISOString().split('T')[0];

    if (uniqueDates[i] === expectedPrevDay) {
      streak++;
    } else {
      break;
    }
  }

  return streak;
}

interface StreakBadgeProps {
  drillLogs?: any[];
  playerId?: string;
}

export function StreakBadge({ drillLogs, playerId }: StreakBadgeProps) {
  const streak = getPlayerStreak(drillLogs, playerId);

  // Only show the flame for 3+ consecutive days
  if (streak < 3) return null;

  const isSevenPlus = streak >= 7;

  return (
    <span
      title={`${streak}-day practice streak`}
      className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 ml-1.5 text-xs font-semibold rounded-full ${
        isSevenPlus
          ? 'bg-[#4B9CD3]/20 text-[#13294B] border border-[#4B9CD3]'
          : 'bg-amber-500/15 text-amber-700 border border-amber-400/40'
      }`}
    >
      🔥 {streak}
    </span>
  );
}
