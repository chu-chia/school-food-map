// 試算表欄位（開發文件 §9.3）；候選清單與匯入腳本共用
// 前面是需要人工填寫或確認的欄位，後面 osm_* 是參考資訊，匯入時忽略

export const SHEET_COLUMNS = [
  'include', // 要收錄就填 v
  'todo', // 待確認項目（自動產生，僅供參考）
  'check_url', // 在 Google 地圖開啟這間店，供人工確認；不可把 Google 的資料複製進來
  'id',
  'name',
  'branch',
  'types',
  'price',
  'averageSpend',
  'priceNote',
  'zone',
  'lat',
  'lng',
  'address',
  'tags',
  'hours',
  'hoursStatus',
  'monthlyClosures',
  'closedDates',
  'hoursNote',
  'description',
  'tips',
  'status',
  'googlePlaceId',
  'updatedAt',
  'verifiedBy',
  'osm_hours',
  'osm_cuisine',
  'osm_url',
  'walk_m',
] as const;

export type SheetRow = Record<(typeof SHEET_COLUMNS)[number], string>;

export const INCLUDE_VALUES = new Set(['v', 'V', 'y', 'Y', '1', '✓', '✔', 'TRUE', 'true', '是']);
