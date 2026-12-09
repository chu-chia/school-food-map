# 北商周邊美食地圖

規格見 `北商美食地圖 開發文件 v2.0.md`。目前進度：M0–M5 完成；店家資料為 926 間**草稿**（尚未實地確認）。

## 指令

```bash
npm install
npm run dev            # 開發伺服器 http://localhost:5173
npm test               # 單元測試
npm run test:tz        # 在 UTC 與紐約時區各跑一次（確認營業時間判斷不受電腦時區影響）
npm run validate:data  # 驗證 public/data 的 JSON
npm run data:fetch-osm # 從 OpenStreetMap 重抓候選店家 → data/osm-candidates.csv
npm run data:import    # 試算表 CSV（data/shops.csv）→ public/data/shops.json；加 --dry-run 只檢查
npm run routes:build   # 計算北商正門到每間店的步行路線 → public/data/routes/（匯入新資料後要重跑）
npm run zones:build    # 產生區域範圍 zones.geojson 與北商校區輪廓 campus.geojson
npm run build          # 型別檢查 + 正式建置
npm run build:pages    # 建置並產生 404.html（GitLab Pages 用；CI 會自動執行）
npm run demo           # 自動操作本機網站示範功能，錄介紹影片用（會自動啟動開發伺服器；參數見 scripts/demo-tour.ts 開頭）
```

## 網站結構

頂部導覽列中間是兩個主要功能，右上角是亮／暗切換與「⋯」選單（學生小撇步、關於）。

- **地圖**（`/`、`/shop/:id`）：左側搜尋與常用條件（價位、營業中、收藏），區域／類型／標籤收在「篩選」裡；點店家在清單旁開資訊面板
- **轉盤**（`/wheel`）：今天吃什麼？候選來源可選「依條件」（價位、區域、類型、只抽營業中）、「我的收藏」或「匯入清單」（Google 地圖已儲存清單匯出的 CSV，最多 500 筆，只在瀏覽器讀取）；抽中後可直接在地圖上看或導航，並記錄最近 10 次結果
- 轉盤的角度計算在 `src/domain/wheel.ts`：先決定結果再算旋轉角度，保證指針指的就是結果（原始版本以 0° 計算但指針在正上方，會差 90°）

## 已完成
- **資料**：v2 資料模型與 zod 驗證（互斥標籤、價位與平均花費一致、座標範圍、id 重複…）
- **營業狀態**：跨日、午休、每月第 N 個星期幾公休、例外日期、24 小時、時間未確認、暫停營業
- **篩選**：價位、區域、類型、標籤（AND）、關鍵字、營業中、排序；全部寫在網址，可分享
- **網址**：無效參數自動忽略並改寫網址；`/shop/:id` 可直接開啟與重新整理；上一頁回到原篩選
- **清單**：依區域分組、營業狀態徽章、空結果／載入中／錯誤／找不到店家畫面
- **資訊卡**：營業時間表、標籤、小撇步、Google／Apple 地圖導航、資料過期提示
- **地圖**：3D 建築、2D／3D 切換、價位顏色＋`$`、群集、地標、點選同步、WebGL 不支援時只顯示清單
- **手機**：地圖全螢幕＋可展開的底部面板
- **學生小撇步頁**：讀書地點、宵夜、只收現金、排隊、週日公休、素食，由資料自動計算；學長姐建議寫在 `src/content/site.ts`
- **關於頁**：課程背景、團隊成員（`src/content/site.ts`）、資料來源與 OSM 授權、隱私說明
- **區域範圍**：A–E 以半透明色塊與虛線邊界標在地圖上（在 3D 建築下方），可隱藏；篩選某區時地圖移到該區並加深顯示。範圍依各區中心點自動劃分（與自動分區規則一致），想依街道調整可用 geojson.io 編輯 `public/data/zones.geojson`
- **北商校區**：依 OSM 校區輪廓在地面標出底色
- **簡化底圖**：底圖只保留路名、單行道箭頭、火車／捷運站、景點與商店（含便利商店）；醫院、廁所、公車站牌、道路編號、底圖內建的餐飲圖示等都隱藏（`src/components/map/basemap.ts` 的 `KEEP_POI_CLASSES` 可調整）
- **步行路線**：從北商正門（OSM 上的濟南路一段 321 號大門）出發，用 OSM 道路資料在本機計算最短路徑，不需要 API 金鑰（開發文件原規劃用 OpenRouteService）
- **我的位置**：按下地圖的定位按鈕才會要求權限；取得後可「離我最近」排序、卡片顯示距離；位置只存在記憶體
- **學長精選**：名單在 `src/content/picks.ts`（id＋選填的推薦理由）；左側「學長精選」按鈕篩選（網址 `?pick=1`，名單空的時候不顯示按鈕），卡片與資訊面板顯示徽章與推薦理由；`validate:data` 會檢查 id 是否存在
- **收藏**：星號按鈕，存在瀏覽器（localStorage）；「只看收藏」篩選
- **深色模式**：跟隨系統／淺色／深色，地圖也會換成深色底圖（深色底圖沒有內建 3D 建築，由程式補上）
- **照片**：資料有 `photos` 時在資訊卡顯示並標示攝影者
- **部署**：`.gitlab-ci.yml` 推到預設分支就會檢查並部署到 GitLab Pages，支援子路徑與直接開啟店家網址

## 發布到網路（Netlify，拖曳上傳）

不需要 git 或 GitLab，電腦關機後網站照常運作。

1. `npm run build:netlify`：驗證資料 → 型別檢查 → 建置，產生 `dist/` 資料夾
2. 第一次：到 https://app.netlify.com/drop 登入（或註冊）後，把整個 `dist` 資料夾拖到頁面上，完成後會得到一個 `https://xxxx.netlify.app` 網址；可在 Site configuration → Change site name 改成好記的名字
3. 之後更新：重新執行步驟 1，到該網站的 **Deploys** 頁面，把新的 `dist` 資料夾拖到「Drag and drop your site output folder here」區塊

相關設定都在 `public/` 裡，建置時會一起複製到 `dist/`：
- `_redirects`：直接開啟 `/shop/xxx`、`/tips` 等網址時回傳網站首頁，由網站自己處理路由
- `_headers`：`assets/` 的程式檔（檔名含內容雜湊）永久快取，再次開啟網站不必重新下載；資料檔每次照常檢查更新
- `robots.txt` 與 `index.html` 的 `noindex`：資料尚在草稿階段，暫不讓搜尋引擎收錄；資料確認完成、要正式公開時再移除

## 店家資料
填寫流程與欄位說明見 [`data/README.md`](data/README.md)。

## 注意
- `public/data/shops.json` 是 OSM 候選清單的**草稿**：價位依類型估計、介紹為套版文字，上線前要實地確認。
- 北商校門與地標座標是概略值，待實地確認（開發文件 §17）。
- MapLibre 固定用 v5（`^5`）：v6 在 Vite + react-map-gl 8 下曾出現 worker 載入失敗，升級前要先實測。
- 瀏覽器分頁在背景時，地圖不會繪製（Chrome 會暫停背景分頁），測試地圖要讓視窗在前景。

## 程式結構
- `src/domain/`：型別、標籤、篩選、營業時間、網址狀態、距離（純函式，有單元測試）
- `src/data/`：zod schema、`ShopRepository` 介面與 JSON 實作
- `src/hooks/`：`useFilters`（網址狀態）、`useFilteredShops`（地圖與清單共用的結果）
- `src/components/`：map、filters、shop、states
- `tests/unit/`：單元測試；`scripts/validate-data.ts`：資料驗證
