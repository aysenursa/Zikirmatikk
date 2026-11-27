import {
  BadgeItem,
  DailyHistoryEntry,
  DaySeriesPoint,
  ZikirAppState,
  ZikirBreakdownItem,
  ZikirItem,
} from '../types';
import { formatDateKey } from './prayerTimes';

const SHORT_DAY_LABELS = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];

function shiftLocalDays(base: Date, deltaDays: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + deltaDays);
}

export function getTodayCount(
  history: Record<string, DailyHistoryEntry>,
  today: Date = new Date()
): number {
  const key = formatDateKey(today);
  return history[key]?.totalCount ?? 0;
}

export function getTotalAllTimeCount(zikirs: ZikirItem[]): number {
  return zikirs.reduce((sum, item) => sum + Math.max(0, item.totalAllTime), 0);
}

export function getTotalCompletedRounds(zikirs: ZikirItem[]): number {
  return zikirs.reduce((sum, item) => sum + Math.max(0, item.completedRounds), 0);
}

export function getCurrentStreak(
  history: Record<string, DailyHistoryEntry>,
  today: Date = new Date()
): number {
  const todayKey = formatDateKey(today);
  const todayCount = history[todayKey]?.totalCount ?? 0;

  // If user has counted today, start counting backward from today;
  // otherwise keep active streak alive if yesterday had activity.
  let offset = todayCount > 0 ? 0 : -1;
  let streak = 0;

  while (streak < 3650) {
    const checkDate = shiftLocalDays(today, offset);
    const key = formatDateKey(checkDate);
    const entryCount = history[key]?.totalCount ?? 0;
    if (entryCount > 0) {
      streak += 1;
      offset -= 1;
    } else {
      break;
    }
  }

  return streak;
}

export function getLast7DaysSeries(
  history: Record<string, DailyHistoryEntry>,
  today: Date = new Date()
): DaySeriesPoint[] {
  const series: DaySeriesPoint[] = [];

  for (let i = 6; i >= 0; i--) {
    const d = shiftLocalDays(today, -i);
    const dateKey = formatDateKey(d);
    series.push({
      date: dateKey,
      dayLabel: SHORT_DAY_LABELS[d.getDay()] ?? '',
      count: history[dateKey]?.totalCount ?? 0,
      isToday: i === 0,
    });
  }

  return series;
}

export function getZikirBreakdown(zikirs: ZikirItem[]): ZikirBreakdownItem[] {
  const activeItems = zikirs.filter((item) => item.totalAllTime > 0);
  const grandTotal = activeItems.reduce((sum, item) => sum + item.totalAllTime, 0);

  if (grandTotal <= 0) {
    return [];
  }

  return activeItems
    .map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      total: item.totalAllTime,
      percentage: Math.round((item.totalAllTime / grandTotal) * 100),
    }))
    .sort((a, b) => b.total - a.total);
}

export function getUnlockedBadges(
  state: ZikirAppState,
  today: Date = new Date()
): BadgeItem[] {
  const totalAllTime = getTotalAllTimeCount(state.zikirs);
  const completedRounds = getTotalCompletedRounds(state.zikirs);
  const todayCount = getTodayCount(state.history, today);
  const streak = getCurrentStreak(state.history, today);
  const dailyGoal = Math.max(1, state.profile.dailyGoal);

  return [
    {
      id: 'ilk-zikir',
      title: 'İlk Zikir',
      description: 'İlk zikrini çekerek güzel bir başlangıç yaptın.',
      icon: 'sparkles',
      unlocked: totalAllTime >= 1,
      progressText: `${Math.min(totalAllTime, 1)} / 1`,
    },
    {
      id: 'ilk-tur',
      title: 'İlk Tur',
      description: 'Bir zikirde hedefini tamamlayarak ilk turunu bitirdin.',
      icon: 'flower',
      unlocked: completedRounds >= 1,
      progressText: `${Math.min(completedRounds, 1)} / 1 tur`,
    },
    {
      id: 'gul-bahcesi',
      title: 'Gül Bahçesi',
      description: 'Toplamda 100 zikre ulaşarak gönül bahçeni süsledin.',
      icon: 'heart',
      unlocked: totalAllTime >= 100,
      progressText: `${Math.min(totalAllTime, 100)} / 100`,
    },
    {
      id: 'gunluk-hedef',
      title: 'Günlük Hedef',
      description: 'Bugünkü zikir hedefini başarıyla tamamladın.',
      icon: 'trophy',
      unlocked: todayCount >= dailyGoal,
      progressText: `${Math.min(todayCount, dailyGoal)} / ${dailyGoal}`,
    },
    {
      id: 'yedi-gun-seri',
      title: '7 Günlük Seri',
      description: '7 gün aralıksız zikir çekerek güzel bir istikrar yakaladın.',
      icon: 'flame',
      unlocked: streak >= 7,
      progressText: `${Math.min(streak, 7)} / 7 gün`,
    },
    {
      id: 'zikir-sultani',
      title: 'Zikir Sultanı',
      description: 'Toplamda 1.000 zikre ulaştın, maşallah!',
      icon: 'ribbon',
      unlocked: totalAllTime >= 1000,
      progressText: `${Math.min(totalAllTime, 1000)} / 1000`,
    },
  ];
}
