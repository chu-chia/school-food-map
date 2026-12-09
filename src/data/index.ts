import { JsonShopRepository } from './JsonShopRepository';
import type { ShopRepository } from './ShopRepository';

// 日後 VITE_DATA_SOURCE=api 時改用 ApiShopRepository（M6）
export const shopRepo: ShopRepository = new JsonShopRepository(import.meta.env.BASE_URL);
