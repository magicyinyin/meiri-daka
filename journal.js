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
    var arrangements = ["cascade", "fan"];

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
    var head = handlers.dateBar || element("header", "journal-head");
    if (!handlers.dateBar) {
      head.append(element("h1", "journal-title", "我的手账"));
      if (handlers.onBack) {
        var back = element("button", "journal-back", "返回打卡");
        back.type = "button";
        back.addEventListener("click", handlers.onBack);
        head.append(back);
      }
      page.append(head);
    }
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
    var arrange = element("button", "journal-arrange", "换个摆法");
    arrange.type = "button";
    arrange.hidden = true;
    if (handlers.onArrange) (handlers.arrangeBar || head).append(arrange);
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
    var detail = element("p", "journal-photo-detail");
    detail.hidden = true;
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
    viewer.append(fullImage, caption, detail, close);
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
      var status = item.done ? "已打卡" : "已留照";
      button.setAttribute("aria-label", "放大" + label + "贴纸，" + status);
      var url = URL.createObjectURL(item.blob);
      urls.push(url);
      var image = element("img", "journal-thumb");
      image.loading = "lazy";
      image.decoding = "async";
      image.alt = "";
      image.src = url;
      var mat = element("span", "journal-photo-mat");
      mat.append(image);
      var name = element("span", "journal-item-name", item.label);
      if (item.done) name.classList.add("checked");
      button.append(mat, name);
      button.addEventListener("click", function () {
        fullImage.src = url;
        fullImage.alt = label + "贴纸";
        viewer.setAttribute("aria-label", "放大查看" + label + "贴纸");
        caption.textContent = label;
        detail.textContent = item.isMemo && item.body !== item.label ? item.body : "";
        detail.hidden = !detail.textContent;
        detail.scrollTop = 0;
        viewer.showModal();
      });
      return button;
    }

    function pastePhotos(leaf, photos, aside) {
      // Each cluster has its own composition. Keep the last two photos together.
      var boards = [];
      for (var start = 0, group = 0; start < photos.length; group++) {
        var remaining = photos.length - start;
        var size = remaining <= 4 ? remaining : remaining <= 6 ? 3 : 4;
        var board = element("div", "journal-collage");
        board.dataset.count = size;
        boards.push(board);
        var mounts = ["print", size === 2 ? "cutout" : "stamp", "cutout", "gingham"];
        photos.slice(start, start + size).forEach(function (photo, index) {
          photo.dataset.place = index + 1;
          photo.dataset.mount = mounts[index];
          board.append(photo);
        });
        if (aside && !group) {
          aside.classList.add("journal-aside");
          board.append(aside);
        }
        if (size >= 2) {
          var trail = element("span", "journal-pencil-trail");
          trail.setAttribute("aria-hidden", "true");
          board.append(trail);
        }
        leaf.append(board);
        start += size;
      }
      return boards;
    }

    function arrangePhotos(boards, style) {
      var first = arrangements.indexOf(style);
      boards.forEach(function (board, i) {
        board.dataset.arrangement = arrangements[(first + i) % arrangements.length];
      });
    }

    function showPage() {
      releaseImages();
      content.replaceChildren();
      arrange.hidden = true;
      arrange.onclick = null;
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
      var items = Array.from(itemsForDay(day).entries());
      if (handlers.orderForDay) {
        var fields = handlers.orderForDay(day).concat((memos[day] || []).map(function (memo) { return memo.field; }));
        var order = new Map(fields.map(function (key, i) { return [mealAliases[key] || key, i]; }));
        items.sort(function (a,b) {
          var rank = (order.get(a[0]) ?? fields.length) - (order.get(b[0]) ?? fields.length);
          return rank || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
        });
      }
      var block = element("section", "journal-day");
      var cornflower = Number(day.slice(8)) % 2 === 0;
      block.dataset.paper = cornflower ? "cornflower" : "strawberry";
      var title = element("header", "journal-day-title");
      var label = Number(day.slice(5, 7)) + "月" + Number(day.slice(8)) + "日";
      var date = element("time", "journal-dateline");
      date.setAttribute("aria-label", day);
      date.dateTime = day;
      date.append(element("small", "journal-year", day.slice(0, 4) + " 年"),
        element("b", "journal-date-ink", day.slice(5, 7) + "." + day.slice(8)));
      var dayMeta = element("div", "journal-day-meta");
      var weekday = element("span", "journal-weekday", "星期" + "日一二三四五六"[new Date(day + "T12:00:00Z").getUTCDay()]);
      dayMeta.append(weekday);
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
      var dateHeading = element("h2", "journal-date-heading");
      dateHeading.append(date);
      var dateBox = element("div", "journal-date-box");
      dateBox.append(dateHeading, dayMeta);
      var character = element("img", "journal-character");
      character.src = cornflower ? "assets/diary/letter-bunny-v1.webp" : "assets/diary/berry-cat-v1.webp";
      character.alt = "";
      character.width = 148;
      character.height = 100;
      title.append(dateBox, character);
      block.append(title);

      var noteText = typeof notes[day] === "string" ? notes[day].trim() : "";
      var note = noteText ? element("p", "journal-note", noteText) : null;
      var photos = [];
      var checks = element("ul", "journal-checks");
      var memoGroup = element("div", "journal-memos");
      var shownLabels = new Set();
      items.forEach(function (pair) {
        var item = pair[1];
        shownLabels.add(item.label);
        if (item.blob) photos.push(photoButton(item, label));
        if (item.isMemo) {
          var body = item.body && item.body !== item.label ? item.body : "";
          if (body || !item.blob) {
            var memo = element("article", "journal-memo");
            memo.append(element("h3", "", item.label));
            if (body) memo.append(element("p", "", body));
            memoGroup.append(memo);
          }
        } else if (!item.blob) checks.append(element("li", "", item.label));
      });
      (activities[day] || []).forEach(function (activity) {
        if (typeof activity !== "string" || !activity.trim() || shownLabels.has(activity.trim())) return;
        shownLabels.add(activity.trim());
        checks.append(element("li", "", activity.trim()));
      });

      var photoCount = photos.length;
      block.dataset.layout = photoCount >= 3 ? "album" : photoCount ? "snapshot" : "letter";
      if (photoCount) {
        var aside = null;
        if (note && Array.from(noteText).length <= 40 && noteText.split(/\r?\n/).length <= 3) {
          aside = note;
          note = null;
        } else if (photoCount <= 3) aside = character;
        var boards = pastePhotos(block, photos, aside);
        var style = handlers.arrangementForDay && handlers.arrangementForDay(day);
        if (!arrangements.includes(style)) style = Number(day.slice(8)) % 2 ? "cascade" : "fan";
        arrangePhotos(boards, style);
        if (photoCount >= 2 && handlers.onArrange && (!handlers.today || day <= handlers.today)) {
          arrange.hidden = false;
          arrange.onclick = function () {
            var next = style === "cascade" ? "fan" : "cascade";
            if (handlers.onArrange(day, next) === false) return;
            style = next;
            arrangePhotos(boards, style);
          };
        }
      }
      if (note) block.append(note);
      if (memoGroup.childElementCount) block.append(memoGroup);
      if (checks.childElementCount) block.append(checks);
      if (!noteText && !items.length && !checks.childElementCount) {
        block.classList.add("journal-unwritten");
        var blank = element("div", "journal-blank");
        blank.append(element("p", "", "今天的纸页还是空的。"));
        if (day === handlers.today && handlers.onWrite) {
          var write = element("button", "journal-write", "写下第一件小事");
          write.type = "button";
          write.addEventListener("click", handlers.onWrite);
          blank.append(write);
        }
        block.append(blank);
      } else if (!photoCount) {
        // On a text-only leaf the illustration can sit beside a short entry.
        var pocket = element("div", "journal-pocket");
        var companion = checks.childElementCount ? checks : null;
        if (memoGroup.childElementCount === 1 && memoGroup.textContent.length <= 65) {
          companion = memoGroup;
        } else if (note && noteText.length <= 55 && !memoGroup.childElementCount) {
          companion = note;
        }
        if (companion) {
          companion.replaceWith(pocket);
          pocket.append(companion);
        } else block.append(pocket);
        pocket.append(character);
      }
      var spine = element("div", "journal-rings");
      spine.setAttribute("aria-hidden","true");
      spine.append(element("i"), element("i"), element("i"));
      content.append(spine);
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
        oldLeaf.classList.remove("turn-back","turn-forward");
        oldLeaf.classList.add("journal-leaving", backwards ? "leave-back" : "leave-forward");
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
      select.remove();
      arrange.remove();
      page.remove();
    };
  }
