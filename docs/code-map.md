# 代码在哪

前端入口是 `index.html`。下面列出打卡逻辑和各功能脚本的入口。

| 要找的事 | 搜索 |
| --- | --- |
| 存档键和一天的空白字段 | `STORAGE_KEY`、`function blank` |
| 北京时间 | `function shanghaiNow` |
| 这一天算不算完成 | `function progress` |
| 周历中的当日完成条件 | `function goalLine` |
| 首页项目和当天安排 | `CARDS`、`todayRhythm`、`usualMealStart`、`dayMoment`、`focusField`、`focusCard`、`main`，以及 `book-ui.js` 的 `refreshRhythm` |
| 按生效日期取每周计划 | `normalizePlans`、`activePlan`、`planItems`、`savePlanDraft` |
| 首次设置、六个入口、按日期生效的饮食偏好 | `diet-plan.js` 的 `renderDietSetup`、`dailyCore`、`dietFor` |
| 合并三餐、控时控卡、晚饭和每周运动 | `nutrition.js` 的 `editIntake`、`windowFor`、`dinnerIdeas`、`homeSessions` |
| 食物别名、常吃记录、份量、热量和饮用量 | `food-guide.js` 的 `foodGuide`、`foodMemory`、`attachFoodGuide`、`fluidState`、`editWater` |
| 待确认餐食照片 | `meal-drafts.js` 的 `stashMealPhoto`、`renderMealDrafts`、`openMealDraft`、`withMealDraft` |
| 原有早餐、午餐、晚餐搭配 | `breakfastSection`、`lunchSection`、`dinnerSection` |
| 项目拍照、自动抠图和本机保存 | `recordMealPhoto`、`cutMealSticker`、`saveMealSticker` |
| 今晚预备 | `function prepSection` |
| 周末两餐和放纵餐 | `weekendMeal`、`setIndulgent` |
| 活动 | `function exerciseSection` |
| 点击后怎么改存档 | `app.addEventListener("click"` |
| 过了午夜自动换天 | `setInterval` |
| 手账的每日拼贴、日期跳转和贴纸放大 | `journal.js` 的 `renderJournal` |
| 手账字库、插画和胶带 | `assets/diary/`，小赖字体 v3.126 的授权见同目录 `OFL.txt` |
| 生活备忘的新增、编辑、检索 | `memos.js` 的 `memoComposer`、`handleMemoAction`、`memoLibrary` |
| 游客记录备份、向账号补入缺项 | `transfer.js` 的 `createGuestBackup`、`importGuestBackup` |
| 登录、同步和账号切换 | `account/sync.js` 的 `initCloudSession`、`cloudIdentity`、`cloudFlush` |
| 账号隔离、云端手账和贴纸存储 | `account/worker.mjs` 的 `userPrefix`、`bookRoute`、`photoRoute` |

页面根节点是 `<div id="app">`。每次改动后整页重画，并尽量留在原来的滚动位置。
