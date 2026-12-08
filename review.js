// Weights stay on the profile subpage. They never populate setup or diary text.
let weightRange=30, reviewDay="";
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
function meanWeight(rows,from,to) {
  const active=rows.filter(r=>r.day>=from && r.day<=to);
  if(!active.length) return null;
  return active.reduce((sum,r)=>sum+r.value,0)/active.length;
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
  const avg=meanWeight(rows,monday,today);
  const last=meanWeight(rows,addDays(monday,-7),addDays(monday,-1));
  const stat=v=>v===null?"暂无":kg(v)+" kg";
  const history=rows.slice().reverse().map(r=>`<button data-act="review-measure" data-day="${r.day}"><span>${r.day===today?"今天":r.day.replaceAll("-",".")}</span><b>${kg(r.value)} kg</b><span>修改</span></button>`);
  return `<main class="book-main review-main">
    <header class="review-head"><h1 class="book-heading">体重记录</h1><button data-act="tab" data-tab="profile">返回我的</button></header>
    <section class="scale-paper">
      <div class="scale-read"><div><small>${latest?"最近一次 · "+(latest.day===today?"今天":latest.day):"今天"}</small>
        <strong>${latest?kg(latest.value)+' <em>kg</em>':"还没称重"}</strong></div>
        <button class="scale-record" data-act="review-measure">${latest?.day===today?"修改今天":"记体重"}</button></div>
      <div class="range-tabs" role="group" aria-label="体重趋势范围">${[7,30,90].map(n=>`<button data-act="review-range" data-range="${n}" aria-pressed="${weightRange===n}">近 ${n} 天</button>`).join("")}</div>
      ${weightChart(rows,today,weightRange)}
      <div class="scale-stats"><div><small>本周平均</small>${stat(avg)}</div><div><small>上周平均</small>${stat(last)}</div>
        <button data-act="review-goal"><small>目标体重</small>${goal?kg(goal)+" kg":"选填"}</button></div>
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
    const meals=Object.keys(mealNames).filter(id=>record[id] || mealRows(record,id).length);
    const other=!future && intakes(key).some(row=>row.kind!=="饮料" && row.kcal!==0);
    const fluid=future?{total:0,goal:0}:fluidState(key);
    const workout=workoutSummary(sessions.filter(s=>s.key===key));
    return {key,future,meals,food:!!(meals.length||other),water:fluid.total,goal:fluid.goal,
      activity:Number(!!record.lunchWalk)+Number(!!record.dinnerWalk),
      workout,sessions:workout.count};
  });
  const count=fn=>days.filter(fn).length;
  const sum=field=>days.reduce((n,d)=>n+d[field],0);
  return {days,workout:workoutSummary(sessions),foodDays:count(d=>d.food),exercise:sum("sessions"),walks:sum("activity"),
    waterDays:count(d=>d.water>0),goalDays:count(d=>d.goal>0),
    reached:count(d=>d.goal>0 && d.water>=d.goal),water:sum("water")};
}
function weekPage() {
  const today=todayKey();
  const day=reviewDay && reviewDay<=today ? reviewDay : today;
  const s=weekSnapshot(day,today),first=s.days[0].key,last=s.days[6].key;
  const current=last>=today,active=s.days.find(d=>d.key===day);
  const dateLabel=first.slice(0,4)===today.slice(0,4)?formatMD(first):first.slice(0,4)+"年"+formatMD(first);
  const max=Math.max(1,...s.days.map(d=>d.water));
  const weekdays="一二三四五六日";
  const highlight=!s.foodDays && !s.waterDays && !s.exercise && !s.walks ?
    (current?"记下第一餐，这里就有了故事。":"这周还没有记录。"):
    s.exercise>=2?"这周的居家运动目标完成啦！":
    s.walks?"饭后起身活动了 "+s.walks+" 次。":
    s.foodDays?"有 "+s.foodDays+" 天留下了饮食记录。":"有 "+s.waterDays+" 天记下了喝过的饮品。";
  const days=s.days.map((d,i)=>{
    const dots=["breakfastDone","lunchDone","dinnerDone"].map(id=>`<i class="${d.meals.includes(id)?"marked":""}"></i>`).join("");
    const label=formatMD(d.key)+(d.future?"，尚未到来":"，"+d.meals.length+" 餐，饮用 "+d.water+" 毫升，饭后活动 "+d.activity+" 次，居家运动 "+d.sessions+" 次");
    return `<button data-act="review-day" data-day="${d.key}" aria-pressed="${d.key===day}" aria-label="${label}" ${d.future?"disabled":""}>
      <span>${weekdays[i]}</span><b>${Number(d.key.slice(-2))}</b><span class="meal-marks">${dots}</span>
      <span class="water-bar"><i style="height:${d.water?Math.max(6,100*d.water/max):0}%"></i></span>
      <span class="activity-mark">${d.activity||"·"}</span><span class="sport-mark">${d.sessions||"·"}</span>
    </button>`;
  }).join("");
  const waterText=s.goalDays?"达到饮用目标 "+s.reached+" 天":"记录饮用量 "+s.waterDays+" 天";
  const details=active.meals.map(id=>mealRows(db.days[day],id).map(row=>row.name).join("、")||mealNames[id]);
  for(const row of intakes(day)) if(!mealByKind(row.kind)) details.push(row.name);
  const showEnergy=dietMode(day)!=="regular";
  const weekBurn=showEnergy?burnText(s.workout):"";
  const lines=[];
  if(details.length) lines.push(esc(details.join("、")));
  if(active.water) lines.push("饮用 "+fluidText(active.water,active.goal));
  if(active.activity) lines.push("饭后活动 "+active.activity+" 次");
  if(active.sessions) {
    lines.push("居家运动 "+active.sessions+" 次");
    if(active.workout.minutes) lines.push(active.workout.minutes+" 分钟");
    if(showEnergy && active.workout.known) lines.push(burnText(active.workout));
  }
  return `<main class="book-main review-main">
    <header class="review-head"><h1 class="book-heading">每周回顾</h1><button data-act="tab" data-tab="profile">返回我的</button></header>
    ${current?"":'<button class="week-now" data-act="review-now">回到本周</button>'}
    <div class="week-range"><button data-act="review-prev">上周</button><b>${dateLabel} – ${formatMD(last)}</b><button data-act="review-next" ${current?"disabled":""}>下周</button></div>
    <section class="week-paper">
      <div class="week-top"><div><h2>${current?"这一周的我":"那一周的我"}</h2><p>${highlight}</p>${weekBurn?"<p>本周"+(s.workout.known===s.workout.count?"运动":"")+weekBurn+"</p>":""}</div><img alt="" src="${s.exercise>=2?STICKERS.yay:STICKERS.move}"></div>
      <div class="week-nums"><div><b>${s.foodDays}<small> 天</small></b>记饮食</div><div><b>${s.waterDays?Math.round(s.water/s.waterDays):"—"}<small> mL</small></b>日均饮用</div><div><b>${s.exercise}<small> 次</small></b>居家运动</div></div>
      <div class="week-grid" role="group" aria-label="按日期查看记录">
        <div class="week-key"><span>星期</span><span>日期</span><span>早中晚</span><span>饮用量</span><span>饭后</span><span>运动</span></div>${days}
      </div>
      <div class="week-details" aria-live="polite"><b>${formatMD(day)} · 星期${weekdays[weekdayIndex(day)]}</b>
        <p>${lines.length?lines.join(" · "):"这天还没留下记录。"}</p></div>
    </section>
    <p class="scale-note">${waterText}。日均只算有饮用记录的日子，点日期看当天明细。</p></main>`;
}
function handleReview(el) {
  const action=el.dataset.act;
  if(action==="review-weight" || action==="review-trends") {
    closePlanEditor();
    bookNotice="";
    if(action==="review-weight") { bookTab="weight"; weightRange=30; }
    else { bookTab="trends"; reviewDay=""; }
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
    if(backupDay(el.dataset.day) && !isFuture(el.dataset.day)) reviewDay=el.dataset.day;
  } else if(action==="review-now") reviewDay="";
  else if(action==="review-prev" || action==="review-next") {
    const target=addDays(reviewDay||todayKey(),action==="review-next"?7:-7);
    if(target<"1900-01-01") return;
    reviewDay=target>todayKey()?todayKey():target;
  }
  renderBook(true);
}
