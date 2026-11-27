/// <reference types="jest" />
import { createInitialState } from '../src/context/ZikirContext';
import { DAILY_CONTENT_LIST, getDailyContentForDate } from '../src/data/dailyContent';
import { DEFAULT_ZIKIRS } from '../src/data/zikirs';
import { DailyHistoryEntry, ZikirAppState } from '../src/types';
import {
  getCurrentStreak,
  getLast7DaysSeries,
  getTodayCount,
  getTotalAllTimeCount,
  getTotalCompletedRounds,
  getUnlockedBadges,
  getZikirBreakdown,
} from '../src/utils/analytics';
import { formatDateKey } from '../src/utils/prayerTimes';

function makeHistory(entries: Array<{ date: Date; totalCount: number }>): Record<string, DailyHistoryEntry> {
  const result: Record<string, DailyHistoryEntry> = {};
  for (const e of entries) {
    const key = formatDateKey(e.date);
    result[key] = {
      date: key,
      totalCount: e.totalCount,
      byZikir: { subhanallah: e.totalCount },
    };
  }
  return result;
}

function shiftDate(base: Date, days: number): Date {
  return new Date(base.getFullYear(), base.getMonth(), base.getDate() + days);
}

describe('Analytics helpers', () => {
  const today = new Date(2026, 10, 27, 14, 0, 0); // Friday, 2026-11-27

  it('computes getTodayCount, getTotalAllTimeCount, and getTotalCompletedRounds accurately', () => {
    const history = makeHistory([
      { date: today, totalCount: 132 },
      { date: shiftDate(today, -1), totalCount: 99 },
    ]);

    expect(getTodayCount(history, today)).toBe(132);
    expect(getTodayCount({}, today)).toBe(0);

    const state = createInitialState();
    state.zikirs[0].totalAllTime = 100;
    state.zikirs[0].completedRounds = 3;
    state.zikirs[1].totalAllTime = 66;
    state.zikirs[1].completedRounds = 2;

    expect(getTotalAllTimeCount(state.zikirs)).toBe(166);
    expect(getTotalCompletedRounds(state.zikirs)).toBe(5);
  });

  it('calculates getCurrentStreak across empty, single-day, consecutive, and broken-gap histories', () => {
    // Empty history
    expect(getCurrentStreak({}, today)).toBe(0);

    // Today only
    const todayOnly = makeHistory([{ date: today, totalCount: 33 }]);
    expect(getCurrentStreak(todayOnly, today)).toBe(1);

    // Consecutive 3 days ending today
    const threeDays = makeHistory([
      { date: today, totalCount: 33 },
      { date: shiftDate(today, -1), totalCount: 66 },
      { date: shiftDate(today, -2), totalCount: 11 },
    ]);
    expect(getCurrentStreak(threeDays, today)).toBe(3);

    // Broken gap stops streak (today + yesterday, missing -2, has -3 and -4)
    const brokenGap = makeHistory([
      { date: today, totalCount: 10 },
      { date: shiftDate(today, -1), totalCount: 20 },
      { date: shiftDate(today, -3), totalCount: 50 },
      { date: shiftDate(today, -4), totalCount: 40 },
    ]);
    expect(getCurrentStreak(brokenGap, today)).toBe(2);

    // Yesterday active keeps streak alive when today is not yet started
    const yesterdayStreak = makeHistory([
      { date: shiftDate(today, -1), totalCount: 33 },
      { date: shiftDate(today, -2), totalCount: 33 },
    ]);
    expect(getCurrentStreak(yesterdayStreak, today)).toBe(2);
  });

  it('returns 7 consecutive entries ending on today with valid Turkish short day labels', () => {
    const validTurkishLabels = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
    const history = makeHistory([
      { date: today, totalCount: 45 },
      { date: shiftDate(today, -2), totalCount: 80 },
      { date: shiftDate(today, -6), totalCount: 15 },
    ]);

    const series = getLast7DaysSeries(history, today);

    expect(series).toHaveLength(7);
    expect(series[0].date).toBe('2026-11-21'); // Saturday -> Cmt
    expect(series[0].dayLabel).toBe('Cmt');
    expect(series[0].count).toBe(15);
    expect(series[0].isToday).toBe(false);

    expect(series[4].date).toBe('2026-11-25');
    expect(series[4].count).toBe(80);

    expect(series[6].date).toBe('2026-11-27'); // Friday -> Cum
    expect(series[6].dayLabel).toBe('Cum');
    expect(series[6].count).toBe(45);
    expect(series[6].isToday).toBe(true);

    expect(series.filter((p) => p.isToday)).toHaveLength(1);
    for (const point of series) {
      expect(validTurkishLabels).toContain(point.dayLabel);
    }
  });

  it('sorts getZikirBreakdown descending and calculates percentages correctly', () => {
    const state = createInitialState();
    expect(getZikirBreakdown(state.zikirs)).toEqual([]);

    state.zikirs.find((z) => z.id === 'ihlas')!.totalAllTime = 50;
    state.zikirs.find((z) => z.id === 'salavat-serife')!.totalAllTime = 150;
    state.zikirs.find((z) => z.id === 'istigfar')!.totalAllTime = 50;

    const breakdown = getZikirBreakdown(state.zikirs);
    expect(breakdown).toHaveLength(3);
    expect(breakdown[0].id).toBe('salavat-serife');
    expect(breakdown[0].total).toBe(150);
    expect(breakdown[0].percentage).toBe(60);
    expect(breakdown[1].total).toBe(50);
    expect(breakdown[1].percentage).toBe(20);
    expect(breakdown[2].total).toBe(50);
    expect(breakdown[2].percentage).toBe(20);
  });

  it('unlocks badges progressively as counts, rounds, daily goals, streaks, and custom zikirs grow', () => {
    const baseState: ZikirAppState = createInitialState();
    const initialBadges = getUnlockedBadges(baseState, today);
    expect(initialBadges.length).toBeGreaterThanOrEqual(6);
    expect(initialBadges.every((b) => !b.unlocked)).toBe(true);

    // Unlock ilk-zikir, ilk-tur, and gul-bahcesi
    const midState: ZikirAppState = createInitialState();
    midState.zikirs[0].totalAllTime = 120;
    midState.zikirs[0].completedRounds = 3;
    const midBadges = getUnlockedBadges(midState, today);
    expect(midBadges.find((b) => b.id === 'ilk-zikir')?.unlocked).toBe(true);
    expect(midBadges.find((b) => b.id === 'ilk-tur')?.unlocked).toBe(true);
    expect(midBadges.find((b) => b.id === 'gul-bahcesi')?.unlocked).toBe(true);
    expect(midBadges.find((b) => b.id === 'zikir-sultani')?.unlocked).toBe(false);

    // Unlock all badges including daily goal, 7-day streak, and 1000+ total with custom zikir contribution
    const masterState: ZikirAppState = createInitialState();
    masterState.profile.dailyGoal = 100;
    masterState.zikirs[0].totalAllTime = 400;
    masterState.zikirs[0].completedRounds = 12;
    masterState.zikirs.push({
      id: 'custom-salavat',
      name: 'Özel Salavat',
      meaning: 'Özel salavat',
      category: 'ozel',
      target: 100,
      count: 0,
      totalAllTime: 650,
      completedRounds: 6,
      isCustom: true,
    });
    for (let i = 0; i < 7; i++) {
      const d = shiftDate(today, -i);
      const key = formatDateKey(d);
      masterState.history[key] = {
        date: key,
        totalCount: 150,
        byZikir: { subhanallah: 150 },
      };
    }

    const masterBadges = getUnlockedBadges(masterState, today);
    expect(masterBadges.every((b) => b.unlocked)).toBe(true);
  });
});

describe('DAILY_CONTENT_LIST and getDailyContentForDate', () => {
  it('has valid Ayet, Hadis, Dua and valid recommendedZikirId for every entry', () => {
    expect(DAILY_CONTENT_LIST.length).toBeGreaterThanOrEqual(20);
    const defaultIds = new Set(DEFAULT_ZIKIRS.map((z) => z.id));
    const dailyIds = new Set<string>();

    for (const item of DAILY_CONTENT_LIST) {
      expect(dailyIds.has(item.id)).toBe(false);
      dailyIds.add(item.id);

      expect(item.ayet.arabic.trim().length).toBeGreaterThan(0);
      expect(item.ayet.turkish.trim().length).toBeGreaterThan(0);
      expect(item.ayet.reference.trim().length).toBeGreaterThan(0);

      expect(item.hadis.text.trim().length).toBeGreaterThan(0);
      expect(item.hadis.source.trim().length).toBeGreaterThan(0);

      expect(item.dua.title.trim().length).toBeGreaterThan(0);
      expect(item.dua.text.trim().length).toBeGreaterThan(0);

      expect(defaultIds.has(item.recommendedZikirId)).toBe(true);
      expect(item.recommendedZikirNote.trim().length).toBeGreaterThan(0);
    }
  });

  it('handles zero, positive, and large negative day offsets safely without crashing', () => {
    const baseDate = new Date(2026, 10, 27);
    const offsets = [-1000, -365, -21, -20, -1, 0, 1, 19, 20, 365, 1000];

    for (const offset of offsets) {
      const content = getDailyContentForDate(baseDate, offset);
      expect(content).toBeDefined();
      expect(DAILY_CONTENT_LIST).toContainEqual(content);
    }

    // Offset by exact list length wraps cleanly to the same item
    const todayItem = getDailyContentForDate(baseDate, 0);
    const wrappedPositive = getDailyContentForDate(baseDate, DAILY_CONTENT_LIST.length);
    const wrappedNegative = getDailyContentForDate(baseDate, -DAILY_CONTENT_LIST.length);
    expect(wrappedPositive.id).toBe(todayItem.id);
    expect(wrappedNegative.id).toBe(todayItem.id);
  });
});
