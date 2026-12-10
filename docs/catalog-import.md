# 平台批次匯入（管理員）

`/admin/platforms` →「批次匯入」。把一份**已經確認過**的小清單（JSON，一次最多 100 筆）變成「待審核」平台，之後照一般流程審核、合併或拒絕。匯入本身不會讓任何平台上架。

## 原則

- **不抓取、不生成**：系統不會連到任何網址。每筆都要附上你查證過的官方頁面 `sourceUrl`，只當來源紀錄保存。
- **圖示要有授權**：匯入不接受圖示網址（`iconUrl` 會被略過並提示）。只有記錄了 `icon.license` 的平台，才能在審核視窗用既有的「上傳圖示」加入圖示；沒有記錄的，上傳 API 會拒絕。
- **先預覽再匯入**：預覽列出每一筆的結果；修改內容後必須重新預覽。真正匯入時伺服器會依當下資料庫重新比對，結果以匯入回傳的表格為準。
- **可以重複匯入**：同一份檔案再匯入一次不會新增任何東西。

## 格式

```json
{
  "batchLabel": "2026-12 使用者核可清單",
  "entries": [
    {
      "name": "平台名稱",
      "aliases": ["其他寫法"],
      "sourceUrl": "https://…",
      "categoryId": "可省略，預設 uncategorized",
      "activityDescription": "可省略",
      "acceptsPlainCode": true,
      "acceptsReferralUrl": false,
      "codePattern": "[A-Z0-9]{6}",
      "codeExample": "ABC123",
      "codeHint": "6 碼英數",
      "icon": { "license": "press-kit", "sourceUrl": "https://…", "note": "可省略" }
    }
  ]
}
```

也可以直接給 `entries` 陣列。欄位規則與後台編輯相同（名稱 60 字內、正規表示式要能編譯、範例要符合規則、分類必須存在）；布林值要寫 `true`/`false`，不能加引號。

`icon.license` 只接受：`own-work`、`written-permission`（必須在 `note` 註明授權人與日期）、`press-kit`、`cc0`、`cc-by`，而且一定要有 `icon.sourceUrl`（授權出處）。

## 每筆的結果

| 結果 | 意思 |
|---|---|
| 將新增為待審核 | 會建立 `pending` 平台，附來源資料與別名 |
| 批次內重複 | 名稱或別名（不分大小寫、空白）與檔案中前面某筆相同 |
| 已有此平台 | 名稱或別名已屬於現有平台（任何狀態，包括已拒絕）——要補資料請直接編輯那個平台 |
| 已匯入過 | 之前匯入的同一筆；即使後來被改名、合併或拒絕也認得出來 |
| 將更新來源資料 | 之前匯入過，但 `sourceUrl` / `icon` 不同：只更新來源與圖示授權（已合併的平台除外），平台內容不變 |
| 資料有誤 | 不會匯入，說明欄列出原因 |

名稱與現有平台只差空白或符號（例如 `Shopmart` / `Shop-Mart`）時仍會新增，但會提示：審核時若是同一個平台請用「合併」。

## 資料庫

需要先套用 `db/migrations/2026-12-11-catalog-import.sql`（新增 `referral_platform_imports`）。平台管理頁與圖示上傳都會讀這張表，**未套用前這兩個頁面會出錯**。`db/schema.sql` 尚未同步。

## 測試

```
node --test tests/catalogImport.test.mjs
```

只測規劃邏輯（驗證、去重、重複匯入），不需要資料庫。`tests/fixtures/catalog-import.synthetic.json` 是虛構資料（example.com），不要匯入正式環境。
