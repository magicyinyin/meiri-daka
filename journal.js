  async function renderJournal(container, entries, handlers) {
    var defaultTitles = new Map(Object.entries({
      breakfast: "早餐", lunch: "午餐", dinner: "晚餐", meal1: "第一餐", meal2: "第二餐",
      lunchWalk: "午后活动", dinnerWalk: "晚间活动", strength: "力量训练", reduced: "减量活动",
      walkOptional: "散步", prepBreakfast: "准备早餐", prepLunch: "分装午餐", prepVeg: "备菜",
      fridayPrep: "周五备餐", weekendActivity: "周末活动"
    }));
    var mealAliases = { breakfastDone: "breakfast", lunchDone: "lunch", dinnerDone: "dinner", meal1Done: "meal1", meal2Done: "meal2" };
    var byMonth = new Map();
    var months;
    var urls = [];

    function element(tag, className, label) {
      var node = document.createElement(tag);
      if (className) node.className = className;
      if (label) node.textContent = label;
      return node;
    }

    handlers = handlers || {};
    var notes = handlers.notes || {};
    var activities = handlers.activities || {};
    var memos = handlers.memos || {};
    var catStickers = handlers.catStickers || [];

    function itemsForDay(day) {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
      var month = day.slice(0, 7);
      if (!byMonth.has(month)) byMonth.set(month, new Map());
      var days = byMonth.get(month);
      if (!days.has(day)) days.set(day, new Map());
      return days.get(day);
    }

    Object.keys(notes).forEach(function (day) {
      if (typeof notes[day] === "string" && notes[day].trim()) itemsForDay(day);
    });
    Object.keys(activities).forEach(function (day) {
      if (Array.isArray(activities[day]) && activities[day].some(function (item) { return typeof item === "string" && item.trim(); })) itemsForDay(day);
    });
    Object.keys(handlers.weather || {}).forEach(itemsForDay);
    if (handlers.today) itemsForDay(handlers.today);
    var records = entries.slice();
    Object.keys(memos).forEach(function (day) {
      if (Array.isArray(memos[day])) memos[day].forEach(function (memo) { records.push(Object.assign({}, memo, { day: day })); });
    });
    records.forEach(function (entry) {
      var field = typeof entry.field === "string" ? entry.field.trim() : "";
      var isMemo = /^memo_[A-Za-z0-9_-]{8,64}$/.test(field);
      if (!field || (!entry.done && !entry.blob && !(isMemo && (entry.label || entry.body)))) return;
      if (Object.hasOwn(mealAliases, field)) field = mealAliases[field];
      var items = itemsForDay(entry.day);
      if (!items) return;
      var previous = items.get(field);
      var label = typeof entry.label === "string" ? entry.label.trim() : "";
      items.set(field, {
        isMemo: isMemo,
        body: typeof entry.body === "string" ? entry.body : (previous && previous.body) || "",
        label: label || (previous && previous.label) || defaultTitles.get(field) || "日常记录",
        blob: entry.blob || (previous && previous.blob),
        done: entry.done || (previous && previous.done)
      });
    });
    months = Array.from(byMonth.keys()).sort().reverse();

    var page = element("section", "journal-page col");
    var head = element("header", "journal-head");
    if (handlers && handlers.onBack) {
      var back = element("button", "journal-back", "返回打卡");
      back.type = "button";
      back.addEventListener("click", handlers.onBack);
      head.append(back);
    }
    var heading = element("h1", "journal-title", "我的手账");
    head.append(heading);
    page.append(head);

    var select = element("select", "journal-month-select");
    select.setAttribute("aria-label", "按日期翻到记录");
    var dates = [];
    months.forEach(function (month) {
      var group = document.createElement("optgroup");
      group.label = Number(month.slice(0, 4)) + "年" + Number(month.slice(5)) + "月";
      Array.from(byMonth.get(month).keys()).sort().reverse().forEach(function (day) {
        dates.push(day);
        var option = element("option", "", Number(day.slice(5,7)) + "月" + Number(day.slice(8)) + "日" + (day === handlers.today ? " · 今天" : ""));
        option.value = day;
        group.append(option);
      });
      select.append(group);
    });
    var index = Math.max(0, dates.indexOf(handlers.initialDay || handlers.today));
    if (dates.length) head.append(select);
    var content = element("div", "journal-content");
    page.append(content);
    var pager = element("nav", "journal-pager");
    pager.setAttribute("aria-label", "手账翻页");
    var older = element("button", "", "‹  前一页");
    var newer = element("button", "", "后一页  ›");
    var count = element("span", "journal-page-count");
    count.setAttribute("aria-live","polite");
    pager.append(older, count, newer);
    page.append(pager);

    var viewer = element("dialog", "journal-viewer");
    var fullImage = element("img", "journal-full-image");
    var caption = element("p", "journal-caption");
    var close = element("button", "journal-close", "关闭");
    close.type = "button";
    close.autofocus = true;
    close.addEventListener("click", function () { viewer.close(); });
    viewer.addEventListener("click", function (event) {
      if (event.target === viewer) {
        var box = viewer.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) viewer.close();
      }
    });
    viewer.addEventListener("close", function () { if (!viewer.open) fullImage.removeAttribute("src"); });
    viewer.append(fullImage, caption, close);
    page.append(viewer);

    function releaseImages() {
      if (viewer.open) viewer.close();
      fullImage.removeAttribute("src");
      urls.forEach(function (url) { URL.revokeObjectURL(url); });
      urls = [];
    }

    function photoButton(item, dayLabel) {
      var button = element("button", "journal-tile");
      button.type = "button";
      var label = dayLabel + " · " + item.label;
      button.setAttribute("aria-label", "放大" + label + "贴纸");
      var url = URL.createObjectURL(item.blob);
      urls.push(url);
      var image = element("img", "journal-thumb");
      image.loading = "lazy";
      image.decoding = "async";
      image.alt = "";
      image.src = url;
      var name = element("span", "journal-item-name", item.label);
      var state = element("small", "journal-state", item.done ? "已打卡" : "已留照");
      button.append(image, name, state);
      button.addEventListener("click", function () {
        fullImage.src = url;
        fullImage.alt = label + "贴纸";
        viewer.setAttribute("aria-label", "放大查看" + label + "贴纸");
        caption.textContent = label;
        viewer.showModal();
      });
      return button;
    }

    function showPage() {
      releaseImages();
      content.replaceChildren();
      var day = dates[index];
      older.disabled = index >= dates.length - 1;
      newer.disabled = index === 0;
      pager.hidden = !day;
      if (!day) {
        var empty = element("div", "journal-empty");
        empty.append(element("h2", "", "手账还是空白的"), element("p", "", "在打卡页留下一件小事、一次打卡或一张贴纸，就能翻到当天的手账。"));
        content.append(empty);
        return;
      }
      select.value = day;
      if (handlers.onDay) handlers.onDay(day);
      count.textContent = "第 " + (dates.length - index) + " / " + dates.length + " 页";
      var items = byMonth.get(day.slice(0,7)).get(day);
      var block = element("section", "journal-day");
      var title = element("h2", "journal-day-title");
      var label = Number(day.slice(5, 7)) + "月" + Number(day.slice(8)) + "日";
      var date = element("time", "journal-dateline");
      date.setAttribute("aria-label", day);
      date.append(element("small", "journal-month", day.slice(0,4) + " 年 · " + Number(day.slice(5,7)) + " 月"), element("b", "", day.slice(8)));
      date.dateTime = day;
      title.append(date, element("small", "", "星期" + "日一二三四五六"[new Date(day + "T12:00:00Z").getUTCDay()]));
      var catSource = catStickers.length ? catStickers[Number(day.slice(8)) % catStickers.length] : handlers.catSticker;
      if (catSource) {
        var cat = element("img", "journal-cat");
        cat.src = catSource;
        cat.alt = "";
        cat.loading = "lazy";
        cat.width = 44;
        cat.height = 44;
        title.append(cat);
      }
      var dayMeta = element("div", "journal-day-meta");
      dayMeta.append(title.children[1]);
      var weather = (handlers.weather || {})[day];
      if (weather) {
        var stamp = element("a", "journal-weather", weather);
        stamp.href = "https://open-meteo.com/"; stamp.target = "_blank"; stamp.rel = "noopener noreferrer";
        stamp.setAttribute("aria-label", weather + "，天气来源 Open-Meteo");
        dayMeta.append(stamp);
      } else if (day === handlers.today && handlers.onWeather) {
        var locate = element("button", "journal-weather", "定位记天气");
        locate.type = "button"; locate.setAttribute("data-journal-weather",""); locate.dataset.day = day;
        locate.addEventListener("click", handlers.onWeather);
        dayMeta.append(locate);
      }
      date.after(dayMeta);
      block.append(title);
      var note = typeof notes[day] === "string" ? notes[day].trim() : "";
      if (note) block.append(element("p", "journal-note", note));
      var tiles = element("div", "journal-tiles");
      var checks = element("ul", "journal-checks");
      var memoGroup = element("div", "journal-memos");
      var shownLabels = new Set();
      items.forEach(function (item) {
        shownLabels.add(item.label);
        if (item.isMemo) {
          var memo = element("article", "journal-memo");
          if (item.blob) memo.append(photoButton(item, label));
          else memo.append(element("h3", "", item.label));
          if (item.body && item.body !== item.label) memo.append(element("p", "", item.body));
          memoGroup.append(memo);
        } else if (item.blob) tiles.append(photoButton(item, label));
        else checks.append(element("li", "", item.label));
      });
      if (Array.isArray(activities[day])) {
        activities[day].forEach(function (activity) {
          if (typeof activity !== "string") return;
          var title = activity.trim();
          if (!title || shownLabels.has(title)) return;
          shownLabels.add(title);
          checks.append(element("li", "journal-activity", title));
        });
      }
      if (!note && !tiles.childElementCount && !checks.childElementCount && !memoGroup.childElementCount) {
        block.append(element("p", "journal-blank", "今天的这一页，等你写下第一件小事。"));
      }
      if (tiles.childElementCount) block.append(tiles);
      if (checks.childElementCount) block.append(checks);
      if (memoGroup.childElementCount) block.append(memoGroup);
      content.append(block);
    }

    function turn(next) {
      if (next < 0 || next >= dates.length || next === index) return;
      var backwards = next > index;
      var moving = !matchMedia("(prefers-reduced-motion: reduce)").matches;
      var oldLeaf = content.querySelector(".journal-day");
      var oldUrls = moving ? urls.splice(0) : [];

      index = next;
      showPage();
      var leaf = content.querySelector(".journal-day");
      if (moving && oldLeaf && leaf) {
        oldLeaf.setAttribute("aria-hidden","true");
        oldLeaf.inert = true;
        oldLeaf.className = "journal-day journal-leaving " + (backwards ? "leave-back" : "leave-forward");
        content.append(oldLeaf);
        setTimeout(function () { oldLeaf.remove(); oldUrls.forEach(function (url) { URL.revokeObjectURL(url); }); }, 490);
        leaf.classList.add(backwards ? "turn-back" : "turn-forward");
      }
      if (head.getBoundingClientRect().top < 0) head.scrollIntoView({block:"start"});
    }
    older.addEventListener("click", function () { turn(index + 1); });
    newer.addEventListener("click", function () { turn(index - 1); });
    select.addEventListener("change", function () { turn(dates.indexOf(select.value)); });
    var touchStart;
    content.addEventListener("touchstart", function (e) {
      touchStart = e.touches.length === 1 ? e.touches[0] : null;
    }, {passive:true});
    content.addEventListener("touchcancel", function () { touchStart = null; });
    content.addEventListener("touchend", function (e) {
      if (!touchStart || e.touches.length || window.getSelection()?.toString()) return;
      var dx = e.changedTouches[0].clientX - touchStart.clientX;
      var dy = e.changedTouches[0].clientY - touchStart.clientY;
      touchStart = null;
      if (Math.abs(dx) > 70 && Math.abs(dx) > 2 * Math.abs(dy)) turn(index + (dx > 0 ? 1 : -1));
    }, {passive:true});
    container.replaceChildren(page);
    showPage();
    return function disposeJournal() {
      releaseImages();
      page.remove();
    };
  }
