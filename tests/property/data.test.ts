import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import fc from 'fast-check';
import { describe, expect, it, vi } from 'vitest';

import { CAMPUS_GATE } from '../../scripts/lib/zones';
import { CAMPUS_CENTER, MAP_BOUNDS } from '../../src/config/mapStyle';
import { PICKS } from '../../src/content/picks';
import { JsonShopRepository } from '../../src/data/JsonShopRepository';
import { datasetSchema, landmarksSchema, zonesSchema } from '../../src/data/schema';
import { distanceMeters, pointInPolygon } from '../../src/domain/geo';
import { getOpenInfo } from '../../src/domain/openingHours';
import type { LatLng } from '../../src/domain/types';

// 實際資料（public/data）的不變量：對全部 926 間店家逐一檢查，等同窮舉證明

const DATA = resolve(import.meta.dirname, '../../public/data');
const read = (file: string) => JSON.parse(readFileSync(resolve(DATA, file), 'utf8'));

const dataset = datasetSchema.parse(read('shops.json'));
const landmarks = landmarksSchema.parse(read('landmarks.json'));
const zones = zonesSchema.parse(read('zones.geojson')).features;
const shops = dataset.shops;

const [west, south, east, north] = MAP_BOUNDS;
const inBounds = (p: LatLng) => p.lng > west && p.lng < east && p.lat > south && p.lat < north;

describe('實際資料', () => {
  it('地圖範圍方向正確（曾經寫反），校區中心、正門、所有店家與地標都在範圍內', () => {
    expect(west).toBeLessThan(east);
    expect(south).toBeLessThan(north);
    expect(inBounds(CAMPUS_CENTER)).toBe(true);
    expect(inBounds(CAMPUS_GATE)).toBe(true);
    expect(shops.filter((s) => !inBounds(s.location)).map((s) => s.id)).toEqual([]);
    expect(landmarks.filter((l) => !inBounds(l.location)).map((l) => l.id)).toEqual([]);
  });

  it('每間店恰好落在一個區域內，且就是它標記的 zone', () => {
    const wrong = shops.filter((s) => {
      const hits = zones.filter((z) => pointInPolygon(s.location, z.geometry as GeoJSON.Polygon));
      return hits.length !== 1 || hits[0].properties.id !== s.zone;
    });
    expect(wrong.map((s) => s.id)).toEqual([]);
  });

  it('學長精選的 id 都存在且不重複', () => {
    const ids = new Set(shops.map((s) => s.id));
    expect(PICKS.filter((p) => !ids.has(p.id)).map((p) => p.id)).toEqual([]);
    expect(new Set(PICKS.map((p) => p.id)).size).toBe(PICKS.length);
  });

  it('步行路線：每間店都有路線檔，從正門出發、終點在店家附近，距離與步行時間和店家資料一致', () => {
    const problems: string[] = [];
    for (const s of shops) {
      const file = resolve(DATA, 'routes', `${s.id}.geojson`);
      if (!existsSync(file)) {
        problems.push(`${s.id}：沒有路線檔`);
        continue;
      }
      const route = JSON.parse(readFileSync(file, 'utf8'));
      const coords: [number, number][] = route.geometry.coordinates;
      const start = { lng: coords[0][0], lat: coords[0][1] };
      const end = { lng: coords.at(-1)![0], lat: coords.at(-1)![1] };
      if (route.properties.shopId !== s.id) problems.push(`${s.id}：shopId 不符`);
      if (distanceMeters(start, CAMPUS_GATE) > 1) problems.push(`${s.id}：起點不是正門`);
      if (distanceMeters(end, s.location) > 80) problems.push(`${s.id}：終點離店家 ${Math.round(distanceMeters(end, s.location))} 公尺`);
      if (route.properties.distanceMeters !== s.walkMeters) problems.push(`${s.id}：距離不一致`);
      if (route.properties.durationMinutes !== s.walkMinutes) problems.push(`${s.id}：時間不一致`);
      // 步行距離不可能短於直線距離
      if (s.walkMeters! + 1 < distanceMeters(CAMPUS_GATE, s.location)) problems.push(`${s.id}：步行距離短於直線距離`);
    }
    expect(problems).toEqual([]);
  });

  it('任何時刻，每間店的營業狀態都算得出來（不丟例外、狀態合法）', () => {
    fc.assert(
      fc.property(fc.integer({ min: Date.UTC(2026, 0, 1), max: Date.UTC(2030, 11, 31) }), (ms) => {
        for (const s of shops) {
          const { status } = getOpenInfo(s, new Date(ms));
          expect(['open', 'closing-soon', 'closed', 'day-off', 'hours-unknown', 'temporarily-closed']).toContain(status);
        }
      }),
      { numRuns: 50 },
    );
  });
});

describe('JsonShopRepository 的快取與重試', () => {
  it('任意順序的成功／失敗：失敗後下一次會重新下載，成功後不再下載', async () => {
    const body = JSON.stringify({ schemaVersion: 2, generatedAt: 'x', shops: [] });
    await fc.assert(
      fc.asyncProperty(fc.array(fc.boolean(), { minLength: 1, maxLength: 8 }), async (outcomes) => {
        let calls = 0;
        const fetchMock = vi.fn(async () => {
          const ok = outcomes[Math.min(calls++, outcomes.length - 1)];
          return new Response(ok ? body : 'error', { status: ok ? 200 : 500 });
        });
        vi.stubGlobal('fetch', fetchMock);
        const repo = new JsonShopRepository('/');
        const firstOk = outcomes.indexOf(true);
        const attempts = firstOk === -1 ? outcomes.length : firstOk + 3; // 成功後再多呼叫兩次
        for (let i = 0; i < attempts; i++) {
          const result = await repo.list({}).then(
            () => 'ok',
            () => 'fail',
          );
          expect(result).toBe(firstOk !== -1 && i >= firstOk ? 'ok' : 'fail');
        }
        expect(fetchMock).toHaveBeenCalledTimes(firstOk === -1 ? outcomes.length : firstOk + 1);
        vi.unstubAllGlobals();
      }),
    );
  });
});
