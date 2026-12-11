# SBPalpha

政大校園公車 1、2、3 路的即時發車頁：下一班時間、排隊位置、停靠站，以及平日／假日班表與乘車規定。

網站：https://rnccu.github.io/SBPalpha/（GitHub Pages 啟用後）

政大學生會 NCCUSA 製作。

## 技術

React 19、Tailwind CSS v4、[coss ui](https://coss.com/ui)（Base UI）。`npm run build` 會輸出單一檔案 `dist/index.html`，字型從 jsDelivr 載入。

## 使用

```bash
npm install
npm run dev      # 本機預覽
npm run build    # 產生 dist/index.html
```

品牌範本頁：`ENTRY=specimen.html OUT=dist-spec npm run build`

卡片示範頁（`demo/`）：原始碼在 `src/demo/`，改完執行 `npm run build:demo`，會把編譯好的單一檔案寫進 `public/demo/index.html`，再一起提交。玻璃元件是 [Liquid Glass UI](https://github.com/bilalgursen/liquid-glass)（MIT），原封不動放在 `src/components/liquid-glass/`，不要直接改裡面的檔案，只用 props 和 className 調整。唯一的本地修補是 `glass-badge.tsx` 的 `paused` 屬性（滑動中讓標籤的流動停住但維持玻璃，不卸載），升級套件時要記得保留。

## 部署

推到 `main` 後，`.github/workflows/deploy.yml` 會自動建置並發佈到 GitHub Pages。第一次要到 repo 的 Settings → Pages，把 Source 設成 GitHub Actions。

## 測試版

在網址加 `?test`，或把 `src/App.tsx` 的 `TEST_MODE` 改成 `true`，會出現可調時間與平日／假日的測試面板。

## 即時動態

`src/live.ts` 每 10 秒從臺北市公車動態資訊開放資料（`GetBusData`、`GetBusEvent`）讀取校車位置，標在「即時班次」的停靠站旁。停靠站列出完整路線（去程接返程）。車停在 A 站：A「停靠中」，B、C「即將進站」；車離開 A 往 B：B「進站中」，C「即將進站」。

- 路線上有車在跑：一律標藍並自動展開（班表上已收班、車還在跑最後一趟時也一樣）；沒有車但即將發車：標藍不展開（1 路機動發車沒有「即將發車」，沒車就是白色）。
- 使用者手動開合過的路線照使用者的，直到該路線「有車／沒車」的狀態改變，才回到自動規則。
- 展開時，路線列右側顯示「去程」或「返程」，以路線上進度最靠前的那台車為準。
- 停在站上的車不會產生新紀錄，所以「停靠中」不設期限；離站超過 10 分鐘沒有抵達下一站才不顯示。偶爾抓取失敗時沿用 1 分鐘內的上一筆資料。

- 只在有路線營運、頁面在前景時抓取；抓不到或瀏覽器不支援 `DecompressionStream` 時，頁面照原本的班表顯示。
- 用車子所在的站牌 ID 判斷路線與方向，不用車牌（同一輛車一天內會換路線）。站牌 ID 取自 nccu.5284.com.tw，3 路下山的「行政大樓（風雩樓）」「達賢圖書館」視為抵達行政大樓。
- 不使用開放資料的車上人數、擁擠度（數值不會變動）與車輛規格（與總務處公告不符）。
- 測試模式（`?test`）改用模擬位置。
- 總務處更改路線或站點時，要同步更新 `src/live.ts` 的 `STOP` 對照表。

## 更新班表

班表只在 `src/data.ts`。總務處公告新學期班表時，改 `BUS_DATA`（即時班次用）與 `INFO`／`INFO_WK`（班次資訊用），並更新 `SOURCE_URL`。

## 檔案

- `src/data.ts`：班表、停靠站、行駛路線
- `src/logic.ts`：下一班、排隊位置、自動展開規則
- `src/live.ts`：即時動態
- `src/App.tsx`：頁面
- `src/styles.css`：政大品牌 token
- `src/components/ui/`：coss ui 元件
- `DESIGN.md`：設計規範
