  // Account mode is enabled only by the hosted build. Never seed it from guest data.
  var cloudUser = null;
  var cloudState = "loading";
  var cloudMessage = "";
  var cloudEpoch = 0;
  var cloudMirror = { days: {}, plans: [] };
  var cloudPhotos = {};
  var cloudBlobCache = new Map();
  var cloudTail = Promise.resolve();
  var cloudFlushFlight = null;
  var cloudRefreshFlight = null;
  var cloudRetry = null;
  var cloudRetryMs = 1000;
  var cloudClock = 0;
  var cloudVolatileQueue = new Map();

  function cloudCopy(value) { return JSON.parse(JSON.stringify(value)); }

  function cloudChanged() {
    window.dispatchEvent(new Event("daka-cloud-state"));
  }

  function cloudIdentity(state, user, message) {
    ++cloudEpoch;
    clearTimeout(cloudRetry);
    cloudRetry = null;
    cloudUser = user;
    cloudState = state;
    cloudMessage = message || "";
    cloudPhotos = {};
    cloudBlobCache.clear();
    db = { days: {}, plans: [] };
    cloudMirror = cloudCopy(db);
    cloudChanged();
  }

  function cloudAccount() {
    if (cloudState !== "ready" || !cloudUser) throw new Error("请先登录你的手账账号。");
    return { id: cloudUser.id, epoch: cloudEpoch };
  }

  function cloudCheck(account) {
    if (!cloudUser || account.epoch !== cloudEpoch || account.id !== cloudUser.id) {
      throw new Error("账号已切换，请重新打开手账。");
    }
  }

  async function cloudRequest(path, options, account) {
    if (account) cloudCheck(account);
    var headers = new Headers(options && options.headers);
    if (account) headers.set("X-Daka-Account", account.id);
    var response = await fetch(path, Object.assign({}, options, { headers: headers, cache: "no-store", credentials: "same-origin" }));
    if (account) cloudCheck(account);
    if ([401,403,412].includes(response.status) || response.redirected || /text\/html/i.test(response.headers.get("content-type") || "")) {
      cloudIdentity("login", null, "请重新登录后打开你的手账。");
      throw new Error(cloudMessage);
    }
    if (!response.ok && !(options && options.allow404 && response.status === 404)) {
      var body = await response.json().catch(function () { return {}; });
      var problem = new Error(body.error || "云端暂时无法完成操作，请重试。");
      problem.status = response.status;
      throw problem;
    }
    return response;
  }

  function cloudPrefix(id) { return "meal-habit-outbox-v1:" + encodeURIComponent(id) + ":"; }

  function cloudQueue(id) {
    var prefix = cloudPrefix(id);
    var list = new Map();
    for (var i = 0; i < localStorage.length; i++) {
      var key = localStorage.key(i);
      if (key && key.startsWith(prefix)) {
        var raw = localStorage.getItem(key);
        if (raw) list.set(key, JSON.parse(raw));
      }
    }
    cloudVolatileQueue.forEach(function (patch, key) { if (key.startsWith(prefix)) list.set(key, patch); });
    return Array.from(list, function (item) { return { key: item[0], patch: item[1] }; })
      .sort(function (a,b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; });
  }

  function cloudForget(key) {
    localStorage.removeItem(key);
    cloudVolatileQueue.delete(key);
  }

  // ensure(day) materializes blank defaults. Persist only semantically edited fields.
  function cloudDiff(old, current) {
    var patch = { changes: [] };
    var defaults = blank();
    var dates = new Set(Object.keys(old.days).concat(Object.keys(current.days)));
    dates.forEach(function (day) {
      var before = old.days[day] || {}, after = current.days[day] || {};
      new Set(Object.keys(before).concat(Object.keys(after))).forEach(function (field) {
        var empty = Object.hasOwn(defaults, field) ? defaults[field] : field === "journalNote" ? "" : false;
        var a = Object.hasOwn(before, field) ? before[field] : empty;
        var b = Object.hasOwn(after, field) ? after[field] : empty;
        if (JSON.stringify(a) !== JSON.stringify(b)) {
          patch.changes.push({day: day, field: field, value: Object.hasOwn(after,field) ? after[field] : null});
        }
      });
    });
    var prior = new Map((old.plans || []).map(function (p) { return [p.from, JSON.stringify(p)]; }));
    var plans = (current.plans || []).filter(function (p) { return prior.get(p.from) !== JSON.stringify(p); });
    if (plans.length) patch.plans = plans;
    return patch;
  }

  function cloudOverlay(book, patch) {
    (patch.changes || []).forEach(function (c) {
      var d = book.days[c.day] || (book.days[c.day] = {});
      if (c.value === null) delete d[c.field];
      else d[c.field] = c.value;
      if (!Object.keys(d).length) delete book.days[c.day];
    });
    if (patch.plans) {
      var versions = new Map(book.plans.map(function (p) { return [p.from,p]; }));
      patch.plans.forEach(function (p) { versions.set(p.from,p); });
      book.plans = Array.from(versions.values()).sort(function (a,b) { return a.from.localeCompare(b.from); });
    }
  }

  function cloudAdopt(remote, account) {
    cloudCheck(account);
    if (!remote.days || Array.isArray(remote.days) || !Array.isArray(remote.plans) || !remote.photos) throw new Error("无法读取云端手账。");
    var book = { days: remote.days, plans: remote.plans };
    cloudQueue(account.id).forEach(function (job) { cloudOverlay(book, job.patch); });
    db = book;
    cloudMirror = cloudCopy(book);
    cloudPhotos = remote.photos;
  }

  // One ordered stream for snapshots and mutations. Web Locks also order replays by tabs on this device.
  function cloudSerial(account, fn) {
    var run = function () {
      cloudCheck(account);
      var work = function () { cloudCheck(account); return fn(); };
      return navigator.locks ? navigator.locks.request(cloudPrefix(account.id), work) : work();
    };
    var result = cloudTail.then(run, run);
    cloudTail = result.catch(function () {});
    return result;
  }

  async function cloudDrain(account) {
    var jobs = cloudQueue(account.id);
    for (var job of jobs) {
      var resp = await cloudRequest("/api/book", {
        method: "PATCH", headers: {"Content-Type":"application/json"}, body: JSON.stringify(job.patch)
      }, account);
      var remote = await resp.json();
      cloudCheck(account);
      cloudForget(job.key);
      cloudAdopt(remote, account);
    }
  }

  function cloudScheduleRetry(account) {
    if (cloudRetry !== null || !cloudUser || account.epoch !== cloudEpoch) return;
    cloudRetry = setTimeout(function () { cloudRetry = null; cloudFlush(); }, cloudRetryMs);
    cloudRetryMs = Math.min(cloudRetryMs * 2, 60000);
  }

  function cloudFlush() {
    if (cloudFlushFlight || cloudState !== "ready") return cloudFlushFlight;
    var account = cloudAccount();
    var failure = false;
    cloudFlushFlight = cloudSerial(account, function () { return cloudDrain(account); }).then(function () {
      cloudCheck(account);
      cloudRetryMs = 1000;
      cloudMessage = "";
      saveError = false;
      cloudChanged();
    }).catch(function (err) {
      failure = true;
      if (account.epoch !== cloudEpoch) return;
      saveError = true;
      cloudMessage = "待同步：" + err.message;
      cloudChanged();
      if (!err.status || err.status === 409 || err.status === 429 || err.status >= 500) cloudScheduleRetry(account);
    }).finally(function () {
      cloudFlushFlight = null;
      if (cloudState === "ready" && (!failure || account.epoch !== cloudEpoch) && cloudQueue(cloudUser.id).length) cloudFlush();
    });
    return cloudFlushFlight;
  }

  function cloudSave() {
    var account = cloudAccount();
    var patch = cloudDiff(cloudMirror, db);
    if (!patch.changes.length && !patch.plans) return;
    cloudClock = Math.max(Date.now(), cloudClock + 1);
    var key = cloudPrefix(account.id) + String(cloudClock).padStart(16,"0") + "-" + crypto.randomUUID();
    var raw = JSON.stringify(patch);
    try { localStorage.setItem(key, raw); }
    catch (err) {
      cloudVolatileQueue.set(key, JSON.parse(raw));
      saveError = true;
      cloudMessage = "本机暂时无法保留待同步记录，请保持页面打开。";
      cloudChanged();
    }
    cloudMirror = cloudCopy({days:db.days, plans:db.plans || []});
    cloudFlush();
  }

  async function refreshCloud() {
    if (cloudRefreshFlight) return cloudRefreshFlight;
    cloudRefreshFlight = (async function () {
      var startEpoch = cloudEpoch;
      try {
        var who = await (await cloudRequest("/api/me")).json();
        if (startEpoch !== cloudEpoch) return false;
        if (!who || typeof who.id !== "string" || !who.id) throw new Error("未取得账号身份。");
        if (!cloudUser || who.id !== cloudUser.id) cloudIdentity("loading", who, "");
        var account = {id: who.id, epoch: cloudEpoch};
        await cloudSerial(account, async function () {
          var remote = await (await cloudRequest("/api/book", {}, account)).json();
          cloudAdopt(remote, account);
        });
        cloudCheck(account);
        cloudState = "ready";
        cloudMessage = "";
        cloudChanged();
        if (cloudQueue(account.id).length) cloudFlush();
        return true;
      } catch (err) {
        if (cloudState !== "login") {
          if (cloudState !== "ready") cloudIdentity("error", null, err.message);
          else { cloudMessage = "云端暂时无法刷新。"; cloudChanged(); }
        }
        return false;
      }
    })().finally(function () { cloudRefreshFlight = null; });
    return cloudRefreshFlight;
  }

  async function initCloudSession() {
    db = {days:{}, plans:[]};
    return refreshCloud();
  }

  function cloudPhotoPath(day, field) {
    return "/api/photos/" + encodeURIComponent(day) + "/" + encodeURIComponent(field);
  }

  async function cloudReadMealSticker(day, field) {
    var account = cloudAccount(), slot = day + "/" + field;
    var version = cloudPhotos[slot];
    if (!version) return null;
    var cacheKey = slot + "/" + version;
    if (cloudBlobCache.has(cacheKey)) return cloudBlobCache.get(cacheKey);
    var response = await cloudRequest(cloudPhotoPath(day,field) + "?v=" + encodeURIComponent(version), {allow404:true}, account);
    if (response.status === 404) return null;
    var blob = await response.blob();
    cloudCheck(account);
    if (cloudPhotos[slot] === version) {
      if (cloudBlobCache.size >= 12) cloudBlobCache.delete(cloudBlobCache.keys().next().value);
      cloudBlobCache.set(cacheKey, blob);
    }
    return blob;
  }

  async function cloudSaveMealSticker(day, field, blob) {
    var account = cloudAccount();
    return cloudSerial(account, async function () {
      var resp = await cloudRequest(cloudPhotoPath(day,field), {method:"PUT",headers:{"Content-Type":blob.type},body:blob}, account);
      var meta = await resp.json();
      cloudCheck(account);
      cloudPhotos[day + "/" + field] = meta.version;
    });
  }

  async function cloudDeleteMealSticker(day, field) {
    var account = cloudAccount();
    return cloudSerial(account, async function () {
      await cloudRequest(cloudPhotoPath(day,field), {method:"DELETE"}, account);
      delete cloudPhotos[day + "/" + field];
    });
  }

  async function cloudJournalEntries() {
    var account = cloudAccount();
    var slots = new Set(Object.keys(cloudPhotos));
    Object.keys(db.days).forEach(function (day) {
      Object.keys(db.days[day]).forEach(function (field) {
        if (db.days[day][field] === true && (Object.hasOwn(CARDS,field) || customPlanId(field))) slots.add(day + "/" + field);
      });
      (db.days[day].extras || []).forEach(function (extra) {
        if (extra.done) slots.add(day + "/extra_" + extra.id);
      });
    });
    var entries = Array.from(slots).sort().reverse().map(function (slot) {
      var parts = slot.split("/");
      var day = parts[0], field = parts[1], rec = db.days[day] || {};
      var extra = field.startsWith("extra_") && (rec.extras || []).find(function (e) { return e.id === field.slice(6); });
      var memo = field.startsWith("memo_") && rec[field];
      var card = extra || memo ? null : planCard(field,day);
      var done = field === "fridayPrep" ? rec.prepBreakfast : field === "weekendActivity" ?
        rec.strength || rec.reduced || rec.walkOptional : extra ? extra.done : rec[field];
      var label = (extra && extra.title) || (memo && memo.title) || rec["label_" + field] || (card && card.title) || "";
      return {day:day,field:field,label:label,body:memo ? memo.body : "",done:memo ? false : !!done,blob:null};
    });
    var next = 0;
    async function read() {
      while (next < entries.length) {
        cloudCheck(account);
        var item = entries[next++];
        item.blob = await cloudReadMealSticker(item.day,item.field);
      }
    }
    await Promise.all(Array.from({length:Math.min(entries.length,4)}, read));
    cloudCheck(account);
    return entries;
  }

  async function cloudClearRecords() {
    var account = cloudAccount();
    return cloudSerial(account, async function () {
      var jobs = cloudQueue(account.id);
      await cloudRequest("/api/book", {method:"DELETE"}, account);
      jobs.forEach(function (job) { cloudForget(job.key); });
      cloudBlobCache.clear();
      cloudAdopt({days:{},plans:[],photos:{}}, account);
      cloudMessage = "";
      saveError = false;
      cloudChanged();
    });
  }


  function cloudImportAccount(id) {
    var account = cloudAccount();
    if (account.id !== id) throw new Error("当前账号已改变，请重新确认导入。");
    return account;
  }

  async function cloudImportGuestBook(id, patch) {
    var account = cloudImportAccount(id);
    return cloudSerial(account, async function () {
      await cloudDrain(account);
      var body = { onlyMissing:true, changes:patch.changes || [] };
      if (patch.plans) body.plans = patch.plans;
      var response = await cloudRequest("/api/book", {
        method:"PATCH", headers:{"Content-Type":"application/json"}, body:JSON.stringify(body)
      }, account);
      cloudAdopt(await response.json(), account);
      cloudChanged();
    });
  }

  async function cloudImportGuestSticker(id, day, field, blob) {
    var account = cloudImportAccount(id);
    return cloudSerial(account, async function () {
      try {
        var response = await cloudRequest(cloudPhotoPath(day,field), {
          method:"PUT", headers:{"Content-Type":blob.type, "If-None-Match":"*"}, body:blob
        }, account);
        var photo = await response.json();
        cloudCheck(account);
        cloudPhotos[day + "/" + field] = photo.version;
        return true;
      } catch (err) {
        if (err.status !== 409) throw err;
        var refreshed = await (await cloudRequest("/api/book",{},account)).json();
        cloudAdopt(refreshed,account);
        if (!cloudPhotos[day + "/" + field]) throw err;
        return false;
      }
    });
  }
