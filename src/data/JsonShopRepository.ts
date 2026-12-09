import { filterShops, sortShops } from '../domain/filters';
import type { Landmark, ShopDataset, ShopQuery, Zone } from '../domain/types';
import { campusSchema, landmarksSchema, parseDataset, zonesSchema } from './schema';
import type { ShopListResult, ShopRepository } from './ShopRepository';

/** 第一階段：讀取 public/data 的靜態 JSON，在前端篩選 */
export class JsonShopRepository implements ShopRepository {
  private dataset?: Promise<ShopDataset>;
  private landmarkList?: Promise<Landmark[]>;

  constructor(private readonly baseUrl: string) {}

  private async fetchJson(path: string): Promise<unknown> {
    const res = await fetch(`${this.baseUrl}${path}`);
    if (!res.ok) throw new Error(`資料載入失敗（${path}，HTTP ${res.status}）`);
    return res.json();
  }

  private load(): Promise<ShopDataset> {
    // 失敗時清掉快取，讓「重試」能重新 fetch
    this.dataset ??= this.fetchJson('data/shops.json')
      .then(parseDataset)
      .catch((e) => {
        this.dataset = undefined;
        throw e;
      });
    return this.dataset;
  }

  async list(query: ShopQuery): Promise<ShopListResult> {
    const { shops, generatedAt, draft } = await this.load();
    const items = sortShops(filterShops(shops, query), query.sort, query.near);
    return { items, total: items.length, generatedAt, draft };
  }

  async getById(id: string) {
    const { shops } = await this.load();
    return shops.find((s) => s.id === id) ?? null;
  }

  async zones(): Promise<Zone[]> {
    const fc = zonesSchema.parse(await this.fetchJson('data/zones.geojson'));
    return fc.features.map(({ properties: p, geometry }) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      walkText: p.walkText,
      polygon: geometry as GeoJSON.Polygon,
      labelPoint: { lat: p.labelLat, lng: p.labelLng },
    }));
  }

  async campus(): Promise<GeoJSON.Polygon | null> {
    const result = campusSchema.safeParse(await this.fetchJson('data/campus.geojson').catch(() => null));
    return result.success ? (result.data.geometry as GeoJSON.Polygon) : null;
  }

  landmarks(): Promise<Landmark[]> {
    this.landmarkList ??= this.fetchJson('data/landmarks.json')
      .then((raw) => landmarksSchema.parse(raw))
      .catch((e) => {
        this.landmarkList = undefined;
        throw e;
      });
    return this.landmarkList;
  }
}
