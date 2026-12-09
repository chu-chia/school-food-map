import type { Landmark, Shop, ShopQuery, Zone } from '../domain/types';

export interface ShopListResult {
  items: Shop[];
  total: number;
  generatedAt?: string;
  draft?: boolean;
}

/** list() 一律回傳「已篩選、已排序」的結果（開發文件 §6.1） */
export interface ShopRepository {
  list(query: ShopQuery): Promise<ShopListResult>;
  getById(id: string): Promise<Shop | null>;
  landmarks(): Promise<Landmark[]>;
  zones(): Promise<Zone[]>;
  /** 北商校區輪廓 */
  campus(): Promise<GeoJSON.Polygon | null>;
}
