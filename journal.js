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
    select.setAttribute("aria-label", "筛选月份");
    months.forEach(function (month) {
      var parts = month.split("-");
      var option = element("option", "", parts[0] + "年" + Number(parts[1]) + "月");
      option.value = month;
      select.append(option);
    });
    if (months.length) head.append(select);
    var content = element("div", "journal-content");
    page.append(content);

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

    function showMonth() {
      releaseImages();
      content.replaceChildren();
      var days = byMonth.get(select.value);
      if (!days) {
        var empty = element("div", "journal-empty");
        empty.append(element("h2", "", "手账还是空白的"), element("p", "", "在打卡页留下一件小事、一次打卡或一张贴纸，就能翻到当天的手账。"));
        content.append(empty);
        return;
      }
      var fragment = document.createDocumentFragment();
      Array.from(days.keys()).sort().reverse().forEach(function (day) {
        var items = days.get(day);
        var block = element("section", "journal-day");
        var title = element("h2", "journal-day-title");
        var label = Number(day.slice(5, 7)) + "月" + Number(day.slice(8)) + "日";
        var date = element("time", "", label);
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
          else checks.append(element("li", "", item.label + "已打卡"));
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
        fragment.append(block);
      });
      content.append(fragment);
    }

    select.addEventListener("change", showMonth);
    container.replaceChildren(page);
    showMonth();
    return function disposeJournal() {
      releaseImages();
      page.remove();
    };
  }
