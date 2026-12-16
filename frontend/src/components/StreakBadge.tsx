import React from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiGet } from '@/lib/api';

export function getPlayerStreak(drillLogs: any[] = [], playerId?: string): number {
  if (!playerId || !Array.isArray(drillLogs)) return 0;

  const uniqueDates = Array.from(
    new Set(
      drillLogs
        .filter((log) => (log.player_id || log.user_id) === playerId)
        .map((log) => {
          const rawDate = log.created_at || log.completed_at || log.date || log.timestamp;
          if (!rawDate) return null;
          return new Date(rawDate).toLocaleDateString('en-CA', {
            timeZone: 'America/New_York',
          });
        })
        .filter((d): d is string => Boolean(d))
    )
  ).sort((a, b) => (a < b ? 1 : -1));

  if (uniqueDates.length === 0) return 0;

  const today = new Date().toLocaleDateString('en-CA', {
    timeZone: 'America/New_York',
  });
  const yesterday = new Date(Date.now() - 86400000).toLocaleDateString('en-CA', {
    timeZone: 'America/New_York',
  });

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
  playerId?: string;
  streak?: number;
}

export function StreakBadge({ playerId, streak: explicitStreak }: StreakBadgeProps) {
  const { data } = useQuery({
    queryKey: ['streak-logs'],
    queryFn: () => apiGet<{ items: any[] }>('/feed?offset=0&limit=500'),
    staleTime: 60_000,
    enabled: explicitStreak === undefined,
  });

  const streak = explicitStreak ?? getPlayerStreak(data?.items ?? [], playerId);

  if (streak < 3) return null;

  const isSevenPlus = streak >= 7;

  return (
    <span
      title={`${streak}-day practice streak`}
      className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-bold ${
        isSevenPlus
          ? 'border border-carolina bg-carolina/20 text-navy'
          : 'border border-amber-400/50 bg-amber-500/15 text-amber-700'
      }`}
    >
      🔥 {streak}
    </span>
  );
}
