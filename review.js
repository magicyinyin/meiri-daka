// Weights stay on the profile subpage. They never populate setup or diary text.
let weightRange=30, reviewDay="", reviewDayOpen=false;
function profileReviewLinks() {
  return `<section class="profile-reviews" aria-label="记录与回顾">
    <button type="button" class="review-entry scale-entry" data-act="review-weight">
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="#71445a" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true">
      <rect x="4" y="5" width="40" height="38" rx="11" fill="#f9cecf"/>
      <path d="M11 15Q24 5 37 15L32 25Q24 20 16 25Z" fill="#fffdfa"/><path d="M24 22L28 14" stroke-linecap="round"/>
      <path d="M13 32h4m14 0h4M21 33q3 4 6 0" stroke-linecap="round"/>
    </svg><span><b>体重记录</b><small>记体重 · 看曲线 · 设目标</small></span><span class="review-open">打开</span></button>
    <button type="button" class="review-entry trend-entry" data-act="review-trends">
      <svg width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="var(--done-ink)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <rect x="4" y="5" width="40" height="38" rx="10" fill="#dfedca"/>
        <path d="M12 14v20h24M16 27l6-7 6 4 7-10"/>
        <circle cx="35" cy="14" r="2.5" fill="#fffdfa"/>
      </svg><span><b>趋势</b><small>每周回顾 · 饮食、饮水和运动</small></span><span class="review-open">打开</span>
    </button>
  </section>`;
}
function recordedWeight(x) { return Number.isInteger(x) && x>0 && x<=5000; }
function kg(x) { return (Math.round(x)/10).toFixed(1); }
function weightsUntil(today) {
  return Object.keys(db.days).filter(key=>key<=today && backupDay(key) && recordedWeight(db.days[key].weight10))
    .sort().map(day=>({day,value:db.days[day].weight10}));
}
function weightGoal(today) {
  const since=Object.keys(db.days).filter(k=>k<=today && Number.isInteger(db.days[k].weightGoal10)).sort().pop();
  return since ? db.days[since].weightGoal10 : 0;
}
function measuredWeek(rows,from,to) {
  const active=rows.filter(r=>r.day>=from && r.day<=to);
  const count=active.length;
  const mean=count ? active.reduce((sum,r)=>sum+r.value,0)/count : null;
  return {count,mean};
}
function weightComparison(current,previous) {
  if(!current.count && !previous.count) return "这两周还没有称重记录。";
  if(!current.count) return "本周称重后，就能和上周比较。";
  if(!previous.count) return "上周没有称重记录，暂时无法比较。";
  // Stored weights and means are in tenths of a kilogram.
  const delta=current.mean-previous.mean;
  if(!delta) return "两周的实测均重持平。";
  if(Math.abs(delta)<1) return "两周的实测均重相差不到 0.1 kg。";
  return "本周均重比上周"+(delta>0?"高 ":"低 ")+kg(Math.abs(delta))+" kg。";
}
function weightChart(rows,today,range) {
  const first=addDays(today,1-range);
  const points=rows.filter(r=>r.day>=first && r.day<=today);
  if(!points.length) return `<div class="scale-empty"><img src="${STICKERS.prep}" alt="">
    <p>${rows.length?"这段时间还没有记录":"从第一笔体重开始"}<small>${rows.length?"可以切换时间范围，或补记之前的体重。":"没记的日子会留空。"}</small></p></div>`;
  const values=points.map(r=>r.value);
  const lower=Math.min(...values),upper=Math.max(...values);
  const step=Math.max(5,Math.ceil((upper-lower)/2)+1);
  const mid=Math.round((upper+lower)/2);
  const bottom=Math.max(0,mid-step);
  const x=day=>48+249*Math.round((parseUTC(day)-parseUTC(first))/86400000)/(range-1);
  const y=value=>133-107*(value-bottom)/(2*step);
  const grid=[0,1,2].map(i=>{
    const val=bottom+step*i;
    return `<path d="M45 ${y(val)} H299" stroke="#e7dae1" stroke-dasharray="3 4"/>
      <text x="38" y="${y(val)+4}" text-anchor="end">${kg(val)}</text>`;
  }).join("");
  // Keep dates to scale. A gap in measurements gets a dashed connector.
  const lines=points.slice(1).map(({day,value},i)=>{
    const prev=points[i];
    return `<path d="M${x(prev.day)} ${y(prev.value)} L${x(day)} ${y(value)}" fill="none" stroke="#ac5675" stroke-width="2.3" ${addDays(prev.day,1)===day?"":'stroke-dasharray="3 5"'}/>`;
  }).join("");
  const dots=points.map(({day,value},i)=>`<circle cx="${x(day)}" cy="${y(value)}" r="${i===points.length-1?4.8:points.length>40?2:3.6}" stroke="#a64169" stroke-width="1.7" fill="${i===points.length-1?"#f4a9b6":"#fffdfa"}"><title>${day} · ${kg(value)} kg</title></circle>`).join("");
  const middle=addDays(first,Math.floor((range-1)/2));
  return `<svg class="scale-plot" role="img" aria-label="近${range}天共记录${points.length}天，最低${kg(lower)}公斤，最高${kg(upper)}公斤" viewBox="0 0 310 166">
    ${grid}${lines}${dots}<text x="46" y="159">${formatShort(first)}</text>
    <text x="${x(middle)}" y="159" text-anchor="middle">${formatShort(middle)}</text>
    <text x="301" y="159" text-anchor="end">今天</text></svg>
    <p class="scale-note">${points.length===1?"已有 1 笔，再记一次就能看到曲线。":"共记录 "+points.length+" 天 · 虚线表示中间没有记录"}</p>`;
}
function weightPage() {
  const today=todayKey(),rows=weightsUntil(today),latest=rows.at(-1),goal=weightGoal(today);
  const monday=mondayOf(today);
  const current=measuredWeek(rows,monday,today);
  const previous=measuredWeek(rows,addDays(monday,-7),addDays(monday,-1));
  const average=(label,week)=>`<div><dt>${label}</dt><dd><strong>${week.count?kg(week.mean)+' <small>kg</small>':"—"}</strong><span>实测 ${week.count} 天</span></dd></div>`;
  const history=rows.slice().reverse().map(r=>`<button data-act="review-measure" data-day="${r.day}"><span>${r.day===today?"今天":r.day.replaceAll("-",".")}</span><b>${kg(r.value)} kg</b><span>修改</span></button>`);
  return `<main class="book-main review-main">
    <header class="review-head"><h1 class="book-heading">体重记录</h1><button data-act="tab" data-tab="profile">返回我的</button></header>
    <section class="scale-paper">
      <div class="scale-read"><div><small>${latest?"最近一次 · "+(latest.day===today?"今天":latest.day):"今天"}</small>
        <strong>${latest?kg(latest.value)+' <em>kg</em>':"还没称重"}</strong></div>
        <button class="scale-record" data-act="review-measure">${latest?.day===today?"修改今天":"记体重"}</button></div>
      <div class="range-tabs" role="group" aria-label="体重趋势范围">${[7,30,90].map(n=>`<button data-act="review-range" data-range="${n}" aria-pressed="${weightRange===n}">近 ${n} 天</button>`).join("")}</div>
      ${weightChart(rows,today,weightRange)}
      <div class="scale-comparison"><dl>${average("本周均重",current)}${average("上周均重",previous)}</dl>
        <p>${weightComparison(current,previous)}</p></div>
      <button class="scale-goal" data-act="review-goal">目标体重 <span>${goal?kg(goal)+" kg":"选填"}</span></button>
    </section>
    <div class="review-head"><h2>称重记录</h2><button data-act="review-measure" data-past>补记体重</button></div>
    <div class="scale-history">${history.slice(0,5).join("")}${history.length>5?`<details><summary>更早的 ${history.length-5} 笔</summary>${history.slice(5).join("")}</details>`:""}</div>
    <p class="scale-note">均值只算记录过的日子。体重只在此页展示，${cloudMode?"保存后随当前账号同步。":"保存在这个浏览器，也会包含在导出的备份中。"}</p>
    <p class="book-notice" role="status" data-cloud-status></p></main>`;
}
function editWeight(day,goal=false) {
  const today=todayKey(),field=goal?"weightGoal10":"weight10";
  const form=nutritionSheet(goal?"目标体重":"记体重",
    (goal?"":`<label>称重日期<input type="date" name="when" required min="1900-01-01" max="${today}" value="${day}"></label>`)+
    `<label>${goal?"目标体重":"体重"}（kg）<input name="mass" required type="number" step="0.1" min="0.1" max="500" inputmode="decimal" placeholder="精确到 0.1 kg"></label>
    <p>${goal?"目标只供自己参考，不会自动调整热量或进食时间。":"每天留一笔。选择已有记录的日期可以修改或删除。"}${cloudMode?"保存后将同步到你的账号。":"仅保存在本机，可随备份导出。"}</p>`+
    sheetSubmit("保存")+'<button type="button" data-clear-mass hidden></button>');
  const f=form.elements, clear=form.querySelector("[data-clear-mass]");
  function load() {
    if(!goal) day=f.when.value;
    const value=goal?weightGoal(today):db.days[day]?.weight10;
    f.mass.value=value?kg(value):"";
    clear.hidden=!value;
    clear.textContent=goal?"取消目标":"删除这次记录";
    form.querySelector("[type=submit]").textContent=value?"保存修改":"保存";
  }
  load();
  if(!goal) f.when.onchange=load;
  function commit(value) {
    if(!backupDay(day) || day>today || !goal && f.when.value!==day) return;
    sheetSave(form,day,d=>{
      if(value===null) delete d[field]; else d[field]=value;
    });
  }
  clear.onclick=()=>{
    if(confirm(goal?"取消目标体重？会保留所有称重记录。":"删除 "+day+" 的体重记录？")) commit(goal?0:null);
  };
  form.onsubmit=e=>{
    e.preventDefault();
    const value=Math.round(f.mass.valueAsNumber*10);
    if(form.checkValidity() && recordedWeight(value)) commit(value);
  };
  if(goal || day===today) f.mass.focus();
}


// Only habits feed this page. A glass of water alone is not a meal.
function weekSnapshot(day,today) {
  const monday=mondayOf(day),sessions=homeSessions(day).filter(s=>s.key<=today);
  const days=Array.from({length:7},(_,i)=>{
    const key=addDays(monday,i),future=key>today;
    const record=future?{}:db.days[key]||{};
    const entries=future?[]:intakeRows(record);
    const meals=Object.keys(mealNames).filter(id=>record[id] || entries.some(row=>row.kind===mealNames[id]));
    const food=!!meals.length || entries.some(row=>row.kind!=="饮料" && row.kcal!==0);
    const fluid=future?{total:0,goal:0}:fluidState(key);
    const training=sessions.filter(s=>s.key===key);
    const walks=["lunchWalk","dinnerWalk"].filter(id=>record[id]);
    return {key,future,meals,entries,food,water:fluid.total,goal:fluid.goal,walks,activity:walks.length,
      training,workout:workoutSummary(training),sessions:training.length};
  });
  const count=fn=>days.filter(fn).length;
  const sum=field=>days.reduce((n,d)=>n+d[field],0);
  return {days,workout:workoutSummary(sessions),foodDays:count(d=>d.food),exercise:sessions.length,walks:sum("activity"),
    waterDays:count(d=>d.water>0),goalDays:count(d=>d.goal>0),
    reached:count(d=>d.goal>0 && d.water>=d.goal),water:sum("water")};
}
function weeklyHeadline(s,current) {
  const week=current?"这周":"那周";
  if(s.exercise>=2) return week+"居家运动了 "+s.exercise+" 次，完成了周目标。";
  if(s.exercise===1) return week+"记了 1 次居家运动，"+(current?"再动 1 次就达标。":"当周目标是 2 次。");
  if(s.walks) return week+"饭后活动了 "+s.walks+" 次。";
  if(s.foodDays) return week+"有 "+s.foodDays+" 天记下了吃过的食物。";
  if(s.waterDays) return week+"有 "+s.waterDays+" 天记下了喝过的水和饮品。";
  if(s.days.some(d=>d.entries.length)) return week+"留下了饮品记录。";
  return week+"还没有饮食、饮水或运动记录。";
}
function reviewDayDetails(d) {
  const groups=new Map(d.meals.map(id=>[mealNames[id],[]]));
  for(const row of d.entries) {
    if(!groups.has(row.kind)) groups.set(row.kind,[]);
    groups.get(row.kind).push(clockText(row.time)+"　"+row.name);
  }
  for(const rows of groups.values()) if(!rows.length) rows.push("已打卡");
  if(d.water) groups.set("饮用量",[fluidText(d.water,d.goal)]);
  if(d.activity) groups.set("饭后活动",d.walks.map(id=>id==="lunchWalk"?"午餐后":"晚餐后"));
  if(d.sessions) {
    const showEnergy=dietMode(d.key)!=="regular";
    const workouts=d.training.map(session=>{
      const parts=[clockText(session.time),workoutTypes[session.kind][0]];
      if(session.minutes!==null) parts.push(session.minutes+" 分钟");
      if(showEnergy && session.kcal!==null) parts.push((session.manual?"记录消耗 ":"估算消耗约 ")+session.kcal+" 千卡");
      return parts.join(" · ");
    });
    groups.set("居家运动",workouts);
  }
  const list=Array.from(groups,([name,rows])=>`<div><dt>${esc(name)}</dt><dd>${rows.map(row=>`<span>${esc(row)}</span>`).join("")}</dd></div>`).join("");
  return `<h3>${formatMD(d.key)}的记录</h3>${list?"<dl>"+list+"</dl>":"<p>这天还没有饮食、饮水或运动记录。</p>"}`;
}
function weekPage() {
  const today=todayKey(),anchor=reviewDay && reviewDay<=today ? reviewDay : today;
  const s=weekSnapshot(anchor,today),first=s.days[0].key,last=s.days[6].key;
  const current=last>=today,selected=reviewDayOpen && s.days.find(d=>d.key===reviewDay && !d.future);
  const dateLabel=first.slice(0,4)===today.slice(0,4)?formatMD(first):first.slice(0,4)+"年"+formatMD(first);
  const weekdays="一二三四五六日";
  const days=s.days.map((d,i)=>{
    const label=formatMD(d.key)+" 星期"+weekdays[i]+(d.key===today?"，今天":d.future?"，尚未到来":"");
    return `<button type="button" data-act="review-day" data-day="${d.key}" aria-controls="review-day-details"
      aria-pressed="${selected?.key===d.key}" aria-label="${label}" ${d.key===today?'aria-current="date"':""} ${d.future?"disabled":""}>
      <span>${d.key===today?"今天":"周"+weekdays[i]}</span><b>${Number(d.key.slice(-2))}</b></button>`;
  }).join("");
  const stats=[["记饮食",s.foodDays+" 天"],["日均饮用",s.waterDays?Math.round(s.water/s.waterDays)+" mL":"暂无记录"],
    ["饭后活动",s.walks+" 次"],["居家运动",s.exercise+" 次 / 目标 2 次"]];
  if(s.waterDays && s.goalDays) stats.push(["达到饮用目标",s.reached+" 天"]);
  if(s.workout.known && dietMode(current?today:last)!=="regular") {
    const partial=s.workout.known<s.workout.count?"（"+s.workout.known+" 次有记录）":"";
    stats.push(["运动消耗","约 "+s.workout.kcal+" 千卡"+partial]);
  }
  const summary=weeklyHeadline(s,current);
  const summaryBody=`<span class="week-sentence">${summary}</span><img alt="" src="${s.exercise>=2?STICKERS.yay:STICKERS.move}">`;
  const hasRecords=s.days.some(d=>d.food || d.water || d.activity || d.sessions || d.entries.length);
  return `<main class="book-main review-main">
    <header class="review-head"><h1 class="book-heading">每周回顾</h1><button data-act="tab" data-tab="profile">返回我的</button></header>
    ${hasRecords?`<details class="week-paper"><summary class="week-top">${summaryBody}<small>全周统计</small></summary>
      <dl class="week-totals">${stats.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}</dl>
      ${s.waterDays?'<p class="scale-note">日均饮用量只算有饮用记录的日子。</p>':""}</details>`:`<div class="week-paper week-top">${summaryBody}</div>`}
    <div class="week-range"><button data-act="review-prev" ${first<="1900-01-01"?"disabled":""}>上周</button><b>${dateLabel} – ${formatMD(last)}</b>
      <button data-act="review-next" ${current?"disabled":""}>下周</button></div>
    ${current?"":'<button class="week-now" data-act="review-now">回到本周</button>'}
    <section class="week-browse" aria-labelledby="daily-review-title"><h2 id="daily-review-title">点日期看记录</h2>
      <div class="review-days" role="group" aria-labelledby="daily-review-title">${days}</div>
      <div class="week-details" id="review-day-details" aria-live="polite">${selected?reviewDayDetails(selected):""}</div>
    </section></main>`;
}
function handleReview(el) {
  const action=el.dataset.act;
  if(action==="review-weight" || action==="review-trends") {
    closePlanEditor();
    bookNotice="";
    if(action==="review-weight") { bookTab="weight"; weightRange=30; }
    else { bookTab="trends"; reviewDay=""; reviewDayOpen=false; }
    renderBook(false); return;
  }
  if(action==="review-measure" || action==="review-goal") {
    if(bookTab!=="weight") return;
    const day=el.dataset.day || (el.hasAttribute("data-past")?addDays(todayKey(),-1):todayKey());
    if(backupDay(day) && !isFuture(day)) editWeight(day,action==="review-goal");
    return;
  }
  if(action==="review-range") {
    const range=Number(el.dataset.range);
    if([7,30,90].includes(range)) weightRange=range;
  } else if(action==="review-day") {
    const day=el.dataset.day;
    if(!backupDay(day) || isFuture(day)) return;
    reviewDayOpen=reviewDay!==day || !reviewDayOpen;
    reviewDay=day;
    const details=app.querySelector("#review-day-details");
    for(const button of app.querySelectorAll(".review-days button")) {
      button.setAttribute("aria-pressed",String(reviewDayOpen && button.dataset.day===day));
    }
    const entry=weekSnapshot(day,todayKey()).days.find(d=>d.key===day);
    details.innerHTML=reviewDayOpen?reviewDayDetails(entry):"";
    return;
  } else if(action==="review-now") { reviewDay=""; reviewDayOpen=false; }
  else if(action==="review-prev" || action==="review-next") {
    const target=addDays(reviewDay||todayKey(),action==="review-next"?7:-7);
    if(target<"1900-01-01") return;
    reviewDay=target>todayKey()?todayKey():target;
    reviewDayOpen=false;
  }
  renderBook(true);
  const control=action==="review-range" ? '.range-tabs [aria-pressed="true"]' : '[data-act="'+action+'"]:not(:disabled)';
  (app.querySelector(control) || app.querySelector('.review-days [aria-current="date"]'))?.focus({preventScroll:true});
}
