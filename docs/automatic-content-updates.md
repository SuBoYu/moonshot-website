# Moonshot 每 6 小時自動更新｜Cloudflare Worker 設定指南

## 完成後會怎麼運作

Cloudflare Worker 每 6 小時呼叫 Pages Deploy Hook。Pages 從 main 取出網站程式，執行 `npm run build:cloudflare`，讀取官方 Podcast RSS、YouTube 長影片與 Shorts，再建置及發布網站。GitHub Actions 繼續關閉，也不需要 GitHub 寫入權杖。

排程為 `0 */6 * * *`，UTC 00:00、06:00、12:00、18:00；台灣時間 08:00、14:00、20:00、02:00。每次都會建置，即使沒有新內容，每天共 4 次，30 天約 120 次。此用量另外加上一般 Git 推送及其他 Pages 專案建置；Cloudflare Pages Free 目前為每月 500 次。

排程不是在每次上傳後立刻執行；通常最多等待約 6 小時，加上建置時間。網站程式維持 Git 管理，線上內容於建置時更新，因此 repo 中的資料快照不會每 6 小時產生 commit。

若單支影片暫時缺少詳細資料，但仍以相同標題列在已驗證的官方頻道中，且 repo 已有核對過的已發布快照，程式可沿用該筆舊資料並在 build log 顯示 WARNING。長影片也必須仍有時長標示，不能把首播預告套成已發布。其他影片與 Podcast 繼續更新。真實頻道不符、明確不可用、新影片無法核對或標題變動時仍會中止建置，正式網站保持上一個成功部署的版本。YouTube 公開頁面結構或存取策略若變動，可能需要維護解析器。首播會重新檢查播放狀態，結束後自動進入已上架清單。

## 目前完成狀態

Pages 建置與排程 Worker 已於 2026/12/26 完成設定。2026/12/28 查明排程請求因執行環境相容設定失敗：`redirect: "error"` 需要 `fetch_redirect_error`，但原本相容日期未預設啟用。修正保留原相容日期並明確加入此旗標；已有 Worker 的專案需重新部署 Worker 才會套用，僅合併網站 PR 不會更新 Worker。

## 操作方式 A：執行互動精靈（推薦）

先合併 PR #8，將 repo 拉到最新 main。在網站 repo 目錄執行：

```bash
bash scripts/setup-content-sync.sh
```

精靈會帶你完成 Pages 建置設定、建立 Deploy Hook、登入 Cloudflare、部署 Worker、設定 secret，以及觸發第一次建置。Deploy Hook 是秘密網址，精靈以隱藏輸入取得，透過標準輸入傳到 Cloudflare，不會寫進 Git 或終端參數，也不需要貼到聊天裡。

## 操作方式 B：手動設定

### 1. 合併網站更新

合併 [PR #8](https://github.com/SuBoYu/moonshot-website/pull/8)，並確認本機 main 包含 `workers/content-sync` 與 `build:cloudflare` 指令。

### 2. 設定 Pages 建置

Cloudflare Dashboard → Workers & Pages → 目前發布 `moonshot-website-4b9.pages.dev` 的 Pages 專案 → Settings → Build。

- Production branch：`main`
- Build command：`npm run build:cloudflare`
- Build output directory：`dist`
- Root directory：維持 repo 根目錄（留空），不是 Worker 子資料夾。
- 沿用目前可正常建置的 Node 22／Python 3 環境；不必新增套件或 GitHub Actions。

原 `npm run build` 只使用 Git 裡的快照，務必換成上面的指令，否則排程只會重建舊內容。Preview 環境可以繼續使用離線快照；若設定介面只有共用 build command，preview 也會抓官方內容。

### 3. 建立 Deploy Hook

同一個 Pages 專案 → Settings → Build → Deploy hooks → Add deploy hook。

- 名稱：`moonshot-content-sync`
- Branch to build：`main`

建立後複製生成的 URL，供下一步存入 secret。不要把它放在 repo、README 或聊天中；持有此網址的人可以觸發建置。

### 4. 部署排程 Worker

在網站 repo 內執行：

```bash
cd workers/content-sync
npm ci
npx wrangler login
npm run deploy
npx wrangler secret put PAGES_DEPLOY_HOOK
```

最後一個指令會要求你貼入 Deploy Hook URL。登入時選擇與 Pages 相同的 Cloudflare 帳號；多帳號環境請核對部署目的地。Worker 名稱是 `moonshot-content-sync`。它沒有公開 HTTP 入口，Cron Trigger 仍可正常執行。不需要設定自訂網域或 workers.dev 路由。

排程設定由 `workers/content-sync/wrangler.jsonc` 管理。後續程式更新需要重新 `npm run deploy`；目前不另加 Workers Git 自動部署，也不開啟 Actions。

### 5. 驗證

- Workers & Pages → `moonshot-content-sync` → Settings → Triggers／Cron Triggers：確認 `0 */6 * * *`。Cloudflare 的介面名稱可能因版本顯示為 Trigger Events。
- 新增或修改 Cron Trigger 最多需要約 15 分鐘傳播；第一次排程會在之後的對應時刻執行。
- Worker 的 Logs／Observability，或在 Worker 資料夾執行 `npm run tail`，應看到 `{"status":"build_requested"}`。這代表 Pages 已接受建置請求，並不代表建置已成功。
- 到 Pages → Deployments 確認新的 main 部署成功，再開啟正式網站的「最新內容」。Build log 應包含內容更新成功與 build 成功。
- 精靈最後可立即觸發一次建置；不用等六小時。也可以在 Pages 的部署介面重新建置 main，使用新的 build command 驗證。

## 暫停、回復與排查

- 暫停排程：將 `wrangler.jsonc` 的 `triggers.crons` 改成空陣列並重新部署。只刪除 Dashboard 的 cron 可能被下次部署加回。
- 若要完全恢復人工快照：另將 Pages build command 改回 `npm run build`。Cloudflare Pages 可將網站回復至已成功的舊部署。
- 排程有執行但只顯示 `Pages deploy hook request failed`、Pages 沒有新建置：確認部署中的 Worker 包含 `fetch_redirect_error` 相容旗標。可先執行 `npm test --prefix workers/content-sync`，測試會在 Cloudflare 本機執行環境驗證真正的請求選項，再重新部署 Worker。不要只用 Node 直接呼叫 Hook 判斷排程正常。
- Hook HTTP 4xx：在 Pages 重建 Hook 並重新設定 Worker secret。Hook 5xx／連線失敗：看 Worker log，下一個排程會再嘗試；不會自動重試同一次請求而製造多筆建置。
- Worker 成功但網站不更新：先確認 Pages build command、main 分支、Pages build log 與成功部署狀態。不要只看 Worker 的成功 log。
- YouTube 個別影片暫時缺資料：先查看 `Reusing previously verified metadata` 警告及影片 ID；符合上面的嚴格條件才會沿用。新影片無法核對／整個頻道無法存取／頁面結構改變時，`content:update` 仍會中止；修正來源解析後重建。不要在失敗時把空清單或未公開影片發布到正式站。
- Hook secret 不會過期輪換；若懷疑曝光，刪掉舊 Hook、建立新 Hook 並重設 secret。
- GitHub Actions 的 repo 設定維持 Disabled；本流程不依賴 `.github/workflows`。

## 官方依據

- [Cloudflare Cron Triggers](https://developers.cloudflare.com/workers/configuration/cron-triggers/)：UTC 排程與傳播時間。
- [Cloudflare Pages Deploy Hooks](https://developers.cloudflare.com/pages/configuration/deploy-hooks/)：建立 Hook 與 POST 觸發建置。
- [Cloudflare Pages Build Configuration](https://developers.cloudflare.com/pages/configuration/build-configuration/)：build command 及非零結束碼使建置失敗。
- [Cloudflare Pages Limits](https://developers.cloudflare.com/pages/platform/limits/)：建置額度。

- [Cloudflare fetch redirect 相容旗標](https://developers.cloudflare.com/workers/configuration/compatibility-flags/#reject-redirects-in-fetch)：舊相容日期需明確啟用 `fetch_redirect_error`。
