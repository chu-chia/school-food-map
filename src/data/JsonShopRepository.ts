import { filterShops, sortShops } from '../domain/filters';
import type { Landmark, ShopDataset, ShopQuery, Zone, ZoneId } from '../domain/types';
import type { ShopListResult, ShopRepository } from './ShopRepository';

interface ZoneCollection {
  features: {
    properties: { id: ZoneId; name: string; description: string; walkText: string; labelLat: number; labelLng: number };
    geometry: GeoJSON.Polygon;
  }[];
}

/**
 * 第一階段：讀取 public/data 的靜態 JSON，在前端篩選。
 * 資料格式在建置時驗證（scripts/lib/validate.ts，vite.config.ts 的 validate-data），這裡直接使用
 */
export class JsonShopRepository implements ShopRepository {
  private dataset?: Promise<ShopDataset>;
  private landmarkList?: Promise<Landmark[]>;

  constructor(private readonly baseUrl: string) {}

  private async fetchJson<T>(path: string): Promise<T> {
    const res = await fetch(`${this.baseUrl}${path}`);
    if (!res.ok) throw new Error(`資料載入失敗（${path}，HTTP ${res.status}）`);
    return res.json();
  }

  private load(): Promise<ShopDataset> {
    // 失敗時清掉快取，讓「重試」能重新 fetch
    this.dataset ??= this.fetchJson<ShopDataset>('data/shops.json').catch((e) => {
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
    const fc = await this.fetchJson<ZoneCollection>('data/zones.geojson');
    return fc.features.map(({ properties: p, geometry }) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      walkText: p.walkText,
      polygon: geometry,
      labelPoint: { lat: p.labelLat, lng: p.labelLng },
    }));
  }

  async campus(): Promise<GeoJSON.Polygon | null> {
    const feature = await this.fetchJson<GeoJSON.Feature<GeoJSON.Polygon>>('data/campus.geojson').catch(() => null);
    return feature?.geometry?.type === 'Polygon' ? feature.geometry : null;
  }

  landmarks(): Promise<Landmark[]> {
    this.landmarkList ??= this.fetchJson<Landmark[]>('data/landmarks.json').catch((e) => {
      this.landmarkList = undefined;
      throw e;
    });
    return this.landmarkList;
  }
}
