# 開群金屬行 客戶網站

公開網址：https://kaiqunmetal.com/ （舊的 t3ekaede-beep.github.io/kaichun-metal/ 會自動轉過來）

## 外觀（2026-12 改版）

跟名片、LINE 頭像同一套：深色置中主視覺（只有名片 Logo 和大字）、黑白灰為主、深藍按鈕、細線分隔、捲動淡入。走簡約高級，不放卡通插圖和彩色漸層。
2026-12-30 加上液態玻璃：頁首、按鈕、視窗是浮著的玻璃，卡片和表單是霜面白。全部收在 `assets/glass.css`、`assets/glass.js`（排在原本樣式後面）和首頁的 `.glow`，`scripts/build.py` 拿掉那兩行就回到原本的樣子。

深色版在 `assets/dark.css`：手機或電腦設深色就自動套用，頁首的月亮／太陽可以切換，選過會記在那台裝置（`scripts/build.py` 的 `LOOK`）。改顏色時淺色、深色兩種都要看過。
原本的樣式在 `assets/site.css`，Logo 在 `scripts/build.py` 的 `LOGO`。

## 開關

- `SITE_BASE`：正式網址，預設 `https://kaiqunmetal.com/`（canonical、og、sitemap、robots.txt 都用它）。
- 場內車源：`data/inventory.json` 是從新系統抓的（`source` 是 `app`）就自動顯示。`SHOW_INVENTORY=1` 只在用舊的 Notion 資料時才需要。

## 頁面

| 頁面 | 檔案 | 內容來源 |
| --- | --- | --- |
| 首頁 | `index.html` | `src/home.html` |
| 場內車源 | `inventory.html` | `src/inventory.html`＋`data/inventory.json` |
| 常收車款 | `models.html` | `src/models.html`＋`data/models.json` |
| 客戶須知 | `guide.html` | `src/guide.html` |
| 車場介紹 | `about.html` | `src/about.html` |
| 英文版（每一頁） | `en/` 整個資料夾，跟中文同一批模板產生 | `src/en.json`（網頁文字）＋`assets/en.js`（按鈕、訊息、3D 車的字） |
| 舊的英文頁 | `en.html` | 只剩轉址，轉到 `en/index.html` |

根目錄的 `.html` 都是產生出來的，**不要直接改**。改文字就改 `src/`，再跑 `python scripts/build.py`。

## 每天怎麼更新

`.github/workflows/update.yml` 每天台灣時間 6:17 執行：

1. `scripts/fetch_catalog.py`（2026-12-10 起）：從新系統 `https://app.kaiqunmetal.com/public/catalog` 抓車款（開群帳務的車款圖鑑），寫成 `data/models.json`。「常收／偶爾收」照 Ragic 最近一年整台外銷、引擎外銷賣了幾筆。改車款資料要改工作站 repo 的 `cloudflare/src/company/catalog_seed.js`，不是 Notion。
   `scripts/fetch_inventory.py`：從新系統抓場內零件車，寫成 `data/inventory.json`。
   `scripts/fetch_notion.py` 不再跑（Notion 12/4 起不維護），留著備查。
2. `scripts/build.py`：用 `data/*.json` 和 `src/*.html` 產生網頁。
3. 資料有變就存回儲存庫，再發布到 GitHub Pages。

需要：
- 不用金鑰：新系統的兩條公開路徑不用登入，也不回個資、金額。（以前的 `NOTION_TOKEN` 不再用到，留著也沒關係。）
- Settings → Pages → Source 選 **GitHub Actions**。

新系統抓不到時，會用儲存庫裡現有的 `data/*.json` 產生網頁。

## 公開規則

- 不公開車牌、車主、電話、證件、收購價、成交價、差價、成交筆數。
- 場內車源只列「盤點＝在場內」或從車場 App 新進場、還沒盤點的車；待盤點、不在場內、取消、測試車不列。
- 一類車少於 5 台時不列清單，顯示「整理中」。
- 車款照片用車款圖鑑裡的維基共享資源照片，每張都附出處連結。

## 2026-12-09 加的功能

- `ask.html` 線上詢價：買零件（點 3D 車或用清單選零件）、賣報廢車估價、文件檢查清單、查報廢進度。都是組好 LINE 訊息讓客人送出，不存客人資料。
- `models/*.html`：每款常收車款一頁（讓 Google 搜得到），由 `scripts/build.py` 產生。
- 點車選零件：`assets/car.js`、`assets/car.css`，圖在 `assets/car/`（用 Blender 事先算好，約 11 MB，看到哪個角度才抓）。打開「買零件」才載入，載不到就自動打開原本的清單。零件名稱和選項跟清單共用 `scripts/build.py` 的 `PARTS`；要加新零件，車上也要重新算圖（模型在 Mac「官網3D圖／可以點的車」）。
- 車子交給我們以後（2026-12-22，首頁 `#after`）：15.6 秒的短片＋四個步驟，`assets/after.js`、`assets/after.css`，影片和照片在 `assets/after/`。快捲到才下載（約 2 MB），看得到才播。改文字改 `src/home.html`；四段從第幾秒開始寫在 `data-t`，換影片要一起改。影片是 Blender 算的，原始檔在專案檔案 `customer-site/after-film-1222/src/`（film.py 算圖、encode.sh 接起來）。
- 營業中／休息中：照台灣時間在瀏覽器算（`assets/site.js`）。國定假日寫「先用 LINE 問」，日期在同一段的 `HOLIDAYS`，**現在只列到 2027 年，每年要補下一年**。確定有開的假日從 `HOLIDAYS` 拿掉，改寫在 `OPEN_DAYS`（例：2027/1/1）。
- 場內車源改接新系統：`scripts/fetch_inventory.py` 抓 `https://app.kaiqunmetal.com/public/inventory`，抓得到就自動顯示。
- 報廢進度查詢、按鈕計數走新系統的 `/public/status`、`/public/hit`（yard-field-app 的 `cloudflare/src/public.js`）。
- 流量統計：Cloudflare Web Analytics（`CF_BEACON`），在 Cloudflare 後台「Web Analytics」看。

## 2026-12-29 當客人試用後改的

- 電腦按「用 LINE 傳」：LINE 帶訊息的網址只有手機能用，電腦會跑到 LINE 首頁。改成跳出條碼（`assets/qr.js`，自己產生、不連外部服務），手機掃了開 `line.html`，同一段訊息已經在那裡，按一下打開 LINE。訊息放在網址 `#` 後面，不會送到伺服器。
- 場內車源：可以打字找（車款、年份、品牌中文、叫法），每台多「挑零件」，帶車款、年份、場內編號到線上詢價。圖鑑沒填車型的車放「其他」。
- `404.html`：網址打錯時看到的頁面，連結從根目錄寫。`line.html`、`404.html` 都不給 Google 收。
- `site.css`、`site.js`、`qr.js`、`car.js`、`car.css` 的網址會自動帶版本號，改了客人馬上看到新的。

## 2026-12-31 每一頁都能切換英文

- 右上角「EN／中文」在同一頁切換，位置、填到一半的資料都留著。選過的語言記在瀏覽器（localStorage `kq-lang`），換頁也是同一種。
- 對象是**住在台灣的外國人**（Tommie 12/31）。零件不寄國外。所有規定跟中文頁一樣，沒有多答應什麼。
- 中文還是只寫在 `src/*.html`、`scripts/build.py`、`assets/*.js`。英文是對照表：左邊中文、右邊英文，放在 `src/en.json` 和 `assets/en.js`。
- **改了中文、英文沒跟上，`build.py` 會停下來列出缺哪幾句**，網站先維持舊的那一版。補上英文再跑一次就好。每天自動更新的車款資料不會因此停住。
- 英文裡的 `[[中文]]` 會把中文一起秀出來，用在文件名稱（行照、印章），客人可以拿給別人看。`data-only="zh"`、`data-only="en"` 的段落只出現在那一種語言。
- 英文頁送出的 LINE、WhatsApp 訊息中英並排，同事看中文就知道要什麼。
- 外國車主帶居留證：照公路局「車輛報廢」的說明（https://www.thb.gov.tw/cp.aspx?n=168 和英文問答 News_Toggle.aspx?n=872&sms=13071）。
- 舊網址 `/en`、`/en#parts` 還能用，會轉到新的頁面。
