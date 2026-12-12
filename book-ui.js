// The original GitHub address stays local. Only the login site's own origin calls its API.
var BOOK_ACCOUNT_URL = "https://meiri-daka-shouzhang.qqqq1479757542.chatgpt.site";
var BOOK_GUEST_URL = "https://magicyinyin.github.io/meiri-daka/";
var cloudMode = location.origin === BOOK_ACCOUNT_URL;
var bookTab = "today";
var shownRhythm = null;
var bookMode = "days";
var bookRenderVersion = 0;
var bookDispose = null;
var bookAccountKey;
var journalReadingDay = "";
var bookNoteDrafts = new Map();
var bookNotice = "";
var bookIcons = {
  today: '<rect x="3.5" y="4" width="17" height="17" rx="4"/><path d="M8 2.5v3m8-3v3M7 10h10m-9 5 2 2 5-5"/>',
  journal: '<path d="M3 5c4-1.3 6-.8 9 1.3 3-2.1 5-2.6 9-1.3v14c-4-1.1-6-.6-9 1.5C9 18.4 7 17.9 3 19zM12 6.3v14"/>',
  profile: '<circle cx="12" cy="8" r="3.7"/><path d="M4.5 20c.5-4.3 3-6.3 7.5-6.3s7 2 7.5 6.3"/>'
};

function bookNav() {
  var labels = {today:"今天", journal:"手账", profile:"我的"};
  var active = bookTab === "weight" || bookTab === "trends" ? "profile" : bookTab;
  return '<nav class="book-nav" aria-label="主导航">' + Object.keys(labels).map(function (key) {
    return '<button type="button" data-act="tab" data-tab="' + key + '"' +
      (key === active ? ' aria-current="page"' : '') + '><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      bookIcons[key] + '</svg><span>' + labels[key] + '</span></button>';
  }).join("") + '</nav>';
}

function bookItemLabel(day, field) {
  var record = db.days[day] || {};
  if (intakePattern.test(field)) return record[field]?.name || record["label_" + field] || "饮食";
  if (recMemo(field)) {
    var memo = memoDayEntries(day, record).find(function (item) { return item.field === field; });
    return memo && memo.label || record["label_" + field] || "生活备忘";
  }
  if (field.startsWith("extra_")) {
    var extra = extrasOf(record).find(function (item) { return "extra_" + item.id === field; });
    return extra && extra.title || record["label_" + field] || "当天小事";
  }
  var card = planCard(field, day);
  return record["label_" + field] || (card && card.title) || "日常记录";
}
function recMemo(field) { return /^memo_[A-Za-z0-9_-]{8,64}$/.test(field); }

function bookPhotoAllowed(day, field) {
  if (!backupDay(day) || isFuture(day) || cloudMode && cloudState !== "ready") return false;
  if (recMemo(field)) return !!get(day)[field];
  if (field.startsWith("extra_")) return extrasOf(get(day)).some(function (item) { return "extra_" + item.id === field; });
  return agendaFields(day).includes(field) || planItems(day).some(item=>item.id===field);
}

function bookDayNote() {
  var stored = get(selected).journalNote || "";
  if (isFuture(selected)) return "";
  var draft = bookNoteDrafts.has(selected) ? bookNoteDrafts.get(selected) : stored;
  return '<details class="day-note"' + (bookNoteDrafts.has(selected) ? ' open' : '') + '><summary>' +
    (stored ? '今天的小事 · 已记下' : '记一句今天的小事') + '</summary><form class="note-form" data-note-form><label>今天想记住什么？' +
    '<textarea name="journalNote" maxlength="300" rows="3" placeholder="散步时，第一次闻到了桂花香。">' + esc(draft) +
    '</textarea></label><button type="submit">保存到当天手账</button></form></details>';
}

function bookProfile() {
  var login = '<h2>本机手账</h2><p class="book-sub">记录保存在这个浏览器。想在另一台设备翻到同一本手账，可以登录使用。</p>' +
    '<a class="book-button primary" href="' + BOOK_ACCOUNT_URL + '/">登录并同步</a>';
  if (cloudMode) login = '<h2>' + esc(cloudUser.name || cloudUser.email || "我的账号") + '</h2><p class="book-sub">同一 ChatGPT 账号可以在另一台设备打开这本手账。</p>' +
    '<div class="book-actions"><button class="book-button" data-act="refresh-cloud">同步最新记录</button>' +
    '<button class="book-button" data-act="book-logout">退出登录</button></div>';
  var data = cloudMode ? '<p class="book-sub">可从原网址导出本机手账，再选取备份。已有的云端内容会保留。</p>' +
    '<label class="book-button backup-picker">导入本机手账<input type="file" data-book-import accept=".daka"></label>' :
    '<p class="book-sub">备份包含体重、饮食、计划、备忘和贴纸，请妥善保管。你可以自行导入登录后的手账。</p>' +
    '<button class="book-button" data-act="book-export">导出本机手账</button>';
  return '<main class="book-main"><div class="review-head"><h1 class="book-heading">我的</h1><span class="review-brand"><img src="assets/diary/luobo-180-v2.png" alt="" width="32" height="32">一口一页</span></div>' + profileReviewLinks() + '<section class="account-card profile-options">' + login +
    '<button class="book-button" data-act="choose-diet">饮食目标与模板 · '+dietModes[dietMode(todayKey())][0]+'</button>' +
    (dietMode(todayKey())==="regular" ? "" : '<button type="button" class="book-button" data-food="goal">每日热量目标 · ' + (energyGoal(todayKey()) || '估算') + '</button>') +
    '<p class="book-notice" role="status" data-cloud-status></p></section>' + planEditorSection() +
    (weatherEnabled() ? '<button type="button" class="book-button" data-act="weather-off">关闭本机自动天气</button>' : '') +
    '<details class="account-card"><summary>手账数据</summary>' + data +
    '<p><button class="reset" data-act="reset">' + (cloudMode ? '清空我的云端手账' : '清除本机记录') + '</button></p></details>' +
    '<p class="book-notice" role="status" data-book-status></p></main>';
}

function bookGate() {
  var waiting = cloudState === "loading";
  var err = cloudState === "error";
  return '<main class="book-main login-brand"><img src="assets/diary/luobo-180-v2.png" width="100" height="100" alt=""><h1 class="book-heading">一口一页</h1><p class="login-motto">拍照记三餐，把今天贴进手账。</p><section class="cloud-gate"><h2>' +
    (waiting ? '正在打开手账…' : err ? '暂时连不上手账' : '打开自己的手账') + '</h2>' +
    (waiting ? '' : '<p class="book-sub">' + (err ? esc(cloudMessage) : '用自己的 ChatGPT 账号登录，就能在手机和其他设备上查看同一本手账。') + '</p><div class="book-actions">' +
    (err ? '<button class="book-button primary" data-act="refresh-cloud">重新连接</button>' : '<a class="book-button primary" href="/signin-with-chatgpt?return_to=%2F">使用 ChatGPT 登录</a>') +
    '<a class="book-button" href="' + BOOK_GUEST_URL + '">打开本机手账</a></div>') + '</section></main>';
}

function bookSetStatus(message) {
  bookNotice = message;
  var target = app.querySelector("[data-book-status]");
  if (target) target.textContent = message;
}
function bookCloudStatus() {
  var target = app.querySelector("[data-cloud-status]");
  if (target) target.textContent = cloudMode ? cloudMessage : "";
}

async function bookDrawDays(container, stamp) {
  var notes = {}, memos = {}, weather = {}, recordDays = [];
  var photos = [], imageReadFailed = false;
  try {
    photos = cloudMode ? await cloudJournalEntries() : await listGuestStickerEntries();
  } catch (error) { imageReadFailed = true; }
  if (stamp !== bookRenderVersion || !container.isConnected) return;
  var bySlot = new Map(), decorations = new Map(), photographedMeals = new Set();
  photos.forEach(function (entry) {
    var slot = entry.day + "/" + entry.field;
    if (decorPhotoField.test(entry.field)) {
      if (entry.blob) decorations.set(slot,entry.blob);
      return;
    }
    var label = bookItemLabel(entry.day,entry.field);
    var dish = isMeal(entry.field) && db.days[entry.day]?.["eat_"+entry.field]?.name;
    var annotation = dish && dish !== label ? label+" · "+dish : label;
    var intake = intakePattern.test(entry.field) && db.days[entry.day]?.[entry.field];
    if (intake && mealByKind(intake.kind)) {
      label = intake.kind;
      annotation = intake.name===label ? label : label+" · "+intake.name;
      if (entry.blob) photographedMeals.add(entry.day+"/"+mealByKind(intake.kind));
    }
    bySlot.set(slot, Object.assign({}, entry, {label,annotation}));
  });
  Object.entries(db.days).forEach(function (pair) {
    var day = pair[0], record = pair[1];
    if (hasJournalActivity(day)) recordDays.push(day);
    if (record.weatherStamp) weather[day] = record.weatherStamp;
    notes[day] = record.journalNote || "";
    memos[day] = memoDayEntries(day, record);
    var fields = new Set(agendaFields(day));
    Object.keys(record).forEach(function (field) {
      if (Object.hasOwn(CARDS,field) || customPlanId(field)) fields.add(field);
    });
    var done = new Map();
    fields.forEach(function (field) {
      var checked = field === "fridayPrep" ? record.prepBreakfast : field === "weekendActivity" ?
        record.walkOptional || record.strength || record.reduced : satisfied(field,record,day);
      if (checked) done.set(field,bookItemLabel(day,field));
    });
    extrasOf(record).forEach(function (extra) { if (extra.done) done.set("extra_" + extra.id, extra.title); });
    done.forEach(function (label, field) {
      var slot = day + "/" + field, entry = bySlot.get(slot) || {day:day,field:field,label:label};
      if (!entry.blob && photographedMeals.has(slot)) {
        bySlot.delete(slot);
        return;
      }
      entry.done = true;
      bySlot.set(slot,entry);
    });
  });
  var dispose = await renderJournal(container, Array.from(bySlot.values()), {
    today:todayKey(), initialDay:journalReadingDay, notes:notes, memos:memos, weather:weather, recordDays:recordDays,
    dateBar:app.querySelector("[data-diary-dates]"),
    arrangeBar:app.querySelector(".book-switch"),
    stickerDays:Object.keys(db.days).filter(day=>!isFuture(day) && (validLuobo(db.days[day].luoboSticker) || db.days[day].journalLayout?.length || placedJournalPieces(db.days[day]).length)),
    stickerForDay:function (day) { return db.days[day]?.luoboSticker; },
    layoutForDay:day=>db.days[day]?.journalLayout,
    featuredForDay:day=>db.days[day]?.journalFeaturedPhoto,
    onFeature:(form,day,field)=>sheetSave(form,day,data=>{data.journalFeaturedPhoto=field;}),
    onLayout:saveJournalLayout,
    stickersForDay:day=>placedJournalPieces(db.days[day]),
    decorationPhoto:(day,id)=>decorations.get(day+"/"+id),
    onDecorate:editLuoboSticker,
    onMoveSticker:moveJournalPiece,
    onEditSticker:editJournalPiece,
    arrangementForDay:function (day) { return (db.days[day] || {}).journalArrangement; },
    onDay:function (day) { journalReadingDay = day; },
    orderForDay:function (day) { return agendaFields(day).concat(extrasOf(get(day)).map(function (item) { return "extra_" + item.id; })); },
    onWeather:function () {
      if (weatherEnabled() || confirm("开启当地天气？会使用保留一位小数的大致位置向 Open-Meteo 查询天气。手账仅保存天气和温度，可以在「我的」关闭。")) captureDayWeather(true);
    },
    onWrite:function () {
      pickedField = "";
      lastMarked = "";
      selected = todayKey();
      bookTab = "today";
      renderBook(false);
      var form = app.querySelector("[data-note-form]");
      if (form) {
        form.closest("details").open = true;
        form.elements.journalNote.focus();
      }
    }
  });
  if (stamp !== bookRenderVersion) { dispose(); return; }
  bookDispose = dispose;
  if (imageReadFailed) {
    var notice = document.createElement("p");
    notice.className = "book-notice col"; notice.textContent = "贴纸暂时没有读全，重新打开此页可再试一次。";
    container.prepend(notice);
  }
}

function renderBook(keepScroll) {
  if (weatherRequests) captureDayWeather(false);
  var y = keepScroll ? window.scrollY : 0;
  var weekOpen = keepScroll && app.querySelector("[data-week][open]");
  var details = keepScroll && app.querySelector("[data-focus-details][open]");
  var openOther = keepScroll && app.querySelector(".diet-other[open]");

  var detailId = details && details.closest(".focus-card").dataset.focus;
  var stamp = ++bookRenderVersion;
  if (bookDispose) { bookDispose(); bookDispose = null; }
  if (cloudMode && cloudState !== "ready") app.innerHTML = bookGate();
  else if (!dietFor(todayKey()) || bookTab === "setup") renderDietSetup();
  else if (bookTab === "today") {
    shownRhythm = selected === todayKey() ? todayRhythm(selected,minuteNow()) : null;
    app.innerHTML = '<header class="top">' + header(weekOpen,shownRhythm) + '</header><main class="col">' + main(detailId,shownRhythm) +
      bookDayNote() + memoComposer(selected) + '<p class="book-notice" data-book-status role="status"></p></main>' + bookNav();
    if (openOther && app.querySelector(".diet-other")) app.querySelector(".diet-other").open=true;

    renderMealDrafts();
    loadDayPhotos();
  } else if (bookTab === "weight") { app.innerHTML = weightPage() + bookNav(); bookCloudStatus(); }
  else if (bookTab === "trends") { app.innerHTML = weekPage() + bookNav(); }
  else if (bookTab === "profile") { app.innerHTML = bookProfile() + bookNav(); bookCloudStatus(); }
  else {
    app.innerHTML = '<main class="scrapbook"><header class="scrapbook-header col"><h1>我的手账</h1><div data-diary-dates></div></header>' +
      '<div class="book-switch col" aria-label="手账视图">' +
      '<button data-act="book-mode" data-mode="days" aria-pressed="' + (bookMode === "days") + '">日记页</button>' +
      '<button data-act="book-mode" data-mode="memos" aria-pressed="' + (bookMode === "memos") + '">生活备忘</button>' +
      '</div><div data-book-content aria-live="polite"></div></main>' + bookNav();
    var container = app.querySelector("[data-book-content]");
    if (bookMode === "memos") {
      container.className = "col";
      memoLibrary(container, db.days);
      loadDayPhotos();
    } else { container.textContent = "正在翻开手账…"; bookDrawDays(container, stamp); }
  }
  bookSetStatus(bookNotice);
  window.scrollTo(0, y);
}

function handleBookAction(el) {
  var action = el.dataset.act;
  if (action === "weather-off") { localStorage.removeItem(weatherSetting()); renderBook(true); return true; }
  if (action === "refresh-cloud" && cloudMode) {
    refreshCloud().then(function (ok) {
      if (ok) { bookNotice = "已同步最新记录"; renderBook(true); }
    });
    return true;
  }
  if (cloudMode && cloudState !== "ready") return true;
  if (action.startsWith("review-")) { handleReview(el); return true; }
  if (action === "choose-diet") {
    bookTab="setup"; renderBook(false); return true;
  }
  if (action === "tab" || action === "book-mode") {
    if (action === "tab") {
      if (!Object.hasOwn(bookIcons, el.dataset.tab)) return true;
      if (el.dataset.todayPage !== undefined) {
        bookMode = "days";
        journalReadingDay = todayKey();
      }
      if (el.dataset.tab === "today" && bookTab !== "today" && selected === todayKey()) {
        pickedField = ""; lastMarked = "";
      }
      if (bookTab !== el.dataset.tab) closePlanEditor();
      bookTab = el.dataset.tab;
    } else bookMode = el.dataset.mode === "memos" ? "memos" : "days";
    bookNotice = "";
    renderBook(false);
    return true;
  }
  if (action === "book-export") {
    el.disabled = true;
    createGuestBackup(db,listGuestStickerEntries).then(function (file) {
      var url = URL.createObjectURL(file), a = document.createElement("a");
      a.href = url; a.download = file.name; document.body.append(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); },60000);
      bookSetStatus("备份文件已生成。");
    }).catch(function (err) { bookSetStatus(err.message); }).finally(function () { el.disabled = false; });
    return true;
  }
  if (action === "book-logout" && cloudMode) {
    Promise.resolve(cloudFlush()).then(function () {
      if (cloudUser && cloudQueue(cloudUser.id).length && !confirm("仍有记录等待同步。退出后，要用同一账号再次打开此设备才能继续同步。现在退出？")) return;
      cloudIdentity("login",null,""); location.assign("/signout-with-chatgpt?return_to=%2F");
    });
    return true;
  }
  return false;
}

function startBook() {
  // A Home Screen app may resume the same document at the next meal.
  var mealPicker = null;
  app.addEventListener("click",function (event) {
    if (event.target.matches("input[type=file]")) mealPicker = event.target;
  });
  function pickerClosed(event) {
    if (event.target === mealPicker) mealPicker = null;
  }
  app.addEventListener("change",pickerClosed);
  app.addEventListener("cancel",pickerClosed,true);
  function editing() {
    return mealPicker?.isConnected || photoBusy || planDraft || bookNoteDrafts.has(selected) ||
      document.querySelector('dialog[open], [data-diet-setup], [data-memo-editor], [data-extra-form]:not([hidden]), [data-with-water][aria-pressed=true], input:focus:not([type=file]), textarea:focus, select:focus');
  }
  function refreshRhythm() {
    if (document.hidden || editing()) return;
    const today = todayKey();
    if (today !== lastKey) {
      if (selected === lastKey || mondayOf(selected) !== mondayOf(today)) {
        pickedField = "";
        lastMarked = "";
        selected = today;
      }
      lastKey = today;
      renderBook(true);
      return;
    }
    if (bookTab !== "today" || selected !== today || !shownRhythm || !app.querySelector(".mast")) return;
    const current = todayRhythm(today,minuteNow());
    const changed = current.meal !== shownRhythm.meal;
    if (!changed && current.moment === shownRhythm.moment) return;
    if (changed && pickedField === shownRhythm.meal) pickedField = "";
    renderBook(true);
  }
  document.addEventListener("visibilitychange",refreshRhythm);
  window.addEventListener("pageshow",refreshRhythm);
  setInterval(refreshRhythm,30000);
  app.addEventListener("input",function (event) {
    if (event.target.matches("[data-note-form] textarea")) bookNoteDrafts.set(selected,event.target.value);
  });
  app.addEventListener("submit",function (event) {
    if (!event.target.matches("[data-note-form]")) return;
    event.preventDefault();
    if (isFuture(selected) || cloudMode && cloudState !== "ready") return;
    ensure(selected).journalNote = event.target.elements.journalNote.value.trim().slice(0,300);
    save(); bookNoteDrafts.delete(selected);
    bookNotice = saveError ? "暂时未能保存，请重试。" : "已记入当天手账";
    renderBook(true);
  });
  app.addEventListener("change",async function (event) {
    var input = event.target;
    if (!input.matches("[data-book-import]") || !input.files.length || !cloudMode) return;
    var file = input.files[0]; input.value = ""; input.disabled = true;
    var epoch = cloudEpoch;
    try {
      var result = await importGuestBackup(file);
      if (epoch === cloudEpoch && !result.cancelled) bookSetStatus("导入完成。已有云端记录已保留。");
    } catch (error) { if (epoch === cloudEpoch) bookSetStatus(error.message); }
    finally { input.disabled = false; }
  });
  if (cloudMode) {
    window.addEventListener("daka-cloud-state",function () {
      var key = cloudState + ":" + (cloudUser ? cloudUser.id : "");
      if (bookAccountKey !== key) {
        bookAccountKey = key; reviewDay = ""; journalReadingDay = ""; bookNoteDrafts.clear(); closePlanEditor(); bookTab = "today"; bookMode = "days";
        pickedField = ""; lastMarked = ""; bookNotice = ""; selected = todayKey();
        renderBook(false);
      } else bookCloudStatus();
    });
    function syncVisible() {
      if (document.visibilityState !== "visible") return;
      var version = bookRenderVersion;
      refreshCloud().then(function (ok) {
        if (ok && version === bookRenderVersion && !editing()) renderBook(true);
      });
    }
    window.addEventListener("pageshow",function (e) { if (e.persisted) syncVisible(); });
    document.addEventListener("visibilitychange",syncVisible);
    window.addEventListener("online",syncVisible);
    renderBook(false); initCloudSession();
  } else renderBook(false);
}

// Only the weather stamp is kept in the book. Location is rounded before lookup.
var weatherRequests = new Map();
function weatherSetting() {
  return "daka-weather:" + (cloudMode ? cloudUser?.id || "signed-out" : "local");
}
function weatherEnabled() {
  try { return localStorage.getItem(weatherSetting()) === "on"; } catch { return false; }
}
function weatherName(code) {
  if (code === 0) return "晴";
  if (code === 1) return "大部晴朗";
  if (code === 2) return "多云";
  if (code === 3) return "阴";
  if ([45,48].includes(code)) return "雾";
  if ([51,53,55,56,57].includes(code)) return "毛毛雨";
  if ([61,63,65,66,67].includes(code)) return "雨";
  if ([71,73,75,77,85,86].includes(code)) return "雪";
  if ([80,81,82].includes(code)) return "阵雨";
  if ([95,96,99].includes(code)) return "雷雨";
  return "";
}
async function captureDayWeather(explicit) {
  if (cloudMode && cloudState !== "ready") return;
  var identity = weatherSetting(), epoch = cloudEpoch, day = todayKey(), slot = identity + "/" + day;
  if (get(day).weatherStamp || (!explicit && !weatherEnabled()) || weatherRequests.get(slot) === Infinity ||
      (!explicit && Date.now() < (weatherRequests.get(slot) || 0))) return;
  weatherRequests.set(slot, Infinity);
  function message(value) {
    if (identity !== weatherSetting() || epoch !== cloudEpoch) return;
    var el = document.querySelector("[data-journal-weather]");
    if (el && el.dataset.day === day) el.textContent = value;
  }
  try {
    message("正在读取天气…");
    if (!navigator.geolocation) throw Error("此浏览器无法定位");
    var pos = await new Promise(function (resolve,reject) {
      navigator.geolocation.getCurrentPosition(resolve,reject,{enableHighAccuracy:false,timeout:12000,maximumAge:600000});
    });
    if (identity !== weatherSetting() || epoch !== cloudEpoch) return;
    if (explicit) localStorage.setItem(identity,"on");
    if (!weatherEnabled()) return;
    var query = new URLSearchParams({latitude:pos.coords.latitude.toFixed(1),longitude:pos.coords.longitude.toFixed(1),
      current:"weather_code,temperature_2m",timezone:"Asia/Shanghai"});
    var response = await fetch("https://api.open-meteo.com/v1/forecast?" + query,{credentials:"omit", referrerPolicy:"no-referrer",signal:AbortSignal.timeout(14000)});
    if (!response.ok) throw Error("天气暂不可用");
    var current = (await response.json()).current;
    if (identity !== weatherSetting() || epoch !== cloudEpoch || !weatherEnabled() || day !== todayKey()) return;
    if (!current || !current.time.startsWith(day) || !Number.isFinite(current.temperature_2m) || !weatherName(current.weather_code)) throw Error("天气暂不可用");
    if (!get(day).weatherStamp) { ensure(day).weatherStamp = weatherName(current.weather_code) + " · " + Math.round(current.temperature_2m) + "°C"; save(); }
    if (bookTab === "journal" && bookMode === "days") renderBook(true);
  } catch (err) {
    message(err.code === 1 ? "未获定位 · 重试" : "天气未取得 · 重试");
  } finally { weatherRequests.set(slot,Date.now() + 300000); }
}
