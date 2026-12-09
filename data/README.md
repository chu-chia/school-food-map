# 店家資料填寫說明

## 流程

1. `osm-candidates.csv` 是從 OpenStreetMap 抓來的候選店家（約 900 間），能自動取得的欄位已先填好。
2. 匯入 Google 試算表：檔案 → 匯入 → 上傳 → 選「取代目前的工作表」。
3. 分工實地走訪。要收錄的店在 `include` 欄填 `v`，並補齊下方「必填」欄位。
4. 完成後：檔案 → 下載 → CSV，存成 `data/shops.csv`。
5. 執行 `npm run data:import`。有錯誤時會列出**試算表列號**與原因，修正後重新下載再匯入。
   - 資料還沒實地確認時加 `--draft`：會清空確認日與確認人，網站顯示「資料尚未實地確認，價位為估計值」。
   - 匯入後執行 `npm run routes:build` 重新計算步行路線與步行時間。
   - 目前網站上的 926 間就是用 `npm run data:import -- data/osm-candidates.csv --draft` 匯入的草稿。

> 想重新抓候選清單：`npm run data:fetch-osm`（會覆蓋 `osm-candidates.csv`，不影響 `shops.csv`）

## 欄位

| 欄位 | 必填 | 說明 | 範例 |
|---|---|---|---|
| include | ✓ | 要收錄填 `v`，其他列會被忽略 | `v` |
| todo | | 自動列出這間店還要確認的項目，填完可以清掉，匯入時忽略 | `價位、描述、地址` |
| check_url | | 點開直接在 Google 地圖查看這間店，方便人工確認，匯入時忽略 | |
| id | ✓ | 英文小寫＋數字＋連字號，不可重複。自動產生的 `osm-n123…` 可改成好記的名字 | `liu-shandong` |
| name | ✓ | 店名 | `劉山東牛肉麵` |
| branch | | 分店名 | `站前店` |
| types | ✓ | 類型代碼，可多個，第一個是主要類型：`meal` 正餐、`snack` 小吃、`breakfast` 早餐、`fastfood` 速食、`cafe` 咖啡、`drink` 飲料、`dessert` 甜點 | `cafe,dessert` |
| price | ✓ | 價位：`g` 0–149、`y` 150–299、`o` 300–599、`r` 600 以上 | `y` |
| averageSpend | | 每人平均花費（數字），要落在 price 的範圍內 | `240` |
| priceNote | | 價格補充 | `一碗約 $240` |
| zone | ✓ | 區域 `A`–`E`，已依位置自動判斷，請確認 | `E` |
| lat / lng | ✓ | 座標，**不要從 Google 地圖複製**；已從 OSM 帶入 | `25.04571` |
| address | ✓ | 地址；OSM 沒有的要自己補 | `臺北市中正區開封街一段14巷2號` |
| tags | | 標籤代碼，見下表 | `cash-only,queue` |
| hours | | 營業時間簡寫，見下方 | `1-5 11:00-14:00,17:00-21:00 \| 6 11:00-21:30` |
| hoursStatus | | `verified` 實地確認過、`estimated` 未確認、`unknown` 完全不知道 | `verified` |
| monthlyClosures | | 每月固定公休：「星期:第幾個」，`-1` 是最後一個，多組用 `;` 分隔 | `1:1,3` |
| closedDates | | 特定日期公休，逗號分隔 | `2026-10-10,2027-02-16` |
| hoursNote | | 不規則營業的說明 | `售完為止` |
| description | ✓ | 一兩句介紹，**自己寫**，不要複製 Google 評論 | |
| tips | | 小撇步，多條用 `\|` 分隔 | `可兩人分一碗 \| 11:30 前人少` |
| status | | `active` 營業中（預設）、`temporarily-closed` 暫停營業、`closed` 已歇業 | |
| googlePlaceId | | Google 的 place_id（條款允許保存），填了導航會更準 | |
| updatedAt | | **實地確認**的日期 `YYYY-MM-DD`；沒去確認就留空，網站會標示「尚未實地確認」 | `2026-10-01` |
| verifiedBy | | 實地確認的組員 | `小明` |
| osm_* / walk_m | | 參考資訊，匯入時忽略。`osm_hours` 是 OSM 原始營業時間，`hours` 空白時可參考 | |

### 營業時間簡寫

星期用數字，**0 = 日**、1 = 一 … 6 = 六；不同時段用 `|` 分隔，後面的會覆蓋前面同一天。

| 寫法 | 意思 |
|---|---|
| `1-5 11:00-14:00,17:00-21:00` | 週一到週五，中午與晚上兩段 |
| `0-6 07:00-15:00` | 每天 |
| `5-6 18:00-02:00` | 週五、週六營業到隔天凌晨 2 點 |
| `0-6 00:00-24:00` | 24 小時 |
| `1,3,5 10:00-20:00` | 只有週一、三、五 |
| `0-6 11:00-21:00 \| 3 休` | 每天營業，但週三公休 |

### 標籤代碼

| 群組 | 代碼 |
|---|---|
| 付款 | `cash-only` 只收現金、`credit-card` 可刷卡、`mobile-payment` 行動支付（`cash-only` 不可和另外兩個並存） |
| 用餐 | `dine-in` 可內用、`takeout-only` 僅外帶（兩者擇一） |
| 設施 | `power-outlet` 插座、`wifi` Wi-Fi |
| 規則 | `queue` 要排隊、`reservation` 可訂位、`minimum-charge` 有低消、`time-limit` 限時用餐 |
| 特色 | `study-friendly` 適合讀書、`group-friendly` 適合聚餐、`late-night` 宵夜、`vegetarian-friendly` 素食友善、`michelin` 米其林推薦、`student-discount` 學生優惠 |

## 資料來源與授權

- 候選清單來自 OpenStreetMap（ODbL 授權）。網站地圖角落已標示「© OpenStreetMap contributors」；關於頁（M3）也要註明店家資料部分來自 OSM。
- 不要從 Google 地圖複製資料或座標（開發文件 §9.1）。可以用 `check_url` 開 Google 地圖**參考**（例如確認店還在不在），但描述要自己寫、營業時間以實地確認為準，也不要用程式自動抓 Google 地圖。
