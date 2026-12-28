import { expect, it } from 'vitest';
import { syncGarmin } from '../src/sync/garmin';
import type { ToolCaller } from '../src/sync/mcp-client';
import { buildToday } from '../src/views/today';
import { useDb } from './helpers/db';
import { seedProfile } from './helpers/seed';

const ctx = useDb();
const TODAY = '2030-03-07';

it('shows the Body Battery left now, and keeps the day\'s high and low', async () => {
  const garmin: ToolCaller = async <T,>(name: string) =>
    (name === 'get_daily_summary' ? { bodyBatteryHighestValue: 100, bodyBatteryLowestValue: 21, bodyBatteryMostRecentValue: 45 } : name === 'get_activities_by_date' ? [] : {}) as T;
  await seedProfile(ctx.db);
  await syncGarmin(ctx.db, garmin, TODAY, 1);
  const view = await buildToday(ctx.db, TODAY);
  expect(view.widgets.bodyBattery).toBe(45);
  expect(view.history.at(-1)).toMatchObject({ batteryHigh: 100, batteryLow: 21 });
});
