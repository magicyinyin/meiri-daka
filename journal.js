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
    var recordDays = new Set(handlers.recordDays || []);
    recordDays.forEach(itemsForDay);
    (handlers.stickerDays || []).forEach(itemsForDay);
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
        annotation: entry.annotation || previous?.annotation || "",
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
    var decorate = element("button", "journal-add-sticker", "装扮");
    decorate.type = "button";
    if (handlers.onDecorate) (handlers.arrangeBar || head).append(decorate);
    decorate.onclick = function () {
      if (!fold && current && !decorate.disabled) handlers.onDecorate(dates[index],current.node);
    };
    var content = element("div", "journal-content");
    page.append(content);
    var count = element("button", "journal-page-count");
    count.type = "button";
    count.hidden = dates.length < 2;
    count.setAttribute("aria-live", "polite");
    page.append(count);
    var corner = element("button", "journal-corner");
    corner.type = "button";
    corner.setAttribute("aria-label", "往回翻一页");
    corner.hidden = true;
    content.append(corner);
    if (dates.length > 1) content.classList.add("journal-browsable");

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

    function discard(leaf) {
      leaf.disposeLayout?.();
      leaf.node.remove();
      leaf.node.querySelectorAll(".journal-thumb").forEach(function (image) {
        URL.revokeObjectURL(image.src);
      });
    }

    function photoButton(item, dayLabel) {
      var button = element("button", "journal-tile");
      button.type = "button";
      var label = dayLabel + " · " + (item.annotation || item.label);
      var status = item.done ? "已打卡" : "已留照";
      button.setAttribute("aria-label", "放大" + label + "贴纸，" + status);
      var url = URL.createObjectURL(item.blob);
      var image = element("img", "journal-thumb");
      image.loading = "lazy";
      image.decoding = "async";
      image.alt = "";
      // Old full-scene photos may have an opaque mat in their stored pixels.
      // Give only those thumbnails a freeform edge. The full image stays intact.
      image.addEventListener("load", function () {
        var sample = document.createElement("canvas");
        sample.width = sample.height = 20;
        var ctx = sample.getContext("2d");
        ctx.drawImage(image, 0, 0, 20, 20);
        var rgba = ctx.getImageData(0, 0, 20, 20).data;
        var corners = [21,38,361,378].filter(i => rgba[4*i+3] > 210);
        if (corners.length === 4) image.classList.add("journal-scene");
      }, {once:true});
      image.src = url;
      var mat = element("span", "journal-photo-mat");
      mat.append(image);
      var name = element("span", "journal-item-name", item.annotation || item.label);
      if (item.annotation && item.annotation !== item.label) {
        var dish = item.annotation.slice(item.label.length+3);
        name.textContent = item.label+" · ";
        name.append(element("span","journal-dish",dish));
      }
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
        photos.slice(start, start + size).forEach(function (photo, index) {
          photo.dataset.place = index + 1;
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

    // A preview owns its photos, but only a committed leaf controls the date and actions.
    function buildLeaf(day) {
      function movable(node,id) {
        node.dataset.moveId = id;
        return node;
      }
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
      var date = movable(element("time", "journal-dateline"),"date");
      date.setAttribute("aria-label", day);
      date.dateTime = day;
      date.append(element("small", "journal-year", day.slice(0, 4) + " 年"),
        element("b", "journal-date-ink", day.slice(5, 7) + "." + day.slice(8)));
      var dayMeta = movable(element("div", "journal-day-meta"),"weather");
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
      var pinned = handlers.stickerForDay?.(day);
      var pose = validLuobo(pinned) ? pinned : luoboForDay(day);
      var character = movable(element("div", "journal-character"),"cat");
      character.dataset.luobo = pose;
      var cat = element("img");
      cat.src = luoboSrc(pose); cat.alt = "萝卜 · "+luoboPoses[pose];
      character.append(cat);
      title.append(dateBox, character);
      block.append(title);

      var noteText = typeof notes[day] === "string" ? notes[day].trim() : "";
      var note = noteText ? movable(element("p", "journal-note", noteText),"note") : null;
      var photos = [];
      var checks = element("ul", "journal-checks");
      var memoGroup = element("div", "journal-memos");
      var shownLabels = new Set();
      items.forEach(function (pair) {
        var item = pair[1];
        shownLabels.add(item.label);
        if (item.blob) photos.push(movable(photoButton(item, label),"photo:"+pair[0]));
        if (item.isMemo) {
          var body = item.body && item.body !== item.label ? item.body : "";
          if (body || !item.blob) {
            var memo = element("article", "journal-memo");
            memo.append(element("h3", "", item.label));
            if (body) memo.append(element("p", "", body));
            memoGroup.append(movable(memo,"memo:"+pair[0]));
          }
        } else if (!item.blob) checks.append(movable(element("li", "", item.label),"check:"+pair[0]));
      });
      (activities[day] || []).forEach(function (activity,i) {
        if (typeof activity !== "string" || !activity.trim() || shownLabels.has(activity.trim())) return;
        shownLabels.add(activity.trim());
        checks.append(movable(element("li", "", activity.trim()),"activity:"+i));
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
      }
      if (note) block.append(note);
      if (memoGroup.childElementCount) block.append(memoGroup);
      if (checks.childElementCount) block.append(checks);
      var stickers = handlers.stickersForDay?.(day) || [];
      if (!noteText && !items.length && !checks.childElementCount && !stickers.length && !recordDays.has(day)) {
        block.classList.add("journal-unwritten");
        var blank = element("div", "journal-blank");
        blank.append(element("p", "", validLuobo(pinned) ? "萝卜来这页坐了坐。" : "今天的纸页还是空的。"));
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
      var layer = element("div", "luobo-layer");
      block.append(layer);
      stickers.forEach(function ([id, sticker]) {
        var button = element("button", "luobo-piece");
        button.type = "button";
        button.dataset.piece = id;
        button.setAttribute("aria-label", "调整萝卜贴纸 · "+luoboPoses[sticker.pose]);
        var image = element("img");
        image.src = luoboSrc(sticker.pose);
        image.alt = "";
        image.draggable = false;
        button.append(image);
        layer.append(button);
        button.disabled = !handlers.onMoveSticker || !handlers.onEditSticker || day > handlers.today;
        bindLuoboPiece(button, sticker,
          value => !fold && handlers.onMoveSticker(day,id,value),
          value => { if (!fold) handlers.onEditSticker(day,id,value); });
      });
      const leaf={node:block};
      if (handlers.onLayout && day<=handlers.today) {
        leaf.disposeLayout=bindJournalLayout(block,layer,handlers.layoutForDay?.(day),
          positions=>handlers.onLayout(day,positions),()=>{
            if (fold || current!==leaf) return false;
            touch=null;
            return true;
          });
      }
      return leaf;
    }

    var current;
    var fold;
    var touch;
    var reduced = matchMedia("(prefers-reduced-motion: reduce)");
    var curl = element("div", "journal-curl");
    curl.setAttribute("aria-hidden", "true");

    function updateControls(leaf, position) {
      index = position;
      select.value = dates[index];
      if (handlers.onDay) handlers.onDay(dates[index]);
      var hint = index === 0 ? "轻点纸面翻看往日" : "点右下角折角往回翻";
      if (index === dates.length - 1) hint = "轻点纸面往回翻";
      count.textContent = (dates.length - index) + " / " + dates.length + "　" + hint;
      count.setAttribute("aria-label", "第 " + (dates.length - index) + " 页，共 " + dates.length + " 页，" +
        (index === dates.length - 1 ? "往回翻一页" : "翻到更早的记录"));
      corner.hidden = index === 0;
      decorate.disabled = dates[index] > handlers.today;
    }

    function begin(next, clientY) {
      var preview = buildLeaf(dates[next]);
      preview.node.classList.add("journal-preview");
      preview.node.inert = true;
      content.append(preview.node, curl);
      var top = next > index ? preview.node : current.node;
      top.classList.add("journal-lifted");
      var bounds = curl.getBoundingClientRect();
      var fromTop = clientY > 0 && clientY < bounds.top + bounds.height / 2;
      curl.classList.toggle("from-top", fromTop);
      fold = { next: next, preview: preview, top: top, progress: 0, frame: 0, accepted: false,
        fromTop: fromTop, width: bounds.width, height: bounds.height, bookHeight: content.offsetHeight };
      drawFold(0);
    }

    function drawFold(progress, height = fold.height) {
      fold.progress = progress;
      // The bound edge stays put. The free edge tilts most halfway through the turn.
      var visible = fold.top === current.node ? 1 - progress : progress;
      var lift = Math.sin(visible * Math.PI);
      var edge = visible * 100;
      var upper = (edge + 6 * lift) + "%";
      var lower = (edge - 6 * lift) + "%";
      fold.top.style.clipPath = "polygon(0 0," + (fold.fromTop ? lower : upper) + " 0," +
        (fold.fromTop ? upper : lower) + " 100%,0 100%)";
      curl.style.setProperty("--upper", upper);
      curl.style.setProperty("--tilt", Math.atan2(-.12 * lift * fold.width, height) + "rad");
      curl.style.setProperty("--width", (lift * 22) + "%");
      curl.style.opacity = Math.min(1, lift * 5);
    }

    function finish() {
      if (!fold) return;
      cancelAnimationFrame(fold.frame);
      clearTimeout(fold.timeout);
      curl.remove();
      content.style.removeProperty("height");
      fold.top.style.removeProperty("clip-path");
      fold.top.classList.remove("journal-lifted");
      if (fold.accepted) {
        discard(current);
        current = fold.preview;
        current.node.classList.remove("journal-preview");
        current.node.inert = false;
      } else discard(fold.preview);
      fold = null;
    }

    function settle(accept) {
      var initial = fold.progress;
      var target = accept ? 1 : 0;
      fold.accepted = accept;
      if (accept) {
        content.style.height = fold.bookHeight + "px";
        current.node.classList.add("journal-leaving");
        current.node.inert = true;
        updateControls(fold.preview, fold.next);
        if (head.getBoundingClientRect().top < 0) head.scrollIntoView({block:"start"});
      }
      if (reduced.matches || initial === target) return finish();
      if (accept) {
        fold.preview.node.classList.remove("journal-preview");
        fold.heightChange = fold.preview.node.offsetHeight - fold.height;
        fold.preview.node.classList.add("journal-preview");
      }
      var duration = (accept ? 520 : 300) * Math.sqrt(Math.abs(target - initial));
      var start = performance.now();
      // WebKit can suspend animation frames while a home-screen app is offscreen.
      fold.timeout = setTimeout(finish, duration + 80);
      function tick(now) {
        var t = Math.max(0, Math.min(1, (now - start) / duration));
        var eased = initial === 0 ? t * t * (3 - 2 * t) : 1 - Math.pow(1 - t, 3);
        var delta = (fold.heightChange || 0) * eased;
        if (delta) content.style.height = (fold.bookHeight + delta) + "px";
        drawFold(initial + (target - initial) * eased, fold.height + delta);
        if (t === 1) finish();
        else fold.frame = requestAnimationFrame(tick);
      }
      fold.frame = requestAnimationFrame(tick);
    }

    function turn(next, clientY) {
      touch = null;
      finish();
      if (next < 0 || next >= dates.length || next === index) return;
      begin(next, clientY);
      settle(true);
    }
    function tapPaper(event) {
      if (dates.length < 2 || window.getSelection()?.toString()) return;
      turn(index === dates.length - 1 ? index - 1 : index + 1, event.clientY);
    }
    content.addEventListener("click", function (event) {
      if (event.target.closest("button, a, input, select, textarea, .journal-character") || event.defaultPrevented) return;
      tapPaper(event);
    });
    count.addEventListener("click", tapPaper);
    corner.addEventListener("click", function () { turn(index - 1); });
    select.addEventListener("change", function () { turn(dates.indexOf(select.value)); });

    content.addEventListener("touchstart", function (event) {
      finish();
      if (event.target.closest(".luobo-piece, .journal-sticker")) { touch = null; return; }
      var point = event.touches[0];
      touch = event.touches.length === 1 ? { x: point.clientX, y: point.clientY, started: event.timeStamp } : null;
    }, {passive:true});
    content.addEventListener("touchmove", function (event) {
      if (!touch || event.touches.length !== 1 || reduced.matches) return;
      var dx = event.touches[0].clientX - touch.x;
      var dy = event.touches[0].clientY - touch.y;
      if (!fold) {
        if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { touch = null; return; }
        if (Math.abs(dx) < 10 || Math.abs(dx) < 1.5 * Math.abs(dy) || window.getSelection()?.toString()) return;
        var next = index + (dx > 0 ? 1 : -1);
        if (next < 0 || next >= dates.length) return;
        touch.width = content.clientWidth;
        begin(next, touch.y);
      }
      var distance = fold.next > index ? dx : -dx;
      drawFold(Math.max(0, Math.min(1, distance / touch.width)));
    }, {passive:true});
    content.addEventListener("touchcancel", function () {
      if (touch && fold) settle(false);
      touch = null;
    }, {passive:true});
    content.addEventListener("touchend", function (event) {
      if (!touch) return;
      var dx = event.changedTouches[0].clientX - touch.x;
      var dy = event.changedTouches[0].clientY - touch.y;
      var quick = event.timeStamp - touch.started < 280;
      touch = null;
      var horizontal = !event.touches.length && Math.abs(dx) > 1.5 * Math.abs(dy) && !window.getSelection()?.toString();
      if (fold) {
        if (event.cancelable) event.preventDefault();
        var sameDirection = (fold.next > index) === (dx > 0);
        settle(horizontal && sameDirection && (fold.progress >= .3 || quick && Math.abs(dx) >= 45));
      } else if (horizontal && Math.abs(dx) >= 70) {
        if (event.cancelable) event.preventDefault();
        turn(index + (dx > 0 ? 1 : -1));
      }
    }, {passive:false});

    container.replaceChildren(page);
    if (dates.length) {
      var spine = element("div", "journal-rings");
      spine.setAttribute("aria-hidden", "true");
      spine.append(element("i"), element("i"), element("i"));
      current = buildLeaf(dates[index]);
      updateControls(current, index);
      content.append(spine, current.node);
    } else {
      var empty = element("div", "journal-empty");
      empty.append(element("h2", "", "手账还是空白的"), element("p", "", "在打卡页留下一件小事、一次打卡或一张贴纸，就能翻到当天的手账。"));
      content.append(empty);
    }
    return function disposeJournal() {
      finish();
      if (viewer.open) viewer.close();
      if (current) discard(current);
      select.remove();
      decorate.remove();
      page.remove();
    };
  }

// Date-stable, device-independent decoration. Saving a sticker never marks a task.
const luoboPoses=Object.freeze({
  tilt:"歪个头",bowl:"等开饭",sleep:"窝成团",lounge:"晒太阳",
  drink:"偷喝一口",keys:"陪你上班",birthday:"过生日",peek:"探个头",
  chin:"放空中",duvet:"再睡五分",hide:"捂住脸",walk:"来找你",
  meal:"吃饭啦",move:"伸懒腰",prep:"装便当",yay:"好耶",
  "sketch-bowl":"专属小碗","sketch-tilt":"听你说","sketch-sleep":"午后小憩","sketch-lounge":"搭着小爪"
});
function validLuobo(id) { return typeof id==="string" && Object.hasOwn(luoboPoses,id); }
function luoboSrc(id) { return "assets/diary/luobo-"+(validLuobo(id)?id:"tilt")+"-v1.webp"; }
function luoboForDay(day) {
  const n=Math.floor(Date.parse(day+"T00:00:00Z")/86400000);
  const everyday=["tilt","drink","lounge","bowl","keys","sleep","peek","chin","walk","hide","duvet","meal","move","prep","yay"];
  return everyday[(n%everyday.length+everyday.length)%everyday.length];
}
function editLuoboSticker(day,paper) {
  if(isFuture(day) || cloudMode && cloudState!=="ready") return;
  const pose=paper.querySelector(".journal-character").dataset.luobo;
  const all=Object.keys(luoboPoses);
  const groups=[["萝卜的日常",all.slice(0,12)],["打卡搭子",all.slice(12,16)],["彩铅原版",all.slice(16)]];
  const tiles=groups.map(([name,ids])=>`<section><h3>${name}</h3><div class="luobo-grid">${ids.map(id=>
    `<button type="button" data-pose="${id}" aria-pressed="false"><img alt="" src="${luoboSrc(id)}"><span>${luoboPoses[id]}</span></button>`
  ).join("")}</div></section>`).join("");
  const board=paper.querySelector(".journal-collage");
  const tools='<div class="luobo-toolbar"><div class="luobo-tabs"><button type="button" data-picker="add" aria-pressed="true">加贴纸</button>'+
    '<button type="button" data-picker="replace" aria-pressed="false">换萝卜</button></div>'+
    (db.days[day]?.journalLayout?.length ? '<button type="button" data-reset-layout>恢复排版</button>' :
     paper.querySelectorAll(".journal-tile").length>=2 ? '<button type="button" data-rearrange>换个摆法</button>' : "")+'</div>';
  const hint="萝卜和照片直接拖动，文字长按再拖，松手自动保存。";
  const form=nutritionSheet("装扮手账",tools+'<p data-picker-hint>'+hint+'</p>'+
    '<button type="button" data-auto-pose hidden>恢复每日轮换</button>'+tiles);
  form.classList.add("luobo-picker");
  let replace=false;
  for(const b of form.querySelectorAll("[data-picker]")) b.onclick=()=>{
    replace=b.dataset.picker==="replace";
    for(const t of form.querySelectorAll("[data-picker]")) t.setAttribute("aria-pressed",String(t===b));
    for(const t of form.querySelectorAll("[data-pose]")) t.setAttribute("aria-pressed",String(replace && t.dataset.pose===pose));
    form.querySelector("[data-auto-pose]").hidden=!replace || !db.days[day]?.luoboSticker;
    form.querySelector("[data-picker-hint]").textContent=replace?"选一只萝卜陪你过这一天。":hint;
  };
  form.querySelector("[data-rearrange]")?.addEventListener("click",()=>sheetSave(form,day,d=>{
    d.journalArrangement=board.dataset.arrangement==="cascade"?"fan":"cascade";
  }));
  form.querySelector("[data-reset-layout]")?.addEventListener("click",()=>sheetSave(form,day,d=>{
    delete d.journalLayout;
  }));
  // Overlapping pieces can also be selected independently from the album.
  const pasted=placedLuobos(db.days[day]);
  if (pasted?.length) {
    const list=document.createElement("details");
    list.className="luobo-pasted";
    list.innerHTML='<summary>本页已贴 '+pasted.length+' 张</summary><div class="luobo-grid"></div>';
    pasted.forEach(([id,piece],index)=>{
      const btn=document.createElement("button");
      btn.type="button";
      btn.innerHTML='<img alt="" src="'+luoboSrc(piece.pose)+'"><span>'+(index+1)+' · '+luoboPoses[piece.pose]+'</span>';
      btn.onclick=()=>{
        form.closest("dialog").close();
        adjustLuobo(day,id,piece);
      };
      list.lastElementChild.append(btn);
    });
    form.querySelector(".luobo-toolbar").after(list);
  }
  form.onsubmit=e=>e.preventDefault();
  form.addEventListener("click",event=>{
    const choice=event.target.closest("[data-pose], [data-auto-pose]");
    if(!choice) return;
    const id=choice.dataset.pose;
    if(id && !validLuobo(id)) return;
    if (!replace) {
      if (!id || !paper.isConnected) return;
      const field="luobo_"+crypto.randomUUID();
      const piece=newLuoboPiece(paper,id);
      sheetSave(form,day,d=>{d[field]=piece;});
    } else sheetSave(form,day,d=>{if(id) d.luoboSticker=id; else delete d.luoboSticker;});
  });
}

// Each cutout has its own sync key. Coordinates are thousandths of the travel
// available to this sticker, so it stays on paper across screen sizes.
const luoboField=/^luobo_[A-Za-z0-9_-]{8,64}$/;
function validLuoboPiece(value) {
  const within=(n,min,max)=>Number.isInteger(n) && n>=min && n<=max;
  return !!value && typeof value==="object" && !Array.isArray(value) &&
    Object.keys(value).length===5 && validLuobo(value.pose) &&
    within(value.x,0,1000) && within(value.y,0,1000) &&
    within(value.size,16,38) && within(value.angle,-30,30);
}
function placedLuobos(record) {
  return Object.entries(record||{}).filter(([id,piece])=>luoboField.test(id) && validLuoboPiece(piece));
}
function luoboCoordinate(value) { return Math.round(Math.max(0,Math.min(1000,value))); }

function newLuoboPiece(paper,pose) {
  const area=paper.querySelector(".luobo-layer").getBoundingClientRect();
  const taken=Array.from(paper.querySelectorAll(
    ".luobo-piece,.journal-character,.journal-dateline,.journal-weather,.journal-weekday,.journal-tile,.journal-note,.journal-checks,.journal-memo"
  ),node=>({rect:node.getBoundingClientRect(), priority:node.matches(".journal-weather,.journal-dateline,.journal-weekday")?100:1}));
  const size=paper.querySelectorAll(".journal-tile").length>=2?22:26;
  const side=area.width*size/100;
  const count=paper.querySelectorAll(".luobo-piece").length;
  // Prefer a visible gap between the user's photos and handwriting.
  let best=Infinity, spot;
  const heights=count%2 ? [95,360,590,925,780,210] : [780,560,215,90,385,940];
  const columns=count%2 ? [945,655,65,450,260,1000] : [75,895,485,270,680,1000];
  for(const y of heights) for(const x of columns) {
    const left=area.left+(area.width-side)*x/1000, top=area.top+(area.height-side)*y/1000;
    let cost=top+side>innerHeight-76 || top<0 ? side*side : 0;
    for(const {rect:r,priority} of taken) {
      const w=Math.max(0,Math.min(r.right+6,left+side)-Math.max(r.left-6,left));
      const h=Math.max(0,Math.min(r.bottom+6,top+side)-Math.max(r.top-6,top));
      cost+=w*h*priority;
    }
    if(cost<best) { best=cost; spot={x,y}; }
  }
  const angle=[-9,8,-4,12][count%4];
  return {pose,...spot,size,angle};
}

function moveLuobo(day,id,piece) {
  const record=db.days[day];
  if(isFuture(day) || cloudMode && cloudState!=="ready" || !luoboField.test(id) ||
     !validLuoboPiece(record?.[id]) || !validLuoboPiece(piece)) return false;
  const previous=record[id];
  record[id]=piece;
  save();
  if(!cloudMode && saveError) {
    record[id]=previous;
    alert("没能保存贴纸位置，请检查设备存储空间。");
    return false;
  }
  return true;
}
const stickerDragThreshold=5;
function bindLuoboPiece(button,piece,commit,edit) {
  let drag=null, moved=false, frame=0;
  const layer=button.parentElement;
  function draw(value) {
    const x=value.x/10+"%",y=value.y/10+"%";
    button.style.left=x;
    button.style.top=y;
    button.style.width=value.size+"%";
    button.style.transform="translate(-"+x+",-"+y+")";
    button.firstChild.style.transform="rotate("+value.angle+"deg)";
  }
  function point() {
    const area=layer.getBoundingClientRect();
    return {...piece,
      x:luoboCoordinate(1000*(drag.x-drag.dx-area.left)/Math.max(1,area.width-button.offsetWidth)),
      y:luoboCoordinate(1000*(drag.y-drag.dy-area.top)/Math.max(1,area.height-button.offsetHeight))};
  }
  function track() {
    frame=0;
    if(!drag || !button.isConnected) return;
    const bounds=layer.getBoundingClientRect();
    const bottom=innerHeight-85;
    const dy=drag.y>bottom-36 && bounds.bottom>bottom ? 6 : drag.y<56 && bounds.top<0 ? -6 : 0;
    if(dy) window.scrollBy(0,dy);
    draw(point());
    if(dy) frame=requestAnimationFrame(track);
  }
  draw(piece);
  button.onpointerdown=e=>{
    if(!e.isPrimary || e.button!==0 || drag) return;
    const r=button.getBoundingClientRect();
    moved=false;
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top};
    button.setPointerCapture(e.pointerId);
  };
  button.onpointermove=e=>{
    if(!drag || drag.id!==e.pointerId) return;
    if(!moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<stickerDragThreshold) return;
    moved=true;
    drag.x=e.clientX; drag.y=e.clientY;
    button.classList.add("is-moving");
    if(!frame) frame=requestAnimationFrame(track);
  };
  function stop(e) {
    if(!drag || drag.id!==e.pointerId) return;
    cancelAnimationFrame(frame); frame=0;
    button.classList.remove("is-moving");
    if(moved && e.type==="pointerup" && button.isConnected) {
      const next=point();
      if(commit(next)) piece=next;
    }
    drag=null;
    draw(piece);
  }
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=stop;
  button.onclick=e=>{
    if(!moved || e.detail===0) edit(piece);
    moved=false;
  };
  button.onkeydown=e=>{
    const step={ArrowLeft:[-35,0],ArrowRight:[35,0],ArrowUp:[0,-35],ArrowDown:[0,35]}[e.key];
    if(!step || drag) return;
    e.preventDefault();
    const next={...piece,x:luoboCoordinate(piece.x+step[0]),y:luoboCoordinate(piece.y+step[1])};
    if(commit(next)) {piece=next;draw(next);}
  };
}
function adjustLuobo(day,id,piece) {
  if(!luoboField.test(id) || !validLuoboPiece(piece) || isFuture(day) || cloudMode && cloudState!=="ready") return;
  const form=nutritionSheet(luoboPoses[piece.pose],`
    <div class="luobo-sample"><img alt="" src="${luoboSrc(piece.pose)}"></div>
    <label>大小<input type="range" name="size" min="16" max="38" value="${piece.size}"></label>
    <label>旋转<input type="range" name="angle" min="-30" max="30" value="${piece.angle}"></label>
    <div class="luobo-actions"><button type="button" data-remove-piece>移除这张</button>
    <button class="food-confirm" type="submit">贴好了</button></div>`);
  form.classList.add("luobo-adjust");
  const preview=form.querySelector("img"), {size,angle}=form.elements;
  form.oninput=()=>{
    preview.style.width=size.value+"%";
    preview.style.transform="rotate("+angle.value+"deg)";
  };
  form.oninput();
  form.onsubmit=e=>{
    e.preventDefault();
    const next={...piece,size:Number(size.value),angle:Number(angle.value)};
    if(validLuoboPiece(next)) sheetSave(form,day,d=>{d[id]=next;});
  };
  form.querySelector("[data-remove-piece]").onclick=()=>sheetSave(form,day,d=>{delete d[id];});
}

function validJournalLayout(layout) {
  if(!Array.isArray(layout) || layout.length>512) return false;
  const seen=new Set();
  return layout.every(item=>{
    if(!item || typeof item!=="object" || Array.isArray(item) || Object.keys(item).length!==3 ||
       typeof item.id!=="string" || !/^(date|weather|cat|note|(?:photo|memo|check|activity):[A-Za-z0-9_-]{1,110})$/.test(item.id) ||
       seen.has(item.id) || ![item.x,item.y].every(n=>Number.isInteger(n) && n>=0 && n<=1000)) return false;
    seen.add(item.id);
    return true;
  });
}
function saveJournalLayout(day,layout) {
  if(isFuture(day) || cloudMode && cloudState!=="ready" || !validJournalLayout(layout)) return false;
  const previous=db.days[day];
  db.days[day]={...previous,journalLayout:layout};
  save();
  if(!cloudMode && saveError) {
    if(previous) db.days[day]=previous; else delete db.days[day];
    alert("这次移动没有保存，请检查设备空间。");
    return false;
  }
  return true;
}

// The template continues to supply the size and flow of each item. Only moved
// items have coordinates, measured within the space they can travel on paper.
function bindJournalLayout(paper,layer,initial,commit,activate) {
  const pieces=Array.from(paper.querySelectorAll("[data-move-id]"));
  let saved=validJournalLayout(initial)?initial:[];
  let drag=null, frame=0, suppress=false;
  function bounds(el) {
    el.style.translate="";
    const box=el.getBoundingClientRect(), area=layer.getBoundingClientRect();
    return {dx:box.left-area.left,dy:box.top-area.top,
      width:Math.max(0,area.width-box.width),height:Math.max(0,area.height-box.height)};
  }
  function draw(el,b,pos) {
    el.style.translate=(b.width*pos.x/1000-b.dx)+"px "+(b.height*pos.y/1000-b.dy)+"px";
  }
  function restore() {
    if(!paper.isConnected || drag?.active) return;
    for(const el of pieces) {
      const pos=saved.find(p=>p.id===el.dataset.moveId);
      el.classList.toggle("placed",!!pos);
      if(pos) draw(el,bounds(el),pos);
      else el.style.translate="";
    }
  }
  function storePosition(pos) {
    const next=saved.filter(item=>item.id!==pos.id).concat(pos);
    if(commit(next)) saved=next;
  }
  // Keep a smaller piece grabbable when a wide note lands on top of it.
  // Partial overlap is part of the collage. Only nudge near-total covers.
  function settlePosition(d) {
    const pos=position(d),area=layer.getBoundingClientRect();
    const others=pieces.filter(el=>el!==d.el).map(el=>el.getBoundingClientRect());
    const x=area.left+d.b.width*pos.x/1000, y=area.top+d.b.height*pos.y/1000;
    const {width,height}=d.el.getBoundingClientRect();
    for(let step=0;step<=10;step++) {
      const left=x+(area.left+d.originX-x)*step/10;
      const top=y+(area.top+d.originY-y)*step/10;
      const covered=others.some(r=>{
        const w=Math.max(0,Math.min(r.right,left+width)-Math.max(r.left,left));
        const h=Math.max(0,Math.min(r.bottom,top+height)-Math.max(r.top,top));
        return w*h>r.width*r.height*.55;
      });
      if(!covered) return {id:pos.id,x:luoboCoordinate((left-area.left)*1000/Math.max(1,d.b.width)),
        y:luoboCoordinate((top-area.top)*1000/Math.max(1,d.b.height))};
    }
    return pos;
  }
  function position(d) {
    const area=layer.getBoundingClientRect();
    return {id:d.el.dataset.moveId,
      x:luoboCoordinate(1000*(d.x-area.left-d.grabX)/Math.max(1,d.b.width)),
      y:luoboCoordinate(1000*(d.y-area.top-d.grabY)/Math.max(1,d.b.height))};
  }
  function track() {
    frame=0;
    if(!drag?.active || !paper.isConnected) return;
    const area=layer.getBoundingClientRect(), bottom=innerHeight-84;
    const dy=drag.y>bottom-36 && area.bottom>bottom ? 6 : drag.y<64 && area.top<0 ? -6 : 0;
    if(dy) window.scrollBy(0,dy);
    draw(drag.el,drag.b,position(drag));
    if(dy) frame=requestAnimationFrame(track);
  }
  function lift(d) {
    if(d!==drag) return false;
    if(!paper.isConnected || !activate()) {stop(false);return false;}
    const box=d.el.getBoundingClientRect(),area=layer.getBoundingClientRect();
    d.active=true;
    d.originX=box.left-area.left;d.originY=box.top-area.top;
    d.grabX=d.x-box.left;d.grabY=d.y-box.top;
    d.b=bounds(d.el);
    draw(d.el,d.b,position(d));
    d.el.classList.add("lifting");
    suppress=true;
    return true;
  }
  function start(e,p,id) {
    if(drag) return;
    suppress=false;
    const el=e.target.closest("[data-move-id]");
    if(!el || paper.inert) return;
    const d=drag={el,id,x:p.clientX,y:p.clientY,sticker:el.matches(".journal-sticker")};
    if(!d.sticker) d.timer=setTimeout(()=>lift(d),350);
  }
  function move(e,p) {
    if(!drag) return;
    if(!drag.active) {
      const distance=Math.hypot(p.clientX-drag.x,p.clientY-drag.y);
      if(!drag.sticker) {
        // Text still lets a quick swipe scroll or turn the page.
        if(distance>8) stop(false);
        return;
      }
      if(distance<stickerDragThreshold || !lift(drag)) return;
    }
    if(e.cancelable) e.preventDefault();
    e.stopPropagation();
    drag.moved=true;
    drag.x=p.clientX;drag.y=p.clientY;
    if(!frame) frame=requestAnimationFrame(track);
  }
  function stop(save,e,p) {
    if(!drag) return;
    const d=drag;drag=null;
    clearTimeout(d.timer);
    cancelAnimationFrame(frame);frame=0;
    if(!d.active) return;
    if(e?.cancelable) e.preventDefault();
    e?.stopPropagation();
    d.el.classList.remove("lifting");
    if(save && d.moved && paper.isConnected) {
      if(p) {d.x=p.clientX;d.y=p.clientY;}
      storePosition(d.sticker ? position(d) : settlePosition(d));
    }
    restore();
  }
  // Stickers capture the pointer just like added Luobo pieces. Keep cancelable
  // touch events for long-press text on iOS and for touch-only browsers.
  paper.addEventListener("touchstart",e=>{
    if(e.touches.length!==1) {stop(false);return;}
    if(window.PointerEvent && e.target.closest(".journal-sticker")) return;
    start(e,e.touches[0],"touch");
  },{passive:true});
  paper.addEventListener("touchmove",e=>{
    if(e.touches.length!==1) return stop(false);
    if(drag?.id==="touch") move(e,e.touches[0]);
  },{passive:false});
  paper.addEventListener("touchend",e=>{if(drag?.id==="touch") stop(true,e,e.changedTouches[0]);},{passive:false});
  paper.addEventListener("touchcancel",()=>stop(false));
  paper.addEventListener("pointerdown",e=>{
    if(!e.isPrimary || e.button!==0) return;
    if(e.pointerType==="touch" && !e.target.closest(".journal-sticker")) return;
    start(e,e,e.pointerId);
    if(drag?.id===e.pointerId) e.target.setPointerCapture(e.pointerId);
  });
  paper.addEventListener("pointermove",e=>{if(drag?.id===e.pointerId) move(e,e);});
  for(const type of ["pointerup","lostpointercapture","pointercancel"]) paper.addEventListener(type,e=>{
    if(drag?.id===e.pointerId) stop(type==="pointerup",e,e);
  });
  paper.addEventListener("contextmenu",e=>{if(e.target.closest("[data-move-id]")) e.preventDefault();});
  paper.addEventListener("click",e=>{
    if(suppress && e.detail) {e.preventDefault();e.stopImmediatePropagation();suppress=false;}
  },true);
  const observer=new ResizeObserver(restore);
  observer.observe(paper);
  for(const el of pieces) {
    if(el.matches(".journal-character, .journal-tile")) el.classList.add("journal-sticker");
    observer.observe(el);
    for(const img of el.querySelectorAll("img")) img.draggable=false;
    if(!el.matches("button") && !el.querySelector("a,button")) el.tabIndex=0;
    el.addEventListener("keydown",e=>{
      const step={ArrowUp:[0,-12],ArrowDown:[0,12],ArrowLeft:[-12,0],ArrowRight:[12,0]}[e.key];
      if(!step || drag || !activate()) return;
      e.preventDefault();
      const r=el.getBoundingClientRect(),b=bounds(el);
      storePosition(position({el,b,x:r.left+step[0],y:r.top+step[1],grabX:0,grabY:0}));
      restore();
    });
  }
  return ()=>{stop(false);observer.disconnect();};
}
