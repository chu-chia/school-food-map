import type { OpenStatus, PriceTier, ShopTag, ShopType, ZoneId } from './types';

export { PRICE_TIERS, SHOP_TAGS, SHOP_TYPES, ZONE_IDS } from './types';

// 顏色見開發文件 §2.1；darkColor 用於深色模式
export const priceInfo: Record<
  PriceTier,
  { label: string; range: string; symbol: string; color: string; darkColor: string; min: number; max: number }
> = {
  g: { label: '銅板', range: '$0–149', symbol: '$', color: '#2E8B57', darkColor: '#4CC285', min: 0, max: 149 },
  y: { label: '日常', range: '$150–299', symbol: '$$', color: '#D99A00', darkColor: '#F2C230', min: 150, max: 299 },
  o: { label: '小奢侈', range: '$300–599', symbol: '$$$', color: '#E0662B', darkColor: '#FF8A55', min: 300, max: 599 },
  r: { label: '聚餐', range: '$600 以上', symbol: '$$$$', color: '#C62D3A', darkColor: '#FF5F6D', min: 600, max: Infinity },
};

export const typeLabels: Record<ShopType, string> = {
  meal: '正餐',
  snack: '小吃',
  breakfast: '早餐',
  fastfood: '速食',
  cafe: '咖啡',
  drink: '飲料',
  dessert: '甜點',
};

export const zoneLabels: Record<ZoneId, string> = {
  A: '校門周邊',
  B: '華山市場',
  C: '華山文創',
  D: '忠孝新生',
  E: '台北車站',
};

export const tagLabels: Record<ShopTag, string> = {
  'cash-only': '只收現金',
  'credit-card': '可刷卡',
  'mobile-payment': '行動支付',
  'dine-in': '可內用',
  'takeout-only': '僅外帶',
  'power-outlet': '插座',
  wifi: 'Wi-Fi',
  queue: '要排隊',
  reservation: '可訂位',
  'minimum-charge': '有低消',
  'time-limit': '限時用餐',
  'study-friendly': '適合讀書',
  'group-friendly': '適合聚餐',
  'late-night': '宵夜',
  'vegetarian-friendly': '素食友善',
  michelin: '米其林推薦',
  'student-discount': '學生優惠',
};

/** 篩選面板顯示的標籤群組（§2.4） */
export const tagGroups: { label: string; tags: ShopTag[] }[] = [
  { label: '付款', tags: ['cash-only', 'credit-card', 'mobile-payment'] },
  { label: '用餐方式', tags: ['dine-in', 'takeout-only'] },
  { label: '設施', tags: ['power-outlet', 'wifi'] },
  { label: '規則', tags: ['queue', 'reservation', 'minimum-charge', 'time-limit'] },
  { label: '特色', tags: ['study-friendly', 'group-friendly', 'late-night', 'vegetarian-friendly', 'michelin', 'student-discount'] },
];

export const weekdayLabels = ['日', '一', '二', '三', '四', '五', '六'] as const;

export const openStatusLabels: Record<OpenStatus, string> = {
  open: '營業中',
  'closing-soon': '即將打烊',
  closed: '休息中',
  'day-off': '今日公休',
  'hours-unknown': '營業時間未確認',
  'temporarily-closed': '暫停營業',
};
