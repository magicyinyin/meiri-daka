# 代码在哪

逻辑全在 `index.html` 底部的 `<script>` 里，没有模块打包。用搜索定位。

| 要找的事 | 搜索 |
| --- | --- |
| 存档键和一天的空白字段 | `STORAGE_KEY`、`function blank` |
| 北京时间 | `function shanghaiNow` |
| 这一天算不算完成 | `function progress` |
| 周历中的当日完成条件 | `function goalLine` |
| 首页项目、固定顺序与当天安排 | `CARDS`、`focusField`、`focusCard`、`main` |
| 早餐、午餐、晚餐 | `breakfastSection`、`lunchSection`、`dinnerSection` |
| 餐前拍照、自动抠图和本机保存 | `recordMealPhoto`、`cutMealSticker`、`saveMealSticker` |
| 今晚预备 | `function prepSection` |
| 周末两餐和放纵餐 | `weekendMeal`、`setIndulgent` |
| 活动 | `function exerciseSection` |
| 点击后怎么改存档 | `app.addEventListener("click"` |
| 过了午夜自动换天 | `setInterval` |

页面根节点是 `<div id="app">`。每次改动后整页重画，并尽量留在原来的滚动位置。
