// Pending photos live only in the current device's account-specific inbox.
// They never enter the journal, backups or calorie totals before confirmation.
let draftDatabase;
let draftRenderVersion = 0;
const draftJobs = new Map();

function draftOwner() {
  if (!cloudMode) return "guest";
  return cloudState==="ready" && cloudUser ? "account:"+cloudUser.id : null;
}

function clearDraftSession() {
  ++draftRenderVersion;
  draftJobs.clear();
  app.querySelector(".meal-drafts")?.remove();
}

function openDraftDatabase() {
  if (!draftDatabase) {
    draftDatabase = new Promise((resolve,reject)=>{
      const request = indexedDB.open("meal-habit-drafts-v1",1);
      request.onupgradeneeded = ()=>{
        const drafts = request.result.createObjectStore("photos",{keyPath:["owner","id"]});
        drafts.createIndex("owner","owner");
      };
      request.onerror = ()=>reject(request.error);
      request.onsuccess = ()=>{
        const database = request.result;
        database.onversionchange = ()=>{database.close();draftDatabase=null;};
        database.onclose = ()=>{draftDatabase=null;};
        resolve(database);
      };
    }).catch(error=>{draftDatabase=null;throw error;});
  }
  return draftDatabase;
}

async function draftTransaction(mode,operation) {
  const database=await openDraftDatabase();
  return new Promise((resolve,reject)=>{
    const tx=database.transaction("photos",mode);
    const request=operation(tx.objectStore("photos"));
    tx.oncomplete=()=>resolve(request?.result);
    tx.onabort=()=>reject(tx.error || new Error("暂时无法读写待确认照片。"));
  });
}

function clearMealDrafts(owner) {
  if (!owner) return;
  return draftTransaction("readwrite",store=>{
    const request=store.index("owner").openCursor(owner);
    request.onsuccess=()=>{
      const cursor=request.result;
      if (cursor) {cursor.delete();cursor.continue();}
    };
  });
}

function deleteMealDraft(draft) {
  return draftTransaction("readwrite",store=>store.delete([draft.owner,draft.id]));
}

async function makeMealSticker(source) {
  let image;
  try {image=await cutMealSticker(source);}
  catch {image=scenePhoto(source);}
  return encodeSticker(image);
}

// Preview and confirmation share the work. Reopening after suspension resumes
// missing results from the saved image, even if the old page was killed.
function prepareMealDraft(draft,source) {
  if (draftJobs.has(draft.id)) return draftJobs.get(draft.id);
  const sticker=draft.sticker ? Promise.resolve(draft.sticker) : makeMealSticker(source).catch(()=>null);
  const predictions=draft.predictions ? Promise.resolve(draft.predictions) : recognizeFood(source).catch(()=>null);
  const job={sticker,predictions};
  draftJobs.set(draft.id,job);
  Promise.all([sticker,predictions]).then(([image,foods])=>{
    if (draftJobs.get(draft.id)!==job || draft.sticker && draft.predictions) return;
    // An interrupted job cannot restore an already discarded or confirmed photo.
    return draftTransaction("readwrite",store=>{
      const request=store.get([draft.owner,draft.id]);
      request.onsuccess=()=>{
        if (request.result) store.put({...request.result,sticker:image,predictions:foods});
      };
    });
  }).catch(()=>{/* The original photo is sufficient if there is no room for the cache. */})
    .finally(()=>{if(draftJobs.get(draft.id)===job) draftJobs.delete(draft.id);});
  return job;
}

async function stashMealPhoto(day,meal,source,captured,epoch) {
  const owner=draftOwner();
  const photo=await new Promise(resolve=>source.toBlob(resolve,"image/jpeg",.9));
  if (epoch!==photoEpoch || !owner) return;
  if (!photo?.size) throw new Error("无法保存这张照片。");
  const draft={owner,id:crypto.randomUUID(),created:Date.now(),day,meal,photo,...captured};
  await draftTransaction("readwrite",store=>store.add(draft));
  if (epoch===photoEpoch) prepareMealDraft(draft,source);
}

async function openMealDraft(button,summary) {
  const epoch=photoEpoch;
  button.disabled=true;
  try {
    const draft=await draftTransaction("readonly",store=>store.get([summary.owner,summary.id]));
    if (!button.isConnected || epoch!==photoEpoch || app.querySelector("dialog[open]")) return;
    if (!draft || get(draft.day)["eat_"+draft.id]) return renderMealDrafts();
    const source=await decodeMealPhoto(draft.photo);
    if (!button.isConnected || epoch!==photoEpoch || app.querySelector("dialog[open]")) return;
    editIntake(draft.day,null,{kind:mealNames[draft.meal],time:draft.time,draft},source);
  } catch {
    if (button.isConnected) window.alert("暂时打不开这张照片，请再试一次。");
  } finally {
    button.disabled=false;
  }
}

// Guard the stable intake ID against fast double taps and confirmation in a second tab.
async function withMealDraft(draft,change) {
  const perform=async()=>{
    const stored=await draftTransaction("readonly",store=>store.getKey([draft.owner,draft.id]));
    if (!stored || draft.owner!==draftOwner() || get(draft.day)["eat_"+draft.id]) {
      throw new Error("这张照片已经处理过了，请关闭后刷新。");
    }
    await change();
  };
  if (!navigator.locks) return perform();
  return navigator.locks.request("meal-draft-"+draft.id,perform);
}

function draftRow(draft) {
  const button=document.createElement("button");
  button.type="button";
  button.className="meal-draft";
  const img=document.createElement("img");
  img.alt="";
  const url=URL.createObjectURL(draft.photo);
  img.onload=img.onerror=()=>URL.revokeObjectURL(url);
  img.src=url;
  const label=document.createElement("span");
  const date=draft.day===todayKey()?"":formatMD(draft.day)+" ";
  label.textContent=date+mealNames[draft.meal]+" · "+clockText(draft.time);
  const note=document.createElement("small");
  note.textContent="照片已暂存本机";
  label.append(note);
  const action=document.createElement("b");
  action.textContent="待确认";
  button.append(img,label,action);
  button.onclick=()=>openMealDraft(button,draft);
  return button;
}

async function renderMealDrafts() {
  const version=++draftRenderVersion;
  const owner=draftOwner();
  const main=app.querySelector("main.col");
  if (!owner || !main || bookTab!=="today" || isFuture(selected) || !window.indexedDB) return;
  let drafts;
  try {
    drafts=await draftTransaction("readonly",store=>store.index("owner").getAll(owner));
  } catch {
    // Capture itself falls back to immediate confirmation if storage is unavailable.
    return;
  }
  if (version!==draftRenderVersion || !main.isConnected || owner!==draftOwner()) return;
  const visible=drafts.filter(draft=>{
    if (get(draft.day)["eat_"+draft.id]) {
      if (!cloudMode || !cloudVolatileQueue.size) deleteMealDraft(draft).catch(()=>{});
      return false;
    }
    return draft.day===selected || selected===todayKey() && !isFuture(draft.day);
  }).sort((a,b)=>b.created-a.created);
  const camera=main.querySelector(".meal-camera");
  if (camera) {
    const field=camera.closest("[data-photo-field]").dataset.photoField;
    const pending=visible.some(d=>d.meal===field && d.day===selected);
    const name=camera.querySelector("[data-capture-name]");
    if (name && !get(selected)[field] && !mealRows(get(selected),field).length) {
      name.textContent=pending?"再拍一份":"拍"+mealNames[field];
      camera.querySelector("input").setAttribute("aria-label",pending?"再拍一份"+mealNames[field]:name.textContent);
    }
  }
  const old=main.querySelector(".meal-drafts");
  if (!visible.length) {old?.remove();return;}
  const list=document.createElement("section");
  list.className="meal-drafts";
  list.setAttribute("aria-label","待确认的餐食照片");
  list.append(draftRow(visible[0]));
  if (visible.length>1) {
    const more=document.createElement("details");
    const summary=document.createElement("summary");
    summary.textContent="还有 "+(visible.length-1)+" 张待确认";
    more.append(summary);
    more.open=!!old?.querySelector("details[open]");
    for (const draft of visible.slice(1)) more.append(draftRow(draft));
    list.append(more);
  }
  if (old) old.replaceWith(list);
  else {
    const focus=main.querySelector(".focus-card");
    if (focus) focus.after(list);
    else main.prepend(list);
  }
}
