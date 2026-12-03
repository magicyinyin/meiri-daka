// Life memos share their day and field key with their photo slot.
var memoLibraryStates = new WeakMap();

function memoDayEntries(day, record) {
  return Object.keys(record || {}).filter(function (field) {
    return /^memo_[A-Za-z0-9_-]{8,64}$/.test(field);
  }).map(function (field) {
    var value = record[field] || {};
    var title = typeof value.title === "string" ? value.title.trim() : "";
    var body = typeof value.body === "string" ? value.body.trim() : "";
    return { day: day, field: field, title: title, label: title || body.split("\n")[0].slice(0, 32), body: body };
  }).filter(function (entry) { return entry.label; });
}

function memoEditor(day, field) {
  return '<div class="memo-editor" data-memo-editor data-day="' + esc(day) + '" data-field="' + esc(field) + '">' +
    '<label>标题<input name="memoTitle" maxlength="120" placeholder="例如：虹桥站换乘"></label>' +
    '<label>步骤或内容<textarea name="memoBody" rows="4" maxlength="3000" placeholder="写下下次想用到的步骤…"></textarea></label>' +
    '<div class="book-actions"><button class="book-button primary" type="button" data-act="memo-save">保存备忘</button>' +
    '<button class="book-button" type="button" data-act="memo-cancel">取消</button></div>' +
    '<p class="memo-status" role="status"></p></div>';
}

function memoRecordView(entry, showDate) {
  var day = entry.day, id = entry.field;
  return '<details class="memo-record" data-memo-record data-day="' + esc(day) + '" data-field="' + esc(id) + '">' +
    '<summary><span>' + esc(entry.label) + '</span>' + (showDate ? '<small>' + esc(day) + '</small>' : '') + '</summary>' +
    '<div class="memo-read">' + (entry.body ? '<p class="memo-body">' + esc(entry.body) + '</p>' : '') +
    photoControls(day, id, isFuture(day)) + (!isFuture(day) ? '<button class="book-button" type="button" data-act="memo-edit">编辑备忘</button>' : '') +
    '</div></details>';
}

function memoComposer(day) {
  var entries = memoDayEntries(day, get(day));
  if (isFuture(day) && !entries.length) return "";
  return '<section class="memo-today" data-memo-composer data-day="' + esc(day) + '">' +
    '<div class="memo-bar"><h2>生活备忘</h2>' +
    (isFuture(day) ? '' : '<button class="book-button" type="button" data-act="memo-new">写备忘</button>') +
    '</div><div data-memo-new-editor></div>' + entries.map(function (entry) { return memoRecordView(entry, false); }).join("") + '</section>';
}

function memoLibrary(container, days) {
  container.innerHTML = '<section class="memo-library"><label class="memo-search">搜索生活备忘' +
    '<input type="search" data-memo-search placeholder="搜标题或正文"></label><div data-memo-results></div></section>';
  var library = container.firstElementChild;
  var results = library.querySelector("[data-memo-results]");
  var search = library.querySelector("[data-memo-search]");
  var entries = Object.keys(days || {}).sort().reverse().flatMap(function (day) {
    return memoDayEntries(day, days[day]);
  });
  function refresh() {
    var words = search.value.normalize("NFKC").trim().toLowerCase().split(/\s+/).filter(Boolean);
    var found = entries.filter(function (entry) {
      var text = (entry.label + "\n" + entry.body).normalize("NFKC").toLowerCase();
      return words.every(function (word) { return text.includes(word); });
    });
    results.innerHTML = found.length ? found.map(function (item) { return memoRecordView(item, true); }).join("") :
      '<p class="memo-empty">' + (entries.length ? '没有找到匹配的备忘。' : '还没有生活备忘。可以在今天页记下想留用的经验。') + '</p>';
  }
  memoLibraryStates.set(library, { entries: entries, refresh: refresh });
  search.addEventListener("input", refresh);
  refresh();
}

function handleMemoAction(el) {
  var action = el.dataset.act;
  if (!["memo-new", "memo-edit", "memo-cancel", "memo-save"].includes(action)) return false;
  var composer = el.closest("[data-memo-composer]");
  var record = el.closest("[data-memo-record]");
  var editor = el.closest("[data-memo-editor]");
  var library = el.closest(".memo-library");
  var day = (editor || record || composer).dataset.day;
  if (isFuture(day)) return true;
  var id = (editor || record || composer).dataset.field || "";
  var holder = record || composer.querySelector("[data-memo-new-editor]");
  if (action === "memo-new" || action === "memo-edit") {
    var existing = holder.querySelector("[data-memo-editor]");
    if (!existing) {
      holder.insertAdjacentHTML("beforeend", memoEditor(day, id));
      existing = holder.querySelector("[data-memo-editor]");
      if (record) {
        var value = get(day)[id] || {};
        existing.querySelector("[name=memoTitle]").value = value.title || "";
        existing.querySelector("[name=memoBody]").value = value.body || "";
        record.querySelector(".memo-read").hidden = true;
      }
    }
    existing.querySelector("[name=memoTitle]").focus();
    return true;
  }
  if (action === "memo-cancel") {
    editor.remove();
    if (record) record.querySelector(".memo-read").hidden = false;
    return true;
  }
  var title = editor.querySelector("[name=memoTitle]").value.trim();
  var body = editor.querySelector("[name=memoBody]").value.trim();
  if (!title && !body) {
    editor.querySelector(".memo-status").textContent = "请写下标题或内容。";
    return true;
  }
  if (!id) id = "memo_" + crypto.randomUUID();
  var dayRecord = ensure(day);
  dayRecord[id] = { title: title, body: body };
  save();
  if (library) {
    var state = memoLibraryStates.get(library);
    var item = state.entries.find(function (entry) { return entry.day === day && entry.field === id; });
    if (item) Object.assign(item, memoDayEntries(day, dayRecord).find(function (entry) { return entry.field === id; }));
    state.refresh();
    var updated = library.querySelector('[data-field="' + id + '"][data-day="' + day + '"]');
    if (updated) updated.open = true;
  } else {
    render(true);
    var saved = document.querySelector('[data-memo-record][data-field="' + id + '"][data-day="' + day + '"]');
    if (saved) saved.open = true;
  }
  return true;
}
