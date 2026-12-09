  // A small JSON manifest followed by the original sticker bytes. Blob slices keep
  // exporting and restoring a large photo collection practical on a phone.
  const BACKUP_MAGIC = "DAKABK01";
  const BACKUP_MANIFEST_LIMIT = 16 * 1024 * 1024;

  function backupDay(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const date = new Date(value + "T00:00:00Z");
    return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
  }

  function backupMemoId(field) { return /^memo_[A-Za-z0-9_-]{8,64}$/.test(field); }

  function backupStickerField(field) {
    return typeof field === "string" && (Object.hasOwn(CARDS, field) || customPlanId(field) || backupMemoId(field) || decorPhotoField.test(field) || /^eat_[A-Za-z0-9_-]{8,64}$/.test(field) ||
      /^extra_[A-Za-z0-9_-]{1,39}$/.test(field));
  }

  function backupPhotoInfo(photo) {
    return photo && backupDay(photo.day) && backupStickerField(photo.field) &&
      ["image/png", "image/jpeg", "image/webp"].includes(photo.type) &&
      Number.isSafeInteger(photo.size) && photo.size > 0 && photo.size <= 5 * 1024 * 1024;
  }

  async function listGuestStickerEntries() {
    const connection = await openMealStickerDatabase();
    return new Promise(function (resolve, reject) {
      const entries = [];
      const tx = connection.transaction("stickers", "readonly");
      const cursor = tx.objectStore("stickers").openCursor();
      cursor.onsuccess = function () {
        const entry = cursor.result;
        if (entry) {
          entries.push({day:entry.key[0], field:entry.key[1], blob:entry.value});
          entry.continue();
        }
      };
      tx.oncomplete = function () { resolve(entries); };
      tx.onabort = function () { reject(tx.error || new Error("无法读取本机贴纸，请重试。")); };
    });
  }

  async function createGuestBackup(book, localPhotoEntries) {
    const snapshot = JSON.parse(JSON.stringify({days:book.days, plans:book.plans || []}));
    const entries = await (typeof localPhotoEntries === "function" ? localPhotoEntries() : localPhotoEntries);
    if (!Array.isArray(entries)) throw new Error("无法读取本机贴纸。");
    const photos = [], blobs = [];
    for (const entry of entries) {
      if (!entry.blob) continue; // Journal entries also include unphotographed check-ins.
      const p = {day:entry.day, field:entry.field, type:entry.blob.type, size:entry.blob.size};
      if (!backupPhotoInfo(p)) throw new Error("有一张贴纸无法写入备份，请重试。");
      photos.push(p);
      blobs.push(entry.blob);
    }
    const manifest = new TextEncoder().encode(JSON.stringify({days:snapshot.days, plans:snapshot.plans, photos}));
    if (manifest.length > BACKUP_MANIFEST_LIMIT) throw new Error("这份备份的记录目录过大。");
    const head = new Uint8Array(12);
    head.set(new TextEncoder().encode(BACKUP_MAGIC));
    new DataView(head.buffer).setUint32(8, manifest.length);
    return new File([head, manifest].concat(blobs), "一口一页-" + todayKey() + ".daka", {type:"application/octet-stream"});
  }

  function backupCheck(valid) {
    if (!valid) throw new Error("无法读取备份，请选择完整的 .daka 手账文件。");
  }

  function backupChanges(days) {
    backupCheck(days && typeof days === "object" && !Array.isArray(days));
    const defaults = blank();
    const changes = [];
    for (const [day, record] of Object.entries(days)) {
      backupCheck(backupDay(day) && record && typeof record === "object" && !Array.isArray(record));
      for (const [field, value] of Object.entries(record)) {
        if (Object.hasOwn(FIELDS, field) || customPlanId(field) || field === "meal1Indulgent" || field === "meal2Indulgent") {
          backupCheck(typeof value === "boolean");
        } else if (Object.hasOwn(defaults, field) && typeof defaults[field] === "string") {
          backupCheck(typeof value === "string" && value.length <= 100);
        } else if (field.startsWith("label_") && backupStickerField(field.slice(6))) {
          backupCheck(typeof value === "string" && value.trim() && value.length <= 120);
        } else if (backupMemoId(field)) {
          backupCheck(value && typeof value.title === "string" && value.title.length <= 120 &&
            typeof value.body === "string" && value.body.length <= 3000 && (value.title.trim() || value.body.trim()) &&
            Object.keys(value).every(k => k === "title" || k === "body"));
        } else if (field === "dietPlan") {
          backupCheck(validDietPlan(value));
        } else if (field.startsWith("habit_") && Object.hasOwn(dietActions,field.slice(6))) {
          backupCheck(typeof value==="boolean");
        } else if (field === "weight10" || field === "weightGoal10") {
          backupCheck(!isFuture(day) && Number.isInteger(value) &&
            (value >= 1 && value <= 5000 || field === "weightGoal10" && value === 0));
        } else if (field === "waterGoal") {
          backupCheck(Number.isInteger(value) && value>=0 && value<=10000);
        } else if (waterPattern.test(field)) {
          backupCheck(Number.isInteger(value) && value>0 && value<=5000);
        } else if (field === "energyGoal") {
          backupCheck(value === 0 || Number.isInteger(value) && value >= 1200 && value <= 6000);
        } else if (homePattern.test(field)) {
          backupCheck(!isFuture(day) && validHomeSession(value));
        } else if (field === "firstBite" || field === "lastBite") {
          backupCheck(Number.isInteger(value) && value >= 0 && value < 1440);
        } else if (/^eat_[A-Za-z0-9_-]{8,64}$/.test(field)) {
          backupCheck(value && Number.isInteger(value.time) && value.time >= 0 && value.time < 1440 &&
            ["早餐","午餐","晚餐","加餐","饮料","第一餐","第二餐"].includes(value.kind) &&
            typeof value.name === "string" && value.name.trim() && value.name.length <= 100 &&
            (value.kcal === null || Number.isInteger(value.kcal) && value.kcal >= 0 && value.kcal <= 20000) &&
            (!Object.hasOwn(value,"ml") || Number.isInteger(value.ml) && value.ml>=0 && value.ml<=10000) &&
            Object.keys(value).every(k=>["time","kind","name","kcal","ml"].includes(k)));
        } else if (decorPhotoField.test(field) || decorTextField.test(field)) {
          backupCheck(validDecoration(field,value) && !isFuture(day));
        } else if (luoboField.test(field)) {
          backupCheck(validLuoboPiece(value) && !isFuture(day));
        } else if (field === "luoboSticker") {
          backupCheck(validLuobo(value) && !isFuture(day));
        } else if (field === "journalLayout") {
          backupCheck(!isFuture(day) && validJournalLayout(value));
        } else if (field === "journalArrangement") {
          backupCheck(value === "cascade" || value === "fan");
        } else if (field === "journalFeaturedPhoto") {
          backupCheck(!isFuture(day) && (value==="auto" || backupStickerField(value)));
        } else if (field === "weatherStamp") {
          backupCheck(typeof value === "string" && /^[晴大部朗多云阴雾毛雨雪阵雷]+ · -?\d{1,2}°C$/.test(value) && value.length < 25);
        } else if (field === "journalNote") {
          backupCheck(typeof value === "string" && value.length <= 300);
        } else if (field === "extras") {
          backupCheck(Array.isArray(value) && value.length <= 100 && value.every(item => item &&
            typeof item.title === "string" && item.title.trim() && item.title.length <= 80 &&
            typeof item.id === "string" && item.id.trim() && item.id.length <= 100 && typeof item.done === "boolean" &&
            Object.keys(item).every(k => ["id","title","done"].includes(k))));
        } else backupCheck(false);
        changes.push({day, field, value});
      }
    }
    return changes;
  }

  async function readGuestBackup(file) {
    backupCheck(file instanceof Blob && file.size >= 12);
    const header = await file.slice(0, 12).arrayBuffer();
    backupCheck(new TextDecoder().decode(header.slice(0, 8)) === BACKUP_MAGIC);
    const length = new DataView(header).getUint32(8);
    backupCheck(length > 0 && length <= BACKUP_MANIFEST_LIMIT && file.size >= 12 + length);
    let book;
    try { book = JSON.parse(await file.slice(12, 12 + length).text()); }
    catch (err) { backupCheck(false); }
    backupCheck(book && Array.isArray(book.plans) && Array.isArray(book.photos));
    const changes = backupChanges(book.days);
    const plans = normalizePlans(book.plans);
    backupCheck(plans.length === book.plans.length && plans.every(p => p.week.every(items => items.length <= 100)));
    let offset = 12 + length;
    const slots = new Set();
    const photos = book.photos.map(function (p) {
      backupCheck(backupPhotoInfo(p) && !slots.has(p.day + "/" + p.field) && offset + p.size <= file.size);
      slots.add(p.day + "/" + p.field);
      const blob = file.slice(offset, offset + p.size, p.type);
      offset += p.size;
      return {day:p.day, field:p.field, blob};
    });
    backupCheck(offset === file.size);
    return {changes, plans, photos, dayCount:Object.keys(book.days).length};
  }

  async function importGuestBackup(file) {
    // The account is bound before reading the file. The server also checks it
    // and conditionally fills missing values in its authoritative transaction.
    const account = cloudAccount();
    const who = cloudUser.email || cloudUser.name || account.id;
    const book = await readGuestBackup(file);
    cloudCheck(account);
    const summary = book.dayCount + " 天记录、" + book.plans.length + " 个计划版本和 " + book.photos.length + " 张贴纸";
    const weightInfo = book.changes.some(c=>c.field==="weight10" || c.field==="weightGoal10") ? "（含体重信息）" : "";
    if (!window.confirm("把备份中的" + summary + weightInfo + "补入账号「" + who + "」？已存在的内容以账号里的记录为准。")) {
      return {cancelled:true};
    }
    try {
      // Bound each request below the service limit, including custom titles and notes.
      let batch = [], size = 0;
      async function send(changes, plans) {
        cloudCheck(account);
        await cloudImportGuestBook(account.id, {changes, plans});
      }
      for (const change of book.changes) {
        const bytes = new TextEncoder().encode(JSON.stringify(change)).length;
        if (batch.length && size + bytes > 1024 * 1024) {
          await send(batch, []); batch = []; size = 0;
        }
        batch.push(change); size += bytes + 1;
      }
      if (batch.length) await send(batch, []);
      for (const plan of book.plans) await send([], [plan]);
      for (const photo of book.photos) {
        cloudCheck(account);
        await cloudImportGuestSticker(account.id, photo.day, photo.field, photo.blob);
      }
      cloudCheck(account);
    } catch (err) {
      throw new Error("导入中断。重新选择这份备份即可继续。" + (err.message || ""));
    }
    return {cancelled:false, days:book.dayCount, plans:book.plans.length, photos:book.photos.length};
  }
