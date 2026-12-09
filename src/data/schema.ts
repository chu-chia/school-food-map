import { z } from 'zod';

// 驗證錯誤訊息使用繁體中文，組員看得懂
z.config(z.locales.zhTW());

import { priceInfo } from '../domain/labels';
import { PRICE_TIERS, SHOP_TAGS, SHOP_TYPES, ZONE_IDS, type ShopDataset, type Weekday } from '../domain/types';

// 資料驗證規則見開發文件 §9.5；執行期讀取資料與 scripts/validate-data.ts 共用

const TIME = /^([01]\d|2[0-3]):[0-5]\d$|^24:00$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

// 台北合理範圍
const LAT_RANGE = [25.0, 25.1] as const;
const LNG_RANGE = [121.48, 121.58] as const;

const isValidDate = (s: string) => DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

export const latLngSchema = z.object({
  lat: z.number().min(LAT_RANGE[0]).max(LAT_RANGE[1]),
  lng: z.number().min(LNG_RANGE[0]).max(LNG_RANGE[1]),
});

const timeRangeSchema = z.object({
  open: z.string().regex(TIME, '時間格式須為 HH:mm'),
  close: z.string().regex(TIME, '時間格式須為 HH:mm'),
});

const weekdayKey = z.enum(['0', '1', '2', '3', '4', '5', '6']);
const weekday = z.number().int().min(0).max(6).transform((n) => n as Weekday);

const hoursSchema = z.object({
  status: z.enum(['verified', 'estimated', 'unknown']),
  // JSON 的 key 一定是字串，這裡轉成數字 Weekday
  weekly: z.partialRecord(weekdayKey, z.array(timeRangeSchema)).transform((rec) => {
    const out: Partial<Record<Weekday, z.infer<typeof timeRangeSchema>[]>> = {};
    for (const [k, v] of Object.entries(rec)) if (v) out[Number(k) as Weekday] = v;
    return out;
  }),
  monthlyClosures: z
    .array(z.object({ weekday, nth: z.array(z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5), z.literal(-1)])).min(1) }))
    .optional(),
  exceptions: z
    .array(
      z.object({
        date: z.string().refine(isValidDate, '日期無效'),
        closed: z.boolean().optional(),
        ranges: z.array(timeRangeSchema).optional(),
        note: z.string().optional(),
      }),
    )
    .optional(),
  note: z.string().optional(),
});


export const shopSchema = z
  .object({
    id: z.string().regex(SLUG, 'id 須為小寫英數與連字號'),
    name: z.string().min(1),
    branch: z.string().optional(),
    types: z.array(z.enum(SHOP_TYPES)).min(1),
    price: z.enum(PRICE_TIERS),
    averageSpend: z.number().nonnegative().optional(),
    priceNote: z.string().optional(),
    zone: z.enum(ZONE_IDS),
    address: z.string().min(1),
    location: latLngSchema,
    description: z.string().min(1),
    tips: z.array(z.string()).optional(),
    tags: z.array(z.enum(SHOP_TAGS)),
    hours: hoursSchema,
    status: z.enum(['active', 'temporarily-closed', 'closed']),
    walkMinutes: z.number().nonnegative().optional(),
    walkMeters: z.number().nonnegative().optional(),
    photos: z
      .array(z.object({ path: z.string().min(1), credit: z.string().min(1), alt: z.string().min(1) }))
      .optional(),
    googlePlaceId: z.string().optional(),
    updatedAt: z.string().refine(isValidDate, '日期無效').optional(),
    verifiedBy: z.string().optional(),
  })
  .superRefine((shop, ctx) => {
    const tags = new Set(shop.tags);
    if (tags.has('dine-in') && tags.has('takeout-only')) {
      ctx.addIssue({ code: 'custom', path: ['tags'], message: '「可內用」與「僅外帶」不可並存' });
    }
    if (tags.has('cash-only') && (tags.has('credit-card') || tags.has('mobile-payment'))) {
      ctx.addIssue({ code: 'custom', path: ['tags'], message: '「只收現金」不可與其他付款方式並存' });
    }
    if (shop.averageSpend !== undefined) {
      const { min, max } = priceInfo[shop.price];
      if (shop.averageSpend < min || shop.averageSpend > max) {
        ctx.addIssue({
          code: 'custom',
          path: ['averageSpend'],
          message: `平均花費 ${shop.averageSpend} 不在價位 ${shop.price}（${priceInfo[shop.price].range}）範圍內`,
        });
      }
    }
  });

export const datasetSchema = z
  .object({
    schemaVersion: z.literal(2),
    generatedAt: z.string(),
    draft: z.boolean().optional(),
    shops: z.array(shopSchema),
  })
  .superRefine((data, ctx) => {
    const seen = new Set<string>();
    data.shops.forEach((shop, i) => {
      if (seen.has(shop.id)) ctx.addIssue({ code: 'custom', path: ['shops', i, 'id'], message: `id 重複：${shop.id}` });
      seen.add(shop.id);
    });
  });

export const landmarksSchema = z.array(
  z.object({
    id: z.string().regex(SLUG),
    name: z.string().min(1),
    kind: z.enum(['campus', 'mrt', 'station', 'attraction']),
    location: latLngSchema,
  }),
);

const polygonSchema = z.object({
  type: z.literal('Polygon'),
  coordinates: z.array(z.array(z.tuple([z.number(), z.number()])).min(4)).min(1),
});

export const zonesSchema = z.object({
  type: z.literal('FeatureCollection'),
  features: z.array(
    z.object({
      type: z.literal('Feature'),
      properties: z.object({
        id: z.enum(ZONE_IDS),
        name: z.string(),
        description: z.string(),
        walkText: z.string(),
        labelLat: z.number(),
        labelLng: z.number(),
      }),
      geometry: polygonSchema,
    }),
  ),
});

export const campusSchema = z.object({
  type: z.literal('Feature'),
  properties: z.record(z.string(), z.unknown()).nullable().optional(),
  geometry: polygonSchema,
});

export function parseDataset(raw: unknown): ShopDataset {
  return datasetSchema.parse(raw) as ShopDataset;
}
