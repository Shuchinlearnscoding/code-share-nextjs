# Code Review + Bug Backlog — InviteBee

日期：2026-12-08
**審查對象：`origin/main`（= 線上 `xtjs-rswo.vercel.app` 跑的版本）**

> ⚠️ 本機 `main` 比 `origin/main` **落後 6 個 commit**（本機停在 2026-08-03，遠端是 2026-10-13）。
> 落後的那幾個 commit 包含 `8a2e167 fix(manageCode): wire up real invite-code backend`、
> `fe617f2 feat(admin): add DB-backed homepage banner management`、`fbaaa96 fix(auth): redirect
> signed-in users away from login/signup`。本文件已全部改以 `origin/main` 為準。
> **動工前請先 `git pull`。**
>
> ```bash
> git pull --ff-only origin main
> ```

---

## A. `origin/main` 已經修好的（本機版本沒有的）

| 項目 | 狀態 |
| --- | --- |
| 邀請碼 CRUD 真實後端 | ✅ `app/api/referrals/mine/route.js` + `[id]/route.js`，所有 query 都帶 `user_id`，只能動自己的碼 |
| 每平台上限 2 組 | ✅ 後端 `createUserInviteCode` 擋（非只靠前端文案） |
| 刪除 | ✅ soft delete（`status = 'deleted'`），不是真刪 |
| 平台下拉選單接 DB | ✅ 用 `optgroup` 依 `categoryName` 分組 |
| admin 權限 | ✅ `lib/adminAuth.js` 以 `ADMIN_EMAILS` 白名單判定，不再是「有登入就能進」 |
| admin 後台內容 | ✅ 首頁輪播圖片管理（新增/編輯/排序/預覽/上傳） |
| 已登入還能進 login/signup | ✅ `app/auth/GuestOnly.js` 會導走 |
| 首頁查無結果 | ✅ `displayResult()` 會顯示「找不到」區塊，不再整塊消失 |

---

## B. 測試回報的 Bug（LINE 群組，已逐條對照 `origin/main` 程式碼）

### B1. 「更新活動資訊」填了會被丟掉 — 確認為 Bug 🔴
Modal 有 `description` 欄位（`formData.description`），但 `handleSubmit` 送出的 body 只有
`platformId / platformName / code / expiresAt`，**`description` 從頭到尾沒被送到 API**，
後端 `createUserInviteCode` 也沒有接這個參數。

測試者那段很長的悠遊付活動說明（「2026.12.31前新會員完成註冊悠遊付立即獲得50元禮包…」）
是直接被丟棄的，而且畫面不會有任何提示。

> 註：活動說明目前存在 `referral_platforms.activity_description`（平台層級），
> `invite_codes` 沒有對應欄位。要支援「每組碼各自的活動說明」需要先加欄位。

檔案：`app/manageCode/page.js` handleSubmit、`lib/referralData.js: createUserInviteCode`

### B2. 連續按兩次新增會產生重複邀請碼 — 確認為 Bug 🔴
兩個成因：
1. **後端沒有唯一約束**。`invite_codes` 沒有 `unique (user_id, platform_id, code)`，
   同一組碼可以重複插入。
2. **「每平台 2 組」是 read-then-insert**：先 `select count(*)` 再 `insert`，兩個並發請求
   會同時讀到 count=1 然後都寫入 → 可以突破 2 組上限。

前端雖然有 `submitBtn.disabled = true`，但那是直接改 DOM（React 不知情），不是可靠的防護。

修法：加 DB 唯一約束 + 用 `insert ... where (select count(*) ...) < 2` 或在 transaction 內
`select ... for update`；前端改用 React state 控制 disabled。

### B3. 「新增後不會跳出去」（Modal 不關） — 部分修復，需回歸測試 🟡
`origin/main` 的 `handleSubmit` 成功後**有**呼叫 `closeModal()`。測試者回報的時間點（10/19）
晚於 `8a2e167`，所以有兩種可能：
- (a) 當時線上還是舊 build；
- (b) POST 其實失敗了（例如超過 2 組回 409），走進 `catch` → 只跳 alert、Modal 不關，
  使用者以為沒成功就再按一次 → 正好導致 B2 的重複。

(b) 的機率高，且 (b) 本身也是 UX 問題：失敗訊息是右上角會自己消失的小 toast，
使用者在 Modal 裡看不到。**建議把錯誤訊息顯示在 Modal 內。**

### B4. 已登入後首頁仍顯示「立即註冊」 — 確認為 Bug 🔴
`app/components/HomeBanner.js` 的 `FALLBACK_SLIDES` 第一張 `avatar-wall` 無條件渲染
`banner.avatarWall.cta`（= 立即註冊）。`GuestOnly` 只處理「已登入誤入 login/signup 頁」，
不影響這顆 CTA。只有 `member-card` 那張會看 session，而且只用在點擊導向。

修法：banner slide 依 `session.data?.user` 切換文案與目的地（已登入 → 「上傳邀請碼」→ `/manageCode`）。

### B5. 平台選單無法輸入搜尋、順序混亂 — 確認為 UX 問題 🟠
新增邀請碼的平台選擇是原生 `<select>` + `optgroup`，**沒有搜尋**。排序沿用
`listReferralPlatforms` 的 `order by p.is_popular desc, p.category_id asc, p.name collate "C" asc`
—— `collate "C"` 是位元組排序，中文平台名等於**沒有排序**，英文大小寫也會分開排，
所以使用者看到的就是「沒有規律」。目前有 61 個平台，只會越來越難找。

修法：換成可搜尋的 combobox（輸入即過濾），DB 端改 `collate "zh-TW"` 或加一個
`sort_key`（拼音/筆畫）欄位。

### B6. 「平台跟類別要分開」 — 需求確認 🟠
目前類別只是 `optgroup` 的標籤。建議改成兩段式：先選類別 → 再選平台（或搭配 B5 的搜尋框），
手機上的原生 select 長清單特別難用。

---

## C. 新功能需求（你列的 7 項）

| # | 需求 | 現況 | 備註 |
| --- | --- | --- | --- |
| 1 | 各平台的邀請碼**格式規則**（6 位英數 / 8 位純英文 / 網址…） | ❌ 無 | 見下方 C1，**目前的輸入處理會直接吃掉網址** |
| 2 | 新增邀請碼時可搜尋平台 | ❌ 無 | = B5 |
| 3 | 設定越多平台 → 被推薦頻率越高 | ❌ 無 | 見下方 C3，**UI 已經在宣稱有這功能了** |
| 4 | 自有網域 + SEO | ❌ 無 | 見下方 C4 |
| 5 | report 幾次後自動暫時下架 | ✅ 已完成（2026-12-08） | 見下方 D1 與「已完成的修正」 |
| 6 | 分潤網址轉換器 | ❌ 無 | 與 C1 相關：資料庫早就有 `referral_url` 欄位但一筆都沒有 |
| 7 | APP 化 | — | 另案、另計價 |

### C1. 格式規則 —— 目前的輸入框會破壞網址型邀請碼 🔴
`handleInviteCodeChange` 現在是：
```js
const value = e.target.value.toUpperCase();
const cleaned = value.replace(/[^A-Z0-9]/g, '');
```
**強制轉大寫 + 砍掉所有非英數字元**。後果：
- 貼上 `https://invite.example.com/r/abc-123` 會變成 `HTTPSINVITEEXAMPLECOMRABC123`；
- 區分大小寫的邀請碼（多數推薦碼都是）會被改壞；
- 含 `-` `_` 的碼也會被改壞。

而且 POST body 根本沒有 `referralUrl` 欄位，所以**使用者現在無法提交任何網址型推薦連結**，
即使 `invite_codes.referral_url` 與 `display_type` 欄位早就存在（目前 18 筆碼裡
`referral_url` 是 0 筆）。

建議做法：在 `referral_platforms` 加 `code_pattern`（regex）+ `code_example` + `input_type`
（code / url / both），前端依平台套用驗證與提示，後端再驗一次（前端驗證不能當作驗證）。
這一項做完，第 6 項（分潤網址轉換器）才有地方落地。

### C3. 「貢獻越多、被推薦越多」目前是空頭支票 🟠
`matchReferralCode` 是純 `order by random()`，沒有任何權重。但 UI 上已經寫了：
- 首頁 banner：「輸入越多不同平台邀請碼，被排到前面的機率越高唷！」+ 假的「目前排名 #128」
- manageCode 警告區：「設置越多不同平台的邀請碼，被推薦的機率越高」

也就是說**現在對使用者的承諾是假的**。要嘛盡快實作加權（例如用
`getUserReferralStats` 的 `platformCount` 當權重做 weighted random），要嘛先把文案拿掉。

### C4. SEO 目前完全沒有基礎 🟠
除了網域之外，程式面缺的有：
- 全站只有 `app/layout.js` 有 metadata，**沒有任何頁面 export metadata**，
  所以 `title.template`（`%s | InviteBee`）從未生效，每頁 `<title>` 都一樣；
- 沒有 `sitemap.ts`、`robots.ts`、canonical、Open Graph / JSON-LD；
- `<html lang>` 寫死 `zh-TW`，切日文後實測仍是 `zh-TW`、`<title>` 仍是中文；
- 首頁是 `dynamic = 'force-dynamic'`（每次 SSR），平台頁也不存在——
  **目前沒有「每個平台一個可被索引的 URL」**（例如 `/p/foodpanda`），
  而那才是這類站最主要的自然搜尋入口。

建議：先把「每平台一頁 + 各自 metadata + sitemap」做出來，網域再接上去才有意義。

---

## D. 我獨立發現、測試者還沒回報的問題

### D1. 檢舉／自動下架在數學上不可能觸發 ✅ 已於 2026-12-08 修好（= 你的第 5 項）

> 已改為 DB 落地、以帳號計數、滿 3 人自動下架；回報者之後不會再被配到該碼。
> 見本文件最後「已完成的修正」。以下保留原本的問題描述。

`lib/reportStore.js` 全部存在 `localStorage`，而且：
- `getFingerprint()` 是 UA + 螢幕尺寸 + 時區算出的**同一瀏覽器恆定值**；
- 同 fingerprint 再次檢舉會被擋（`already_reported`）；
- 所以 `records[inviteCodeId]` 長度**最多只能是 1**，門檻卻是 `SUSPEND_THRESHOLD = 5`。

實測送出檢舉後 `localStorage.suspendedCodes` 仍是 `null`。不只是「跨使用者不累加」，
是**連同一台裝置也永遠湊不到 5**。manageCode 的 `suspended` 判定讀同一份 localStorage，
所以提供者端也永遠看不到別人的檢舉。

### D2. `/api/referrals/events` 不寫入任何東西 ✅ `used` 已於 2026-12-08 修好
route 只回 `{ ok: true, persisted: false }`。因此 `usage_count` / `report_count` 永遠是 0 →
manageCode 卡片上的「使用次數」、profile 的「總使用次數 / 被檢舉次數」永遠 0，
`verification_status` 也永遠停在「尚未驗證」。
schema 欄位都在，缺的只是 route 裡的 `update invite_codes set usage_count = usage_count + 1`。
**D1 與 D2 要一起做**（檢舉落地到 DB 才有辦法跨使用者累計）。

### D3. `referral_platforms.code_count` 全部是 0，而且沒人維護 🔴
61 個平台的 `code_count` 全為 0，`createUserInviteCode` 新增碼時也沒有更新它。
連帶讓 `app/home-client.js` 的 `platforms.filter(p => p.isPopular && p.codeCount > 0)`
**永遠回空陣列**，熱門平台區塊一直走 `platforms.slice(0, 8)` 這條 fallback——
那個「只顯示有碼的平台」的保護等於沒生效。這就是 D4 的直接原因。

### D4. 首頁「熱門平台」8 格中有 5 格點下去拿不到碼 🔴
實測逐一呼叫 `/api/referrals/match?platformId=...`：

| 平台 | 結果 |
| --- | --- |
| Richart / Foodpanda / 街口支付 / Agoda / Uber | 404 找不到 |
| Ubereats / 悠遊付 / 環保集點 | 200 |

全站 **55 個 active 平台中只有 12 個有邀請碼**（43 個、78% 一組都沒有），全站只有 18 筆 code（2026-12-08 複查）。
修法：`listReferralPlatforms` 改用 `exists (select 1 from invite_codes ... status='active')` 過濾，
或把沒碼的平台轉成 `wanted` 並做成「徵求此平台邀請碼」的入口（正好能帶動 C3 的貢獻機制）。

### D5. 搜尋不到的平台會默默回傳無關平台的碼 🔴
實測輸入 `zzzznotaplatform` → 拿到「發票怪獸」的 `UFV24PUS`，沒有任何「找不到」提示。
`matchReferralCode` 找不到平台時無條件 fallback 到 `randomActivePlatform()`，
傳入不存在的 `platformId` 也一樣。
修法：使用者有指定平台/關鍵字卻找不到時應回 404，只有按「隨機」才 fallback。

### D6. 新增時用平台**名稱**會做模糊比對，可能掛到錯的平台 🟠
`createUserInviteCode` 走 `findReferralPlatform({ query: platformName })`，
而該函式是 `lower(name) like '%keyword%'`。使用者選「其他」自行輸入時，
打「Line」會比對到「LINEBANK 信用卡」，碼就掛到錯平台去了。
修法：自訂平台不要做模糊比對，應走「待審核新平台」流程（`status = 'pending'`）。

### D7. 篩選／排序是裝飾品 🟠
manageCode 的「搜尋平台 / 狀態 / 排序」三個控制項只綁在 input 的 `value` 上，
從未用來過濾或排序 `codes`；`applyFilter()` 只跳一個「已套用篩選」的 toast。

### D8. 個人資料表單除了 Google 綁定幾乎都是假的 🟠
`app/profile/page.js`（`origin/main` 未修改）：手機、生日、性別、個人簡介、4 個通知設定、
2 個隱私設定全是 local state，`handleSubmit` 用 `setTimeout(1500)` 假裝成功後顯示
「個人資料已成功更新！」；「刪除帳戶」兩段確認後只顯示「7 個工作天內處理完成」，
沒有送出任何請求；預設值還寫死別人的資料（`暱稱: 邀請碼達人`、`phone: 0912345678`）。

### D9. 新手導覽結束後把已登入的人丟去註冊頁 🟡
`DemoTour` 最後一步 `router.push('/auth/signup')`，但它只在 `/manageCode` 使用，
而該頁必須登入 → 已登入者走完導覽會被送到註冊頁（再被 `GuestOnly` 彈回首頁）。

### D10. `includeWanted=true` 其實是「關掉狀態過濾」🟡（潛在）
`where (${includeWanted}::boolean or p.status = 'active')` 在 true 時整個狀態條件失效，
連 `pending` / `rejected` / `inactive` 都會回傳。目前 DB 只有 active(55) 與 wanted(6)，
還沒出事，但一旦開始用 `rejected` 就會外洩。應改成 `p.status in ('active','wanted')`。

### D11. 其他品質項
- **8 個 eslint error**（`npx eslint .`）：`react-hooks/set-state-in-effect` ×6、
  `react-hooks/immutability` ×2（後者就是直接改 `submitBtn.textContent / .disabled`，與 B2 同源）。
- 切換語言不會改 `<html lang>` 與 `<title>`；語言是 hydration 後才從 localStorage 套用，
  非中文使用者首次載入會閃一下中文。字典本身完整（zh-TW / en / ja 各 218 key，無缺漏）。
- `login.*` / `signup.*` 約 50 個翻譯 key 已成死碼（自訂表單換成 Neon Auth `AuthView` 後遺留）× 3 語言。
- `next build` 通過；多 lockfile 警告仍在（`/Users/daiyunwei/package-lock.json`）。
- 首頁「+99 位夥伴已完成」「排名 #128」、關於我們的 LINE／FB（`href="#"`）、
  email `contact@invitecode.tw`、地址「台北市信義區信義路五段7號」都還是 placeholder，上線前要換掉。

### 安全性（檢查後沒問題的部分）
- 所有 SQL 都走 tagged template，參數化正確，沒有字串拼接。
- `/api/referrals/mine/*` 每一條 query 都帶 `user_id`，無法動到別人的碼。
- `/api/referrals/stats` 的 user id 取自 session，不信任 client。
- admin API 走 `getAdminUser()` 白名單。
- `.gitignore` 已排除 `.env*` 與 `/backups/`。

---

## 建議處理順序

**第一批（修壞掉的東西，都是小改動）**
1. B1 活動資訊被丟掉 — 使用者打了字卻無聲消失，最傷信任
2. B2 重複新增（DB 唯一約束 + 原子化上限檢查）
3. B3 把錯誤訊息顯示在 Modal 內
4. B4 已登入不要再顯示「立即註冊」
5. C1 的前半：拿掉 `toUpperCase()` + `replace(/[^A-Z0-9]/g,'')` 這段破壞性處理

**第二批（讓平台能自己長大）**
6. D3 + D4：平台清單只顯示真的有碼的；沒碼的轉成「徵求中」
7. D5：指定平台找不到時回 404
8. D2 → D1：events 真的寫入 → 檢舉改伺服器端累計 → 自動下架（= 你的第 5 項）

**第三批（新功能）**
9. C1 完整版：平台格式規則 + 支援網址型邀請碼 → 接著做第 6 項分潤網址轉換器
10. B5 + B6：可搜尋的平台選擇器 + 類別/平台分開
11. C3：推薦加權（或先把假文案拿掉）
12. C4：每平台一頁 + metadata + sitemap + 網域 → SEO
13. D7、D8：篩選排序接上、profile 真實儲存
14. D9–D11 與雜項

**另案**：第 7 項 APP 化

---

## 已完成的修正（2026-12-08）

### 檢舉 → 自動下架（你的第 5 項、D1、D2 的一半）

- 新增資料表 `invite_code_reports`，`unique (invite_code_id, reporter_user_id)`。
  migration：`db/migrations/2026-12-08-invite-code-reports.sql`（已套用到線上 Neon DB），
  執行方式 `node scripts/run-sql.mjs <檔案>`。
- 新增 `POST /api/referrals/report`：**未登入回 401 `login_required`**，前端跳出「請先登入」
  對話框並導向 `/auth/login`。檢舉以帳號計數，重複回 409，不能檢舉自己的碼。
- 門檻預設 **3 位不同使用者**，可在 `/admin/settings` 直接改（存 DB，不用重新部署）；
  `REPORT_SUSPEND_THRESHOLD` 環境變數只當初始預設值。
  達標時自動把 `invite_codes.status` 設為 `reported` → 配對查詢只吃 `active`，等同下架。
  `GET /api/referrals/report` 回傳當前門檻值，前端文案不會跟實際值脫鉤。
- 新增 `app_settings` 資料表與 `/admin/settings` 管理頁（migration：
  `db/migrations/2026-12-08-app-settings.sql`，已套用）。
- `matchReferralCode` 多了 `viewerUserId`：**回報過的人之後不會再被配到同一組碼**。
- manageCode 改讀後端資料：檢舉次數、檢舉原因、下架狀態都來自 DB；
  「確認仍有效」改打 `PATCH { action: 'reactivate' }`，會清掉舊檢舉並重新上架。
- `POST /api/referrals/events` 的 `used` 現在真的寫 DB（`usage_count + 1`、`last_used_at`），
  `reported` 不再被這支 API 接受。
- 刪除 `lib/reportStore.js`（localStorage 版）。

**還沒處理的**：D2 的另一半（`verification_status` 仍停在 unverified）、
檢舉的後台檢視（目前只有碼的擁有者看得到自己的檢舉內容）。
