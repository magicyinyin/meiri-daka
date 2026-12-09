// The build embeds the same offline-capable HTML as GitHub Pages.
const APP_HTML = /*DAKA_APP_HTML*/ "";
const DIARY_ASSETS = /*DAKA_DIARY_ASSETS*/ {};
const MAX_PATCH = 2 * 1024 * 1024;
const MAX_BOOK = 4 * 1024 * 1024;
const MAX_PHOTO = 5 * 1024 * 1024;
const encoder = new TextEncoder();
const boolFields = new Set([
  "breakfastDone", "lunchDone", "lunchWalk", "dinnerDone", "dinnerWalk", "strength",
  "reduced", "prepBreakfast", "prepLunch", "prepVeg", "meal1Indulgent", "meal2Indulgent",
  "meal1Done", "meal2Done", "walkOptional"
]);
const choiceFields = new Set(["breakfast","lunchProtein","dinnerProtein","prepChoice","meal1Protein","meal2Protein"]);
const cardIds = new Set([
  "breakfastDone", "lunchDone", "lunchWalk", "dinnerDone", "dinnerWalk", "strength",
  "prepBreakfast", "meal1Done", "meal2Done", "fridayPrep", "weekendActivity"
]);
const customId = id => typeof id === "string" && /^custom_[A-Za-z0-9_-]{8,64}$/.test(id);
const memoId = id => typeof id === "string" && /^memo_[A-Za-z0-9_-]{8,64}$/.test(id);
function validPhotoField(id) {
  return typeof id === "string" && (cardIds.has(id) || customId(id) || memoId(id) || decorPhotoField.test(id) || /^eat_[A-Za-z0-9_-]{8,64}$/.test(id) ||
    /^extra_[A-Za-z0-9_-]{1,39}$/.test(id));
}
const dict = value => value !== null && typeof value === "object" && !Array.isArray(value);
const allowedKeys = (value, keys) => dict(value) && Object.keys(value).every(k => keys.includes(k));
const shortText = (s, max) => typeof s === "string" && s.trim().length > 0 && s.length <= max;
const noCache = {
  "Cache-Control":"private, no-store", "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"same-origin"
};

class ClientError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
function requireOk(condition, status = 400, message = "请求格式不正确。") {
  if (!condition) throw new ClientError(status, message);
}
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status, headers: { ...noCache, "Content-Type":"application/json; charset=utf-8" }
  });
}
function validDay(day) {
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + "T00:00:00Z");
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === day;
}
function validExtra(item) {
  return allowedKeys(item, ["id","title","done"]) && shortText(item.id, 100) &&
    shortText(item.title, 80) && typeof item.done === "boolean";
}
const luoboIds = new Set(["bowl","tilt","sleep","lounge","drink","keys","birthday","peek","chin","duvet","hide","walk","meal","move","prep","yay","sketch-bowl","sketch-tilt","sketch-sleep","sketch-lounge"]);
const dietActions = new Set(["water","pair","walk","color","fish","grain","egg","beans","lean","steam","sauce","light","greens","fruit","leaf"]);
const decorPhotoField=/^deco_[A-Za-z0-9_-]{8,64}$/;
const decorTextField=/^ink_[A-Za-z0-9_-]{8,64}$/;
function validDecoration(id,piece) {
  const within=(n,min,max)=>Number.isInteger(n) && n>=min && n<=max;
  if(!piece || typeof piece!=="object" || Array.isArray(piece) ||
      !within(piece.x,0,1000) || !within(piece.y,0,1000)) return false;
  const count=Object.keys(piece).length;
  if(decorPhotoField.test(id)) return count===4 && within(piece.size,16,60) && within(piece.angle,-30,30);
  return decorTextField.test(id) && count===6 && within(piece.size,14,32) && within(piece.angle,-15,15) &&
    ["cocoa","rose","blue","leaf"].includes(piece.color) && typeof piece.text==="string" &&
    !!piece.text.trim() && piece.text.length<=60 && piece.text.split(/\r\n?|\n/).length<=4;
}
function validJournalLayout(layout) {
  if(!Array.isArray(layout) || layout.length>512) return false;
  const seen=new Set();
  return layout.every(item=>{
    if(!item || typeof item!=="object" || Array.isArray(item) || Object.keys(item).length!==3 ||
       typeof item.id!=="string" || !/^(date|weather|cat|note|(?:photo|caption|memo|check|activity):[A-Za-z0-9_-]{1,110})$/.test(item.id) ||
       seen.has(item.id) || ![item.x,item.y].every(n=>Number.isInteger(n) && n>=0 && n<=1000)) return false;
    seen.add(item.id);
    return true;
  });
}
const workoutIds=new Set(["home","dance","video","body","weights","pilates","yoga","stretch","other"]);
function validHomeSession(value) {
  const minute=n=>Number.isInteger(n) && n>=0 && n<1440;
  if(minute(value)) return true; // Original time-only check-ins.
  if(!value || typeof value!=="object" || Array.isArray(value) || Object.keys(value).length!==5) return false;
  const {time,kind,minutes,kcal,manual}=value;
  return minute(time) && typeof kind==="string" && workoutIds.has(kind) &&
    (minutes===null || Number.isInteger(minutes) && minutes>=1 && minutes<=1440) &&
    (kcal===null || Number.isInteger(kcal) && kcal>=0 && kcal<=20000) &&
    typeof manual==="boolean" && (manual ? kcal!==null : kcal===null || minutes!==null && kind!=="other");
}
function validFieldChange(change) {
  if (!allowedKeys(change, ["day","field","value"]) || !validDay(change.day)) return false;
  const { field, value } = change;
  if (!Object.hasOwn(change, "value")) return false;
  if (typeof field !== "string") return false;
  if (field === "dietPlan") {
    return value === null || allowedKeys(value,["mode","actions"]) && ["window","energy","regular"].includes(value.mode) &&
      Array.isArray(value.actions) && new Set(value.actions).size===value.actions.length && value.actions.every(id=>dietActions.has(id));
  }
  if (field.startsWith("habit_") && dietActions.has(field.slice(6))) return value === null || typeof value === "boolean";
  // Optional values entered on the profile screen. Store tenths of a kg.
  if (field === "weight10" || field === "weightGoal10") {
    const today = new Date(Date.now()+8*3600000).toISOString().slice(0,10);
    return value === null || change.day <= today && Number.isInteger(value) &&
      (value >= 1 && value <= 5000 || field === "weightGoal10" && value === 0);
  }
  if (field === "waterGoal") return value === null || Number.isInteger(value) && value >= 0 && value <= 10000;
  if (/^water_[A-Za-z0-9_-]{8,64}$/.test(field)) return value === null || Number.isInteger(value) && value > 0 && value <= 5000;
  if (field === "energyGoal") return value === null || value === 0 || Number.isInteger(value) && value >= 1200 && value <= 6000;
  if (/^home_[A-Za-z0-9_-]{8,64}$/.test(field)) {
    return value===null || change.day<=new Date(Date.now()+8*3600000).toISOString().slice(0,10) && validHomeSession(value);
  }
  if (field === "firstBite" || field === "lastBite") {
    return value === null || Number.isInteger(value) && value >= 0 && value < 1440;
  }
  if (/^eat_[A-Za-z0-9_-]{8,64}$/.test(field)) {
    return value === null || allowedKeys(value, ["time","kind","name","kcal","ml"]) &&
      (!Object.hasOwn(value,"ml") || Number.isInteger(value.ml) && value.ml >= 0 && value.ml <= 10000) &&
      Number.isInteger(value.time) && value.time >= 0 && value.time < 1440 &&
      ["早餐","午餐","晚餐","加餐","饮料","第一餐","第二餐"].includes(value.kind) && shortText(value.name,100) &&
      (value.kcal === null || Number.isInteger(value.kcal) && value.kcal >= 0 && value.kcal <= 20000);
  }
  if (/^luobo_[A-Za-z0-9_-]{8,64}$/.test(field)) {
    const within = (n,min,max)=>Number.isInteger(n) && n>=min && n<=max;
    return value===null || change.day <= new Date(Date.now()+8*3600000).toISOString().slice(0,10) &&
      allowedKeys(value,["pose","x","y","size","angle"]) && luoboIds.has(value.pose) &&
      within(value.x,0,1000) && within(value.y,0,1000) && within(value.size,16,38) && within(value.angle,-30,30);
  }
  if (decorPhotoField.test(field) || decorTextField.test(field)) {
    return value===null || change.day <= new Date(Date.now()+8*3600000).toISOString().slice(0,10) &&
      validDecoration(field,value);
  }
  if (field === "luoboSticker") return value === null || luoboIds.has(value) &&
    change.day <= new Date(Date.now()+8*3600000).toISOString().slice(0,10);
  if (field === "journalLayout") return value===null || change.day <= new Date(Date.now()+8*3600000).toISOString().slice(0,10) &&
    validJournalLayout(value);
  if (field === "journalArrangement") return value === null || value === "cascade" || value === "fan";
  if (field === "journalFeaturedPhoto") return value===null || change.day <= new Date(Date.now()+8*3600000).toISOString().slice(0,10) &&
    (value==="auto" || validPhotoField(value));
  if (field === "weatherStamp") return value === null || (typeof value === "string" && /^[晴大部朗多云阴雾毛雨雪阵雷]+ · -?\d{1,2}°C$/.test(value) && value.length < 25);
  if (typeof field === "string" && field.startsWith("label_")) {
    return validPhotoField(field.slice(6)) && (value === null || typeof value === "string" && value.length <= 120);
  }
  if (!(boolFields.has(field) || choiceFields.has(field) || customId(field) || memoId(field) || field === "extras" || field === "journalNote")) return false;
  if (value === null) return true;
  if (memoId(field)) {
    return allowedKeys(value, ["title", "body"]) && typeof value.title === "string" &&
      value.title.length <= 120 && typeof value.body === "string" && value.body.length <= 3000 &&
      Boolean(value.title.trim() || value.body.trim());
  }
  if (field === "journalNote") return typeof value === "string" && value.length <= 300;
  if (field === "extras") return Array.isArray(value) && value.length <= 100 && value.every(validExtra);
  if (choiceFields.has(field)) return typeof value === "string" && value.length <= 100;
  return typeof value === "boolean";
}
function validPlan(plan) {
  if (!allowedKeys(plan, ["from","week"]) || !validDay(plan.from) ||
      !Array.isArray(plan.week) || plan.week.length !== 7) return false;
  return plan.week.every(items => {
    if (!Array.isArray(items) || items.length > 100) return false;
    const ids = new Set();
    return items.every(item => {
      if (!allowedKeys(item,["id","title"]) || ids.has(item.id)) return false;
      ids.add(item.id);
      if (!customId(item.id) && !cardIds.has(item.id)) return false;
      return item.title === undefined ? !customId(item.id) : shortText(item.title, 80);
    });
  });
}
async function readBytes(request, max) {
  requireOk(Number(request.headers.get("content-length") || 0) <= max, 413, "内容太大。");
  requireOk(request.body, 400);
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw new ClientError(413, "内容太大。");
      }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const part of chunks) { bytes.set(part, offset); offset += part.byteLength; }
  return bytes;
}
async function readPatch(request) {
  requireOk(request.headers.get("content-type")?.split(";")[0].trim() === "application/json", 415);
  const bytes = await readBytes(request, MAX_PATCH);
  let patch;
  try { patch = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(bytes)); }
  catch { throw new ClientError(400, "无法读取打卡数据。"); }
  requireOk(allowedKeys(patch, ["changes","plans","onlyMissing"]) && (patch.onlyMissing === undefined || typeof patch.onlyMissing === "boolean") && (patch.changes !== undefined || patch.plans !== undefined));
  if (patch.changes !== undefined) {
    requireOk(Array.isArray(patch.changes) && patch.changes.length <= 25000 &&
      patch.changes.every(validFieldChange));
  }
  if (patch.plans !== undefined) {
    requireOk(Array.isArray(patch.plans) && patch.plans.length <= 1500 && patch.plans.every(validPlan));
  }
  return patch;
}
function verifyPhoto(bytes, type) {
  const prefix = (...seq) => seq.every((b,i) => bytes[i] === b);
  const tag = (i,n) => String.fromCharCode(...bytes.subarray(i,i+n));
  const signature = type === "image/webp" ? tag(0,4)==="RIFF" && tag(8,4)==="WEBP" :
    type === "image/png" ? prefix(137,80,78,71,13,10,26,10) :
    type === "image/jpeg" && prefix(255,216,255);
  requireOk(bytes.length >= 24 && signature, 415, "请选择 PNG、JPEG 或 WebP 照片。");
}
function emptyState() {
  return { generation: crypto.randomUUID(), days:{}, plans:[], photos:{}, obsolete:[], purges:[] };
}
function bookView(state) { return { days:state.days, plans:state.plans, photos:state.photos }; }
async function userPrefix(id) {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(id)));
  return "books/" + [...bytes].map(x => x.toString(16).padStart(2, "0")).join("") + "/";
}
async function snapshot(store) {
  const object = await store.bucket.get(store.root + "book.json");
  return { state:object ? await object.json() : emptyState(), etag:object?.etag };
}
// edit(state, etag) may be replayed only on a fresh snapshot; its return
// value belongs to the successful write and is never reused across retries.
async function update(store, edit, expectedGeneration) {
  for (let tries = 0; tries < 12; tries++) {
    const {state, etag} = await snapshot(store);
    if (expectedGeneration && state.generation !== expectedGeneration) {
      throw new ClientError(409, "这本手帐刚被清空，请刷新后重试。");
    }
    if (etag && !expectedGeneration) expectedGeneration = state.generation;
    const result = edit(state, etag);
    if (result === false) return state;
    state.revision = crypto.randomUUID();
    const body = JSON.stringify(state);
    requireOk(encoder.encode(body).byteLength <= MAX_BOOK, 413, "记录已达到容量上限。");
    const onlyIf = etag ? { etagMatches:etag } : new Headers({"If-None-Match":"*"});
    const saved = await store.bucket.put(store.root + "book.json", body, {
      onlyIf, httpMetadata:{contentType:"application/json"}
    });
    if (saved) return state;
    await new Promise(resolve => setTimeout(resolve, Math.min(100, 2 ** tries) + Math.random()*8));
  }
  throw new ClientError(409, "其他设备也在同步，请稍后重试。");
}
function photoKey(generation, slot, version) {
  return "photos/" + generation + "/" + slot + "/" + version;
}
// Obsolete blobs and retired generations are recorded in the same CAS as
// the index change. Cleanup is idempotent, including after a failed deletion.
async function clean(store, snapshotState) {
  const obsolete = [...snapshotState.obsolete], purges = [...snapshotState.purges];
  if (!obsolete.length && !purges.length) return;
  for (let i = 0; i < obsolete.length; i += 500) {
    await store.bucket.delete(obsolete.slice(i,i+500).map(key => store.root+key));
  }
  for (const generation of purges) {
    const prefix = store.root + "photos/" + generation + "/";
    let cursor;
    do {
      const page = await store.bucket.list({ prefix, cursor, limit:500 });
      if (page.objects.length) await store.bucket.delete(page.objects.map(o => o.key));
      cursor = page.truncated ? page.cursor : undefined;
    } while (cursor);
  }
  await update(store, state => {
    state.obsolete = state.obsolete.filter(key => !obsolete.includes(key));
    state.purges = state.purges.filter(id => !purges.includes(id));
  });
}
function queueCleanup(store, state, ctx) {
  if ((state.obsolete.length || state.purges.length) && ctx?.waitUntil) {
    ctx.waitUntil(clean(store, state).catch(() => {}));
  }
}
async function bookRoute(request, store, ctx) {
  if (request.method === "GET") {
    const {state} = await snapshot(store);
    queueCleanup(store, state, ctx);
    return json(bookView(state));
  }
  if (request.method === "PATCH") {
    const patch = await readPatch(request);
    const state = await update(store, state => {
      for (const {day,field,value} of patch.changes || []) {
        const record = state.days[day] || (state.days[day] = {});
        if (patch.onlyMissing && Object.hasOwn(record, field)) {
          if (field === "extras" && Array.isArray(record.extras) && Array.isArray(value)) {
            const ids = new Set(record.extras.map(item => item.id));
            for (const item of value) {
              if (!ids.has(item.id)) { record.extras.push(item); ids.add(item.id); }
            }
          }
          continue;
        }
        if (value === null) delete record[field];
        else record[field] = value;
        if (!Object.keys(record).length) delete state.days[day];
      }
      if (patch.plans?.length) {
        const dated = new Map(state.plans.map(p => [p.from,p]));
        for (const plan of patch.plans) {
          if (!patch.onlyMissing || !dated.has(plan.from)) dated.set(plan.from,plan);
        }
        state.plans = [...dated.values()].sort((a,b) => a.from.localeCompare(b.from));
      }
    });
    queueCleanup(store, state, ctx);
    return json(bookView(state));
  }
  if (request.method === "DELETE") {
    const state = await update(store, (s,etag) => {
      if (!etag) return false;
      if (!(Object.keys(s.days).length || s.plans.length || Object.keys(s.photos).length) && s.purges.length) return false;
      s.purges.push(s.generation);
      s.generation = crypto.randomUUID();
      s.days = {}; s.plans = []; s.photos = {};
    });
    await clean(store, state);
    return json({ok:true});
  }
  throw new ClientError(405,"此操作不可用。");
}
async function photoRoute(request, store, ctx, slot) {
  if (request.method === "GET") {
    // If another device replaces the image between these two reads, look up
    // the latest immutable version once before reporting an unavailable blob.
    for (let tries = 0; tries < 2; tries++) {
      const {state} = await snapshot(store);
      const version = state.photos[slot];
      requireOk(version, 404,"没有这张照片。");
      const object = await store.bucket.get(store.root + photoKey(state.generation,slot,version));
      if (object) return new Response(object.body, {
        headers:{...noCache, "Content-Type":object.httpMetadata.contentType, "ETag":'"'+version+'"'}
      });
    }
    throw new ClientError(503,"照片暂时无法读取。");
  }
  if (request.method === "DELETE") {
    const state = await update(store, s => {
      const old = s.photos[slot];
      if (!old) return false;
      s.obsolete.push(photoKey(s.generation,slot,old));
      delete s.photos[slot];
    });
    await clean(store,state);
    return json({ok:true});
  }
  if (request.method === "PUT") {
    const type = request.headers.get("content-type")?.split(";")[0].trim();
    const bytes = await readBytes(request,MAX_PHOTO);
    verifyPhoto(bytes, type);
    const initial = await update(store, (_,etag) => etag ? false : true);
    const onlyMissing = request.headers.get("if-none-match") === "*";
    requireOk(!onlyMissing || !initial.photos[slot], 409, "云端已有这张照片。");
    const generation = initial.generation;
    const version = crypto.randomUUID();
    const key = store.root + photoKey(generation,slot,version);
    await store.bucket.put(key, bytes, {httpMetadata:{contentType:type,cacheControl:"private, no-store"}});
    let updated;
    try {
      updated = await update(store, s => {
        const old = s.photos[slot];
        requireOk(!onlyMissing || !old, 409, "云端已有这张照片。");
        if (old) s.obsolete.push(photoKey(generation,slot,old));
        s.photos[slot]=version;
      },generation);
    } catch (err) {
      // Explicit CAS rejection guarantees this object never became current.
      // An R2 transport failure has uncertain outcome; keep the blob so a
      // committed pointer cannot be broken. A full reset sweeps the generation.
      if (err instanceof ClientError) await store.bucket.delete(key);
      throw err;
    }
    queueCleanup(store,updated,ctx);
    return json({version});
  }
  throw new ClientError(405,"此操作不可用。");
}
export default {
  async fetch(request, env, ctx) {
    try {
      const url = new URL(request.url);
      if (["/","/index.html"].includes(url.pathname) && ["GET","HEAD"].includes(request.method)) {
        return new Response(request.method === "HEAD" ? null : APP_HTML, {
          headers:{...noCache,"Content-Type":"text/html; charset=utf-8"}
        });
      }
      if (Object.hasOwn(DIARY_ASSETS, url.pathname)) {
        requireOk(request.method === "GET" || request.method === "HEAD", 405);
        const [type, base64] = DIARY_ASSETS[url.pathname];
        const bytes = request.method === "HEAD" ? null : Uint8Array.from(atob(base64), c => c.charCodeAt(0));
        return new Response(bytes, {headers:{
          "Content-Type":type, "Cache-Control":"public, max-age=86400", "X-Content-Type-Options":"nosniff"
        }});
      }
      requireOk(url.pathname.startsWith("/api/"),404,"没有这个页面。");
      // These request headers are set by the Sites dispatch layer, which
      // authenticates the visitor before invoking the Worker.
      const id = request.headers.get("oai-authenticated-user-id");
      requireOk(id && id.trim(),401,"请先登录你的账号。");
      if (url.pathname !== "/api/me") {
        requireOk(request.headers.get("x-daka-account") === id, 412, "当前登录账号已变化，请重新载入手帐。");
      }
      if (!["GET","HEAD"].includes(request.method)) {
        requireOk(request.headers.get("origin") === url.origin,403,"请从手帐页面提交。");
      }
      for (const k of url.searchParams.keys()) requireOk(k === "v");
      if (url.pathname === "/api/me") {
        requireOk(request.method === "GET",405);
        let name = request.headers.get("oai-authenticated-user-full-name") || "";
        if (request.headers.get("oai-authenticated-user-full-name-encoding")==="percent-encoded-utf-8") {
          try { name=decodeURIComponent(name); } catch { name=""; }
        }
        return json({id,email:request.headers.get("oai-authenticated-user-email") || "",name});
      }
      const store = {bucket:env.BUCKET, root:await userPrefix(id)};
      if (url.pathname === "/api/book") return await bookRoute(request,store,ctx);
      const match = /^\/api\/photos\/(\d{4}-\d{2}-\d{2})\/([A-Za-z0-9_-]+)$/.exec(url.pathname);
      requireOk(match && validDay(match[1]) && validPhotoField(match[2]),404,"没有这张照片。");
      if (request.method==="PUT" && decorPhotoField.test(match[2])) {
        requireOk(match[1]<=new Date(Date.now()+8*3600000).toISOString().slice(0,10),400,"不能为未来日期添加贴纸。");
      }
      return await photoRoute(request,store,ctx, match[1]+"/"+match[2]);
    } catch (err) {
      if (err instanceof ClientError) return json({error:err.message},err.status);
      return json({error:"云端暂时无法完成操作，请稍后重试。"},503);
    }
  }
};
