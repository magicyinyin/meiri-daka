// All times refer to the same Shanghai calendar as the existing checklist.
const mealNames = {breakfastDone:"早餐",lunchDone:"午餐",dinnerDone:"晚餐",meal1Done:"第一餐",meal2Done:"第二餐"};
const intakePattern = /^eat_[A-Za-z0-9_-]{8,64}$/;
const homePattern = /^home_[A-Za-z0-9_-]{8,64}$/;
function minuteNow() {
  const now = new Date();
  return ((now.getUTCHours() + 8) % 24) * 60 + now.getUTCMinutes();
}
function mealAt(minutes) {
  if (minutes < 11 * 60) return "breakfastDone";
  if (minutes < 17 * 60) return "lunchDone";
  return "dinnerDone";
}
function clockText(minutes) {
  const local = (minutes % 1440 + 1440) % 1440;
  return [Math.floor(local / 60), local % 60].map(n => String(n).padStart(2,"0")).join(":");
}
function dayTime(minutes) {
  return (minutes >= 1440 ? "次日 " : minutes < 0 ? "昨日 " : "") + clockText(minutes);
}
function intakeRows(data) {
  return Object.entries(data).filter(([field, value]) => intakePattern.test(field) && value)
    .map(([field, value]) => ({...value,field})).sort((a,b) => a.time - b.time);
}
function intakes(day) { return intakeRows(db.days[day] || {}); }
function mealByKind(kind) { return Object.keys(mealNames).find(id=>mealNames[id]===kind); }
function mealRows(data,meal) {
  return intakeRows(data).filter(row=>row.kind===mealNames[meal]);
}
// The original meal slot remains readable. Subsequent entries own their
// food, water and photo slots. Only a row opened for editing can reuse its ID.
function intakeSlot(data,meal,newId,editId) {
  if(editId) return editId;
  if(!meal || data["eat_"+meal] || mealRows(data,meal).length) return newId;
  return "eat_"+meal;
}
function intakePhotoSlot(field) {
  const suffix=field.slice(4);
  return Object.hasOwn(mealNames,suffix)?suffix:field;
}
function removeIntake(data,field) {
  const meal=mealByKind(data[field]?.kind);
  delete data[field];
  delete data[mealWaterKey(field)];
  if(meal && !mealRows(data,meal).length) data[meal]=false;
}
function energyGoal(day) {
  const start = Object.keys(db.days).filter(key => key <= day && Number.isInteger(db.days[key].energyGoal)).sort().pop();
  return start ? db.days[start].energyGoal : 0;
}
function energyTotal(rows) {
  return rows.reduce((sum,item) => sum + (item.kcal || 0),0);
}
function windowFor(day, now) {
  // A late first bite can leave part of the same eight-hour window after midnight.
  let start = null, last = null, closed = false, previousEnd = null;
  for (let offset = -2; offset <= 0; offset++) {
    const key = addDays(day,offset);
    const data = db.days[key] || {};
    const times = intakes(key).filter(row=>row.kcal!==0).map(item => item.time);
    if (Number.isInteger(data.firstBite)) times.push(data.firstBite);
    times.sort((a,b) => a-b);
    for (const minute of times) {
      const time = offset * 1440 + minute;
      if (start === null || start < offset * 1440 && (closed || time > start + 480)) {
        previousEnd = closed ? last : null;
        start = time;
      }
      last = time;
      closed = false;
    }
    if (Number.isInteger(data.lastBite) && last !== null && offset * 1440 + data.lastBite >= last) {
      closed = true;
      last = offset * 1440 + data.lastBite;
    }
  }
  if (start !== null && start < 0 && last < 0 && (closed || now > start + 480)) {
    previousEnd = closed ? last : null;
    start = last = null;
    closed = false;
  }
  return {start,last,closed,previousEnd};
}
function durationText(n) {
  return (n >= 60 ? Math.floor(n/60) + " 小时 " : "") + (n%60 ? n%60 + " 分" : n ? "" : "0 分");
}
function windowPanel(day) {
  const now = day === todayKey() ? minuteNow() : 1439;
  const {start,last,closed,previousEnd} = windowFor(day,now);
  let title = "等第一口开启";
  let note = "记下第一口食物或含热量饮料，自动计时 8 小时";
  if (start === null && previousEnd !== null) {
    title = "满 16 小时 · " + dayTime(previousEnd + 960);
    note = "上次结束 " + dayTime(previousEnd) + "，按实际进食时间记录";
  } else if (start !== null) {
    title = dayTime(start) + " – " + dayTime(start+480);
    if (closed) note = dayTime(last) + " 吃完 · 满 16 小时在 " + dayTime(last+960);
    else if (now < start+480) note = "窗口还剩 " + durationText(start+480-now);
    else note = "8 小时窗口已结束 · 仍可如实补记";
    if (last > start+480) note += " · 实际跨度 " + durationText(last-start);
    if (previousEnd !== null) note += " · 上次间隔 " + durationText(start-previousEnd);
  }
  const edit=start===null?"记第一口":closed?"修改时间":"记最后一口";
  return '<div class="rhythm-top"><div><span class="rhythm-kicker">16＋8　进食窗口</span><h2>'+title+'</h2></div>'+
    '<button class="clock-edit" data-food="clock">'+edit+' ›</button></div><p>'+note+'</p>';
}
// 2024 Adult Compendium, conditioning exercise (codes next to the values).
// Use tenths of a MET and tenths of a kg, subtracting 1 MET of rest.
const workoutTypes = {
  home:["居家综合",38],        // 02064
  dance:["低冲击有氧舞",48],   // 02005
  video:["中等强度跟练",40],   // 02143
  body:["徒手力量",30],       // 02056
  weights:["器械力量",35],    // 02054
  pilates:["普拉提",28],      // 02105
  yoga:["哈他瑜伽",23],       // 02150
  stretch:["轻柔拉伸",23],    // 02101
  other:["其他运动",null]
};
function validHomeSession(value) {
  const minute=n=>Number.isInteger(n) && n>=0 && n<1440;
  if(minute(value)) return true; // Original time-only check-ins.
  if(!value || typeof value!=="object" || Array.isArray(value) || Object.keys(value).length!==5) return false;
  const {time,kind,minutes,kcal,manual}=value;
  return minute(time) && typeof kind==="string" && Object.hasOwn(workoutTypes,kind) &&
    (minutes===null || Number.isInteger(minutes) && minutes>=1 && minutes<=1440) &&
    (kcal===null || Number.isInteger(kcal) && kcal>=0 && kcal<=20000) &&
    typeof manual==="boolean" && (manual ? kcal!==null : kcal===null || minutes!==null && kind!=="other");
}
function estimateWorkout(kind,minutes,weight10) {
  const met=workoutTypes[kind]?.[1];
  if(!met || !Number.isInteger(minutes) || minutes<1 || minutes>1440 ||
    !Number.isInteger(weight10) || weight10<300 || weight10>3500) return null;
  return Math.round((met-10)*weight10*minutes/6000);
}
function homeSessions(day) {
  const sessions = [], monday=mondayOf(day);
  for(let i=0;i<7;i++) {
    const key=addDays(monday,i);
    for(const [id,value] of Object.entries(db.days[key] || {})) {
      if(!homePattern.test(id) || !validHomeSession(value)) continue;
      const entry=typeof value==="number" ? {time:value,kind:"home",minutes:null,kcal:null,manual:false} : value;
      sessions.push({key,id,...entry});
    }
  }
  return sessions.sort((a,b) => a.key.localeCompare(b.key) || a.time-b.time);
}
function workoutSummary(sessions) {
  const known=sessions.filter(s=>s.kcal!==null);
  return {count:sessions.length,known:known.length,
    minutes:sessions.reduce((n,s)=>n+(s.minutes||0),0),
    kcal:known.length?known.reduce((n,s)=>n+s.kcal,0):null};
}
function burnText(summary) {
  if(!summary.known) return "";
  return (summary.known<summary.count?"已记消耗约 ":"消耗约 ")+summary.kcal+" 千卡";
}
function homePanel(day) {
  const sessions=homeSessions(day),n=sessions.length;
  const daily=workoutSummary(sessions.filter(s=>s.key===day));
  const burn=dietMode(day)==="regular"?"":burnText(daily);
  const message=burn ? (day===todayKey()?"今天":"当天")+burn+(n>=2?" · 已达标":"") :
    ["这周，给自己留两次运动时间","再动一次，就完成本周目标","两次达标啦，第三次随心"][n] || "本周已完成 " + n + " 次，好好恢复";
  return '<button class="home-week" data-food="home" aria-label="记录居家运动，本周已完成 '+n+' 次，'+message+'"><span><b>居家运动 · 本周 '+n+' 次</b><small>'+message+'</small></span>'+
    '<span class="home-marks" aria-hidden="true">'+[0,1,2].map(i=>'<i class="'+(n>i?"filled":"")+'">'+(n>i?"✓":i===2?"+":"")+'</i>').join("")+'</span></button>';
}

// Use the same portion bands on the home screen and in the recipe sheet.
// Check-ins without food details cannot supply a calorie estimate.
function dinnerPlan(day,rows) {
  const data=db.days[day]||{},regular=dietMode(day)==="regular",goal=regular?0:energyGoal(day);
  const incomplete=rows.some(row=>!Number.isFinite(row.kcal)) ||
    Object.keys(mealNames).some(id=>data[id] && !rows.some(row=>row.kind===mealNames[id]));
  const total=energyTotal(rows);
  const left=goal && total>0 && !incomplete ? goal-total : null;
  const size=left===null || left<=0 ? 1 : left<500 ? 0 : left<650 ? 1 : 2;
  const title=left>0 ? ["小餐一顿","均衡一餐","丰盛一餐"][size] : "晚餐灵感";
  return {title,size,left,regular,incomplete};
}
function dinnerIdeas(rows,plan,actions=[]) {
  const has=id=>actions.includes(id);
  const names=rows.map(row=>row.name).join(" ");
  const {size,left}=plan;
  const greens=/蔬菜|沙拉|青菜|西兰花|白菜|菠菜|菜心|番茄/.test(names);
  const veg=has("color") ? ["彩椒",has("leaf")?"菠菜":"西兰花","胡萝卜"] : has("leaf") ? ["菠菜","香菇"] :
    has("greens") || has("pair") ? ["青菜","西兰花"] : greens ? ["青菜","香菇"] : ["西兰花","彩椒"];
  const vegGrams=[200,250,300][size];
  const vegetables=veg.map((name,i)=>[name,i===0?vegGrams-(veg.length-1)*80:80]);
  const options=[
    ["虾仁","清炒虾仁",[100,120,150],/虾|海鲜/],
    ["北豆腐","香煎北豆腐",[120,150,180],/豆腐|豆干/],
    ["鸡腿肉","去皮蒸鸡腿肉",[100,120,150],/鸡|禽/],
    ["瘦牛肉","煎瘦牛肉",[90,110,130],/牛肉|牛排/]
  ];
  if(has("fish")) options.unshift(["鲈鱼","清蒸鲈鱼",[110,130,160],/鱼/]);
  const staple=has("grain") || has("pair") ? "杂粮饭" : "米饭";
  const tip=has("light")?"蒸煮时加两片姜和一点葱花提味":has("sauce")?"把酱汁装在小碟里，吃的时候蘸一点":has("water")?"饮品可以配白水或无糖茶":"";
  return options.map(([protein,main,portions,repeated])=>{
    if(has("steam")) main=main.replace(/^(清炒|香煎|煎)/,"清蒸");
    const preference=(has("beans") && protein==="北豆腐"?200:0)+
      (has("fish") && ["鲈鱼","北豆腐"].includes(protein)?200:0)+
      (has("lean") && ["虾仁","瘦牛肉","鲈鱼"].includes(protein)?120:0);
    const portionsList=[[protein,portions[size]],...vegetables,[staple,[100,140,180][size]],["烹调油",5]];
    const name=portionsList.map(([food,g])=>food+g+"克").join("、");
    const total=foodGuide.sum(portionsList.map(([food,amount])=>({food:foodGuide.foods.get(food),amount}))).kcal;
    const score=(repeated.test(names)?300:0) + Math.abs(total-(left>0?Math.min(650,left):480)) - preference;
    return {main,staple,portionsList,name,tip,total,score};
  }).sort((a,b)=>left>0 && (a.total>left)!==(b.total>left) ? (a.total>left?1:-1) : a.score-b.score);
}
function waterOnlyMeals(data) {
  return Object.keys(mealNames).filter(id=>data["water_"+id] && !data["eat_"+id]);
}
function todayMealCard(day,field,data) {
  const name=mealNames[field], rows=mealRows(data,field);
  const recorded=rows.length>0 || data[field];
  const capture=recorded?"补一份":"拍"+name;
  const slot=' data-photo-day="'+esc(day)+'" data-photo-field="'+esc(field)+'"';
  const file='class="photo-file" type="file" accept="image/*" data-meal-photo'+slot;
  const status=rows.length?"已记 "+rows.length+" 份":recorded?"已打卡":"";
  const entries=rows.map(row=>'<button type="button" class="meal-entry" data-food="edit-entry" data-entry="'+esc(row.field)+
    '" aria-label="'+esc("修改 "+clockText(row.time)+" 的"+row.name)+'"><time>'+clockText(row.time)+'</time><span>'+esc(row.name)+'</span></button>').join("");
  const toggle=data[field]?(rows.length?"仅撤销打卡":"撤销打卡"):"只打卡";
  return '<section class="focus-card meal-focus" data-focus="'+field+'"><div class="focus-body">'+
    '<div class="meal-heading"><h2 class="focus-title" tabindex="-1">'+name+'</h2><span>'+status+'</span></div>'+
    '<div class="meal-photo-tools"'+slot+'><label class="meal-camera"><span class="camera-icon" aria-hidden="true"></span><span data-capture-name>'+capture+'</span>'+
    '<input '+file+' capture="environment" aria-label="'+esc(recorded?"拍照为"+name+"补一份":capture)+'"></label>'+
    '<p class="photo-status" role="status"></p>'+entries+
    '<details class="meal-methods"><summary>其他方式</summary><div class="method-actions"><label>从相册选<input '+file+'></label>'+
    '<button type="button" data-food="meal" data-field="'+field+'">手动记录</button>'+
    '<button type="button" data-act="focus-toggle" data-field="'+field+'">'+toggle+'</button></div>'+mealDrinkLine(field,data)+
    '<button type="button" class="photo-preview" data-act="photo-preview" hidden aria-label="查看原贴纸"><img alt=""></button>'+
    '<button type="button" class="photo-remove" data-act="photo-remove" hidden>移除原贴纸</button></details></div></div></section>';
}
function nutritionPanel(day,promotedDinner=false) {
  if (isFuture(day)) return "";
  const plan=dietFor(day), mode=dietMode(day), regular=mode==="regular";
  const rows=intakes(day), total=energyTotal(rows), goal=regular?0:energyGoal(day);
  const count=["breakfastDone","lunchDone","dinnerDone"].filter(key=>get(day)[key]).length;
  const balance=goal ? (total>goal?"超出 "+(total-goal):"余 "+(goal-total))+" 千卡" : "估算目标";
  const dinner=get(day).dinnerDone || rows.some(r=>r.kcal!==0 && (r.kind==="晚餐" || r.kind==="第二餐"));
  const recommendation=dinnerPlan(day,rows);
  const rhythm=mode==="window" ? '<div data-window>'+windowPanel(day)+'</div>' :
    '<div class="rhythm-top"><div><span class="rhythm-kicker">'+dietModes[mode][0]+'</span><h2>'+
    (regular?'三餐已记 '+count+' / 3':'已记 '+total+' 千卡')+'</h2></div></div>';
  const energy=regular?"":'<div class="energy-line"><button data-food="log">'+
    (mode==="energy" ? (goal?"每日目标 "+goal+" 千卡":"还没设置每日目标") : '<b>'+total+'</b> '+(goal?" / "+goal:"")+' 千卡')+
    (recommendation.incomplete?" · 有热量待补":"")+'</button><button data-food="goal">'+(recommendation.incomplete && goal?"修改目标":balance)+'</button></div>'+
    (goal?'<progress max="'+goal+'" value="'+Math.min(total,goal)+'" aria-label="已记录热量"></progress>':"");
  return '<section class="nutrition"><div class="rhythm-card">'+rhythm+energy+fluidPanel(day)+
    '<div class="energy-links"><button data-food="log">'+(day===todayKey()?"今天":"这天")+'吃了什么</button>'+
    (plan?"":'<button data-food="add">＋ 记饮食</button>')+
    (dinner || promotedDinner?"":'<button data-food="dinner" aria-label="'+recommendation.title+'，查看晚餐推荐">'+recommendation.title+'</button>')+'</div></div>'+
    (plan?"":homePanel(day))+'</section>';
}
// Keep previous dates reachable without printing a meal log on the paper.
function hasJournalActivity(day) {
  const data = db.days[day] || {};
  return Object.keys(data).some(key=>intakePattern.test(key) || waterPattern.test(key) || homePattern.test(key)) ||
    (dietMode(day)==="window" && (Number.isInteger(data.firstBite) || Number.isInteger(data.lastBite)));
}

function nutritionSheet(title,body) {
  const dialog = document.createElement("dialog");
  dialog.className = "food-sheet";
  dialog.setAttribute("aria-label",title);
  dialog.innerHTML = '<form><header><h2>'+esc(title)+'</h2><button type="button" data-close>关闭</button></header>'+
    body+'<p role="status" data-error></p></form>';
  app.append(dialog);
  dialog.querySelector("[data-close]").onclick = () => dialog.close();
  dialog.onclose = () => dialog.remove();
  dialog.showModal();
  return dialog.querySelector("form");
}
function sheetSave(form, day, change) {
  const before = db.days[day];
  if (!form.isConnected || isFuture(day) || cloudMode && cloudState!=="ready") return;
  const copy = {...before};
  change(copy);
  db.days[day] = copy;
  save();
  if (!cloudMode && saveError) {
    if (before) db.days[day]=before;
    else delete db.days[day];
    form.querySelector("[data-error]").textContent="保存失败，请检查设备存储空间。";
    return;
  }
  form.closest("dialog").close();
  renderBook(true);
  return true;
}
function sheetSubmit(label) {
  return '<button class="food-confirm" type="submit">'+label+'</button>';
}
function timeInput(day,minutes) {
  return '<label>北京时间<input required type="time" name="time" max="'+(day===todayKey()?clockText(minuteNow()):"23:59")+
    '" value="'+clockText(minutes)+'"></label>';
}
function timeValue(form) {
  const [h,m] = form.elements.time.value.split(":").map(Number);
  return h*60+m;
}
function editWindow(day) {
  const data = get(day), current = day===todayKey()?minuteNow():1439;
  const state = windowFor(day,current);
  const started = state.start!==null;
  const form = nutritionSheet("记录进食时间",
    '<label>记录哪一次<select name="which"><option value="firstBite">第一口</option><option value="lastBite">最后一口</option></select></label>'+
    timeInput(day,current)+'<p>按实际吃喝时间填写。第一口起算 8 小时，最后一口起算 16 小时。提前吃完也可以结束。</p>'+
    sheetSubmit("确认时间")+'<button type="button" data-clear>撤销这次时间</button>');
  const which = form.elements.which;
  which.value = started?"lastBite":"firstBite";
  which.options[1].disabled = !started;
  function refresh() {
    const recorded = data[which.value];
    form.elements.time.value = clockText(recorded ?? (which.value==="firstBite" && state.start>=0 && started ? state.start : current));
    form.querySelector("[data-clear]").hidden = !Number.isInteger(recorded);
  }
  which.onchange = refresh;
  refresh();
  form.querySelector("[data-clear]").onclick = () => sheetSave(form,day,record=>{
    delete record[which.value];
    if(which.value==="firstBite" && !intakes(day).some(r=>r.kcal!==0)) delete record.lastBite;
  });
  form.onsubmit = e=>{
    e.preventDefault();
    const time = timeValue(form);
    const first = intakes(day).find(r=>r.kcal!==0);
    let error = "";
    if(which.value==="lastBite" && (time < (data.firstBite??0) || intakes(day).some(row=>row.kcal!==0 && row.time>time))) error="结束时间应在已记录的饮食之后。";
    if(which.value==="firstBite" && first && time>first.time) error="已有更早的饮食，请先在饮食记录里改时间。";
    if(which.value==="firstBite" && time>data.lastBite) error="第一口应早于最后一口。";
    if(error) {form.querySelector("[data-error]").textContent=error;return;}
    sheetSave(form,day,record=>{record[which.value]=time;});
  };
}
function editHome(day,editing) {
  if(isFuture(day)) return;
  const sessions=homeSessions(day),regular=dietMode(day)==="regular";
  const latest=regular?null:weightsUntil(day).at(-1)?.value;
  const weight=latest>=300 && latest<=3500 ? latest : null;
  const weekly=workoutSummary(sessions);
  const rows=editing?"":sessions.map((s,i)=>{
    const detail=[s.minutes?s.minutes+" 分钟":"",!regular && s.kcal!==null?(s.manual?"":"约 ")+s.kcal+" 千卡":""].filter(Boolean).join(" · ");
    return '<button type="button" class="food-row" data-session="'+i+'"><span>'+formatMD(s.key)+'　'+clockText(s.time)+' · '+workoutTypes[s.kind][0]+
      (detail?'<small>'+detail+'</small>':"")+'</span><b>修改 ›</b></button>';
  }).join("");
  const options=Object.entries(workoutTypes).map(([id,[name]])=>'<option value="'+id+'">'+name+'</option>').join("");
  const summary=[weekly.count+" 次",weekly.minutes?weekly.minutes+" 分钟":"",
    !regular && weekly.known?burnText(weekly):weekly.count<2?"目标 2 次":"已达标"].filter(Boolean).join(" · ");
  const form=nutritionSheet(editing?"修改运动":"运动打卡",
    '<p class="workout-summary">本周 '+summary+'</p>'+
    '<h3>'+formatMD(day)+(editing?" · 修改这次运动":" · 记一次运动")+'</h3>'+
    '<div class="food-grid"><label>运动类型<select name="sport">'+options+'</select></label>'+
    timeInput(day,editing?.time??(day===todayKey()?minuteNow():1080))+
    '<label>时长（分钟）<input type="number" name="minutes" min="1" max="1440" step="1" inputmode="numeric" placeholder="选填"></label>'+
    (regular?"":'<label>活动消耗（千卡）<input type="number" name="burn" min="0" max="20000" step="1" inputmode="numeric" placeholder="可填手表读数"></label>')+'</div>'+
    (regular?"":'<label data-temp-weight hidden>体重（kg，仅用于本次估算）<input type="number" name="mass" inputmode="decimal" min="30" max="350" step="0.1" placeholder="选填，不存入体重记录"></label>'+
    '<p role="status" data-burn-note></p>')+
    sheetSubmit(editing?"保存修改":"完成一次居家运动")+
    (editing?'<button type="button" data-undo>撤销这次运动</button>':"")+
    (rows?'<section class="workout-log"><h3>本周记录</h3>'+rows+'</section>':"")+
    (regular?"":'<details class="workout-source"><summary>消耗怎么算？</summary><p>用运动当日或此前最近一次称重估算。活动消耗约为（代谢当量 − 1）× 体重（公斤）× 时长（小时），已扣除同一时段的静息消耗。参考值适用于 19–59 岁成人，实际消耗因人和强度而异。</p><p>只合计已记录的消耗，饮食额度不变。手表请填本次运动的活动热量。</p><a href="https://pacompendium.com/conditioning-exercise/" target="_blank" rel="noopener noreferrer">2024 成人身体活动汇编</a></details>'));
  form.classList.add("workout-form");
  const f=form.elements;
  f.sport.value=editing?.kind||"home";
  f.minutes.value=editing?.minutes??"";
  if(!regular && editing?.manual) f.burn.value=editing.kcal;
  // Store the result once. Opening a saved workout or changing only its time
  // must not recalculate it after a weigh-in is corrected.
  function readSession() {
    const time=timeValue(form),kind=f.sport.value,minutes=f.minutes.value?Number(f.minutes.value):null;
    const same=editing && editing.kind===kind && editing.minutes===minutes;
    if(regular) return {time,kind,minutes,kcal:(same || editing?.manual)?editing.kcal:null,manual:!!editing?.manual};
    const manual=f.burn.value!=="";
    const locked=same && !editing.manual && editing.kcal!==null && !f.mass.value;
    const mass=weight || Math.round(Number(f.mass.value)*10);
    const kcal=manual?Number(f.burn.value):locked?editing.kcal:estimateWorkout(kind,minutes,mass);
    return {time,kind,minutes,kcal,manual};
  }
  function refresh() {
    form.querySelector("[data-error]").textContent="";
    if(regular) return;
    const {kind,minutes,kcal,manual}=readSession();
    const askWeight=!weight && !!minutes && kind!=="other" && !manual && (kcal===null || !!f.mass.value);
    f.mass.disabled=!askWeight;
    f.mass.closest("label").hidden=!askWeight;
    f.burn.placeholder=!manual && kcal!==null?"约 "+kcal:"可填手表读数";
    form.querySelector("[data-burn-note]").textContent=manual?"以填写的活动热量为准，清空可恢复估算。":
      kcal!==null?"本次预计消耗 "+kcal+" 千卡，饮食额度不变。":
      kind==="other"?"可以直接填本次运动的活动热量。":
      minutes?"填体重可以估算消耗，也可以只记运动。":"填时长可估算消耗，留空也能打卡。";
  }
  form.oninput=refresh;
  refresh();
  form.querySelectorAll("[data-session]").forEach(button=>button.onclick=()=>{
    const s=sessions[Number(button.dataset.session)];
    form.closest("dialog").close();
    editHome(s.key,s);
  });
  if(editing) form.querySelector("[data-undo]").onclick=()=>sheetSave(form,day,d=>{delete d[editing.id];});
  form.onsubmit=e=>{
    e.preventDefault();
    const entry=readSession();
    const error=form.querySelector("[data-error]");
    if(!validHomeSession(entry)) {error.textContent="请检查运动时间和消耗。";return;}
    if(sessions.some(s=>s.key===day && s.id!==editing?.id && s.time===entry.time)) {
      error.textContent="这个时间已经记过一次了。";
      return;
    }
    const id=editing?.id || "home_"+crypto.randomUUID();
    sheetSave(form,day,d=>{d[id]=entry;});
  };
}
function editGoal(profile) {
  const day = todayKey();
  const form = nutritionSheet("估算每日热量",
    '<p>从今天起生效。只保存你确认的热量目标，计算用的身体资料仅在这次填写时使用。</p>'+
    '<div class="food-grid"><label>公式参数<select name="sex" required><option value="">请选择</option><option value="f">女性</option><option value="m">男性</option></select></label>'+
    '<label>年龄（岁）<input type="number" required min="19" max="78" name="age" inputmode="numeric"></label>'+
    '<label>身高（厘米）<input required type="number" min="100" max="250" step="0.1" inputmode="decimal" name="height"></label>'+
    '<label>体重（公斤）<input required type="number" min="30" max="350" step="0.1" inputmode="decimal" name="weight"></label></div>'+
    '<label>平时活动量<select name="activity" required><option value="">请选择</option><option value="1.4">大多坐着，运动较少</option><option value="1.6">日常走动，每周规律运动</option><option value="1.8">经常运动或体力劳动</option></select></label>'+
    '<label>目标<select name="aim"><option value="maintain">维持体重</option><option value="reduce">温和减重</option></select></label>'+
    '<p>适用于 19–78 岁的非孕哺成年人。孕哺期、有进食障碍史或使用降糖药时，请先咨询专业人员再安排限时进食。</p><p data-result role="status"></p>'+
    '<details><summary>估算依据</summary><p>Mifflin–St Jeor 静息能量 × 活动系数（1.4、1.6、1.8）。温和减重按维持量下调 10%，最多 300 千卡，取整到十位。属于起始估算。</p><a href="https://pubmed.ncbi.nlm.nih.gov/2305711/" target="_blank" rel="noopener noreferrer">静息能量公式</a> · <a href="https://www.niddk.nih.gov/bwp" target="_blank" rel="noopener noreferrer">活动系数参考</a></details>'+
    sheetSubmit("计算参考值")+(energyGoal(day)?'<button type="button" data-off>从今天起只记录摄入</button>':""));
  if(profile && typeof profile==="object") {
    for(const id of ["age","height","weight"]) form.elements[id].value=profile[id];
  }
  let proposed = null;
  const button = form.querySelector("[type=submit]");
  form.oninput = ()=>{proposed=null;button.textContent="计算参考值";form.querySelector("[data-result]").textContent="填写后可查看参考值。";};
  if(form.querySelector("[data-off]")) form.querySelector("[data-off]").onclick=()=>sheetSave(form,day,d=>{d.energyGoal=0;});
  form.onsubmit = e=>{
    e.preventDefault();
    if(proposed!==null) {sheetSave(form,day,d=>{d.energyGoal=proposed;});return;}
    const f = Object.fromEntries(new FormData(form));
    const bmi = f.weight/Math.pow(f.height/100,2);
    const female = f.sex==="f";
    const rest = 10*f.weight+6.25*f.height-5*f.age+(female?-161:5);
    const maintenance = rest*f.activity;
    const reduce = f.aim==="reduce";
    const value = Math.round((maintenance-(reduce?Math.min(300,maintenance*.1):0))/10)*10;
    const result = form.querySelector("[data-result]");
    if(bmi<18.5 || bmi>60 || value<(female?1200:1500) || value>6000 || reduce && bmi<20) {
      result.textContent="这组资料不适合自动给出这个目标。请核对身高体重，或先只记录饮食。";
      return;
    }
    proposed=value;
    result.textContent="估算维持量约 "+Math.round(maintenance/10)*10+" 千卡，所选目标约 "+value+" 千卡 / 天。";
    button.textContent="采用 "+value+" 千卡 / 天";
  };
}

// Resolve specific dishes before their ingredients. Both camera and keyboard
// use the same serving references, and possible alternatives are never added up.
const photoFoods=[
  [/fried rice|pilaf|biryani|paella|risotto|omurice/i,"炒饭"],
  [/chicken rice|bento|bibimbap|rice bowl|donburi|katsudon|gyudon/i,"米饭配菜"],
  [/pasta|spaghetti|lasagna|macaroni|penne/i,"意面"],[/chow mein|fried noodles|dandan|hot dry noodles/i,"炒面"],
  [/noodle|ramen|lamian|udon|pho\b|soba|laksa/i,"汤面"],
  [/congee|porridge/i,"粥"],[/rice pudding|rice cake|sticky rice|rice krispies/i,null],
  [/\brice\b/i,"米饭"],[/wonton/i,"馄饨"],[/dumpling|jiaozi|gyoza|momo\b/i,"饺子"],
  [/baozi|steamed bun/i,"包子"],[/mantou/i,"馒头"],[/burger/i,"汉堡"],[/sandwich/i,"三明治"],
  [/fried chicken|chicken nugget/i,"炸鸡"],[/orange chicken|kung pao/i,"调味鸡肉"],
  [/eggplant/i,"茄子"],[/egg drop soup/i,"蛋花汤"],[/fried egg|omelet/i,"煎蛋"],[/\beggs?\b/i,"鸡蛋"],
  [/shrimp|prawn/i,"虾仁"],[/salmon/i,"三文鱼"],[/tuna/i,"金枪鱼"],[/sushi|maki roll/i,"寿司"],
  [/steak|beef/i,"牛肉"],[/chicken|poultry/i,"鸡肉"],[/pork|ribs|bacon/i,"猪肉"],
  [/fish|seafood/i,"鱼肉"],[/tofu|doufu/i,"豆腐"],[/salad/i,"蔬菜沙拉"],[/sweet potato/i,"红薯"],
  [/french fries|potato wedges/i,"薯条"],[/potato|yam/i,"土豆"],[/\bcorn\b/i,"玉米"],
  [/broccoli/i,"西兰花"],[/soup|broth|dashi/i,"汤"],[/pizza/i,"披萨"],[/cookie|biscuit/i,"饼干"],
  [/cake|pastry|donut|doughnut/i,"蛋糕"],[/croissant/i,"可颂"],[/bagel/i,"贝果"],[/bread|toast/i,"面包"],
  [/milk tea|bubble tea/i,"奶茶"],[/latte|flat white/i,"拿铁"],[/cappuccino/i,"卡布奇诺"],
  [/coffee|americano|espresso/i,"美式"],[/yogurt/i,"酸奶"],[/ice cream/i,"冰淇淋"],
  [/banana/i,"香蕉"],[/\bapple\b/i,"苹果"],[/watermelon/i,"西瓜"],[/fruit|melon/i,"水果"]
];
function portionChoices(predictions) {
  const choices=[];
  for(const p of predictions||[]) {
    const name=photoFoods.find(([pattern])=>pattern.test(p.name))?.[1];
    if(!name || p.score<.045) continue;
    const group=choices.find(x=>x.name===name);
    if(group) group.score+=p.score;
    else choices.push({name,score:p.score});
  }
  choices.sort((a,b)=>b.score-a.score);
  if(choices[0]?.name==="汤" && choices.some(x=>x.name==="汤面")) choices.push(choices.shift());
  if(choices[0]?.name==="美式" && !choices.some(x=>x.name==="拿铁")) choices.splice(1,0,{name:"拿铁",score:0});
  return choices.slice(0,3);
}
function showDinner(day) {
  const rows=intakes(day),plan=dinnerPlan(day,rows);
  const ideas=dinnerIdeas(rows,plan,dietFor(day)?.actions);
  const {left,regular,incomplete,title}=plan;
  let index=0;
  const form=nutritionSheet(title,'<p data-context></p><section class="dinner-note" aria-live="polite"></section>'+
    '<div class="dinner-actions"><button type="button" data-next>换一份</button>'+sheetSubmit("用这份记晚餐")+'</div>');
  const state=dietMode(day)==="window" && windowFor(day,day===todayKey()?minuteNow():1439);
  const timing=!state || state.start===null?"":state.closed?"已记最后一口。":"进食窗口到 "+dayTime(state.start+480)+"。";
  const context=regular?"":left===null?(incomplete?"还有饮食没记全，先看看这份搭配。":"先给你一份参考搭配。"):
    left>0?"按已记饮食，还余 "+left+" 千卡。":"已达到今天的热量目标。";
  form.querySelector("[data-context]").textContent=context+timing;
  function paint() {
    const idea=ideas[index];
    const [main,...sides]=idea.portionsList;
    const over=left!==null && idea.total>left;
    form.querySelector(".dinner-note").innerHTML='<img alt="" src="assets/diary/luobo-prep-v1.webp">'+
      '<h3>'+idea.main+'配'+idea.staple+'</h3>'+
      (regular?"":'<strong>约 '+idea.total+' 千卡</strong>')+
      '<ul>'+[[idea.main,main[1]],...sides].map(([name,g])=>'<li><span>'+name+'</span><span>'+g+' 克</span></li>').join("")+'</ul>'+
      '<p>米饭和肉类按熟重估算。'+(over?"这份高于剩余热量，可以按饥饿感正常吃饭。":"")+'</p>'+
      (idea.tip?'<p>'+idea.tip+'。</p>':"");
  }
  paint();
  form.querySelector("[data-next]").onclick=()=>{index=(index+1)%ideas.length;paint();};
  form.onsubmit=e=>{
    e.preventDefault();
    const idea=ideas[index];
    form.closest("dialog").close();
    editIntake(day,null,{kind:"晚餐",name:idea.name});
  };
}
function intakeLog(day) {
  const regular=dietMode(day)==="regular";
  const rows=intakes(day);
  const data=get(day), cups=waterOnlyMeals(data);
  const list=rows.map((r,i)=>{
    const fluid=mealFluid(data,r.field);
    return '<button class="food-row" type="button" data-row="'+i+'"><span>'+clockText(r.time)+' · '+esc(r.kind)+
      '<small>'+esc(r.name)+'</small>'+(fluid?'<small class="meal-drink-caption">饮用 '+fluid+' mL</small>':"")+
      '</span><b>'+(regular?"修改":r.kcal===null?"补热量":r.kcal+" 千卡")+'</b></button>';
  }).join("")+cups.map(id=>{
    const ml=data["water_"+id], name=mealNames[id];
    return '<button type="button" class="food-row" data-water-meal="'+id+'"><span>'+name+' · 白水 '+ml+' mL</span><b>修改</b></button>';
  }).join("");
  const summary=list?"记了 "+(rows.length+cups.length)+" 条"+(regular?"":"，合计 "+energyTotal(rows)+" 千卡")+"。点开一条就能修改。":"还没记录，先记下吃的第一样吧。";
  const form=nutritionSheet((day===todayKey()?"今天":formatMD(day))+"吃了什么",list+'<p>'+summary+'</p>'+sheetSubmit("＋ 记饮食"));
  form.querySelectorAll("[data-water-meal]").forEach(b=>b.onclick=()=>{
    form.closest("dialog").close();
    editIntake(day,"eat_"+b.dataset.waterMeal,{kind:mealNames[b.dataset.waterMeal],showDrink:true});
  });
  form.querySelectorAll("[data-row]").forEach(b=>b.onclick=()=>{
    form.closest("dialog").close();
    editIntake(day,rows[Number(b.dataset.row)].field);
  });
  form.onsubmit=e=>{e.preventDefault();form.closest("dialog").close();editIntake(day);};
}
function editIntake(day, id, preset={}, source=null) {
  const old=id && get(day)[id];
  const row=old || preset;
  const draft=preset.draft;
  const mode=dietMode(day),regular=mode==="regular";
  const linked=preset.meal || (id && Object.hasOwn(mealNames,id.slice(4)) ? id.slice(4) : mealByKind(old?.kind));
  const freeId="eat_"+(draft?.id || crypto.randomUUID());
  const epoch=photoEpoch;
  const now=day===todayKey()?minuteNow():720;
  const kind=mealNames[linked] || row.kind || mealNames[todayMealAt(day,now)];
  const kinds=["早餐","午餐","晚餐","加餐","饮料"];
  if(!dietFor(day) || !kinds.includes(kind)) kinds.push("第一餐","第二餐");
  const options=kinds.map(k=>'<option'+(kind===k?" selected":"")+'>'+k+'</option>').join("");
  const title=old?"修改这条饮食":draft?"确认餐食":linked?(mealRows(get(day),linked).length?"补充"+kind:kind+"打卡"):"记饮食";
  const timing='<div class="food-grid"><label'+(linked?' hidden':'')+'>餐次<select name="kind">'+options+'</select></label>'+timeInput(day,row.time??now)+'</div>';
  const form=nutritionSheet(title,
    (!source?'<div class="food-actions"><label>'+(old?"重拍这条":"拍照记录")+'<input hidden type="file" accept="image/*" capture="environment"></label><label>从相册选<input hidden type="file" accept="image/*"></label></div>':"")+
    (preset.unsavedPhoto?'<p role="alert">本机空间不足或无法暂存，关闭前请先确认这餐。</p>':"")+
    '<p class="meal-existing" data-existing></p>'+
    '<img class="food-preview" alt="本次餐食" hidden>'+
    (draft?'<details class="draft-time"><summary></summary>'+timing+'</details>':"")+
    '<p role="status" data-estimate></p><div data-choices></div>'+
    (draft?"":timing)+
    '<label class="dish-label">吃了什么<input name="dish" maxlength="100" placeholder="例如，拿铁和两个鸡蛋" value="'+esc(row.name||"")+'"></label>'+
    '<div data-reference hidden></div><div data-portion hidden><label><span data-unit></span><input name="grams" type="number" min="0.1" max="5000" step="0.1" inputmode="decimal"></label>'+
    '<div class="cup-options"><button type="button" data-factor="0.5">半份</button><button type="button" data-factor="1">一份</button><button type="button" data-factor="1.5">一份半</button></div></div>'+
    '<div class="food-grid intake-amounts"><label'+(regular?' hidden':'')+'>整份热量（千卡）<input name="kcal" type="number" min="0" max="20000" step="1" inputmode="numeric" placeholder="可留空或手填" value="'+(row.kcal??"")+'"></label>'+
    '</div>'+(draft?'<details class="draft-drink"><summary>随餐饮品</summary>'+mealDrinkEditor()+'</details>':mealDrinkEditor())+
    (regular?"":'<details class="food-help"><summary>热量参考怎么算？</summary><p>按可食部分和常见份量估算。米饭、肉类按熟重，燕麦片按干重。照片不能测重，油、糖、酱料和品牌会影响结果。饮料按实际喝下的容量计算。可用包装标示的热量覆盖参考值。</p><a href="https://fdc.nal.usda.gov/download-datasets/" target="_blank" rel="noopener noreferrer">基础食材参考 USDA FoodData Central</a><p>复合餐食按示例配方粗估。未识别全时请补全名称或手填总热量。</p></details>')+
    (draft?'<button type="button" data-discard>丢弃这张照片</button>':"")+
    sheetSubmit("确认记录")+(old?'<button type="button" data-remove>删除这条饮食</button>':""));
  const f=form.elements;
  const status=form.querySelector("[data-estimate]");
  const confirmButton=form.querySelector("[type=submit]");
  const preview=form.querySelector(".food-preview");
  const preparation=draft && prepareMealDraft(draft,source);
  if(draft) {
    form.closest("dialog").classList.add("draft-sheet");
    form.querySelector("[data-close]").textContent="稍后确认";
    const timeDetails=form.querySelector(".draft-time");
    function updateTime() {
      const date=day===todayKey()?"":formatMD(day)+" ";
      timeDetails.querySelector("summary").textContent=date+f.kind.value+" · "+(f.time.value || "选择时间");
    }
    updateTime();
    timeDetails.addEventListener("input",updateTime);
    f.time.addEventListener("invalid",()=>{timeDetails.open=true;});
    form.querySelector("[data-discard]").onclick=async()=>{
      if(!confirm("丢弃这张待确认的照片？")) return;
      try {
        await withMealDraft(draft,()=>deleteMealDraft(draft));
        if(epoch!==photoEpoch) return;
        form.closest("dialog").close();
        renderMealDrafts();
      } catch(err) {form.querySelector("[data-error]").textContent=err.message;}
    };
  }
  let picked=source, version=0, changed=false;
  f.kind.disabled=!!linked;
  function targetMeal() {return linked || mealByKind(f.kind.value) || "";}
  function targetField() {
    if(draft) return freeId;
    const meal=targetMeal();
    // Deleted food can leave a keepsake photo in its original meal slot.
    if(!id && meal && photoUrls[day+"/"+meal]) return freeId;
    return intakeSlot(get(day),meal,freeId,id);
  }
  function standaloneWater() {
    return !id && !linked && !picked && !f.dish.value.trim() && !f.kcal.value && !f.ml.value;
  }
  function updateButton() {
    const meal=targetMeal();
    const previous=!old && meal ? mealRows(get(day),meal) : [];
    form.querySelector("[data-existing]").textContent=previous.length?
      mealNames[meal]+"已记了"+previous.slice(0,2).map(r=>r.name).join("、")+(previous.length>2?"等":"")+"，这次会另外加上。":"";
    if(old) {confirmButton.textContent="保存修改";return;}
    if(standaloneWater() && Number(f.sideWater.value)>0) {
      confirmButton.textContent="只记录白水";
      return;
    }
    confirmButton.textContent=previous.length?"添加到"+mealNames[meal]:meal?"确认并打卡"+mealNames[meal]:"确认记录";
  }
  f.kind.onchange=updateButton;
  updateButton();
  // With no food or preset meal, a glass of water is a new, standalone cup.
  const fluidField=()=>standaloneWater()?freeId:targetField();
  const guide=attachFoodGuide(form,day,row,regular,!!old || preset.kcal!=null,linked || id || preset.kind,fluidField,updateButton);
  if(preset.showDrink) requestAnimationFrame(()=>form.querySelector(".drink-reminder")?.scrollIntoView({block:"center"}));
  const choices=form.querySelector("[data-choices]");
  function touched() {
    changed=true;delete f.dish.dataset.auto;status.textContent="";choices.replaceChildren();
  }
  f.dish.oninput=e=>{touched();if(!e.isComposing) guide.read();};
  f.dish.addEventListener("compositionend",()=>guide.read());
  for(const input of [f.kcal,f.ml,f.grams]) input.addEventListener("input",touched);
  async function estimate(canvas,stamp) {
    preview.src=canvas.toDataURL("image/jpeg",.75);
    preview.hidden=false;
    status.textContent="正在本机识别食物…";
    const predictions=await (preparation?preparation.predictions:recognizeFood(canvas).catch(()=>null));
    if(!form.isConnected || stamp!==version || changed || confirmButton.disabled) return;
    const guesses=portionChoices(predictions);
    if(!guesses.length) {
      status.textContent="没认准。可以写下食物，或点选常用项。";
      for(const name of [...new Set([...guide.favorites(),"美式","拿铁","鸡蛋","米饭配菜"])].slice(0,4)) {
        const b=document.createElement("button");b.type="button";b.textContent=name;
        b.onclick=()=>choose(name);choices.append(b);
      }
      return;
    }
    function choose(name) {
      f.dish.dataset.auto="yes";
      guide.select(name);
      status.textContent=regular?"核对一下餐食名称。":"按常见份量估算，点食物可改量。";
      for(const b of choices.children) b.setAttribute("aria-pressed",b.textContent===name);
    }
    const uncertain=guesses[0].score<.15 || guesses[0].score<(predictions[0].score*.45);
    const keep=!!f.dish.value || f.kcal.value!=="" || f.ml.value!=="";
    if(guesses.length>1 || uncertain || keep) for(const guess of guesses) {
      const b=document.createElement("button");
      b.type="button"; b.textContent=guess.name; b.onclick=()=>choose(guess.name); choices.append(b);
    }
    if(keep) status.textContent="已保留原记录，点下面的食物才会替换。";
    else if(uncertain) status.textContent="不太确定，点选食物或直接写名称。";
    else choose(guesses[0].name);
  }
  if(source) estimate(source,version);
  form.querySelectorAll("[type=file]").forEach(input=>input.onchange=async()=>{
    if(!input.files.length) return;
    const stamp=++version, file=input.files[0];
    input.value="";
    confirmButton.disabled=true; changed=false;
    choices.replaceChildren();
    try {
      const canvas=await decodeMealPhoto(file);
      if(stamp!==version || !form.isConnected) return;
      if(picked && !changed && f.dish.dataset.auto==="yes") {f.dish.value=""; guide.clear();}
      picked=canvas;
      estimate(canvas,stamp);
    } catch(err) {status.textContent=err.message;}
    finally {if(stamp===version) confirmButton.disabled=false;}
  });
  if(old) form.querySelector("[data-remove]").onclick=()=>{
    const last=linked && mealRows(get(day),linked).length===1;
    if(confirm("删除「"+old.name+"」和这条的饮用量"+(last?"，并撤销"+kind+"打卡":"")+"？已保存的手账照片会保留。")) {
      sheetSave(form,day,d=>removeIntake(d,id));
    }
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    if(confirmButton.disabled || photoEpoch!==epoch || !form.isConnected) return;
    const water=Number(f.sideWater.value);
    if(water && standaloneWater()) {
      sheetSave(form,day,d=>{d["water_"+crypto.randomUUID()]=water;});
      return;
    }
    const meal=targetMeal();
    let field=targetField();
    const existing=get(day)[field];
    const item={time:timeValue(form),kind:f.kind.value,name:f.dish.value.trim()||f.kind.value,
      kcal:regular?(existing?.kcal??null):f.kcal.value===""?null:Number(f.kcal.value)};
    if(Number(f.ml.value)>0) item.ml=Number(f.ml.value);
    let waterKey=mealWaterKey(field);
    // Recording only plain water must not create a meal time or an energy entry.
    const waterOnly=linked && !old && !picked && !f.dish.value.trim() && !f.kcal.value && !item.ml && (water || get(day)[waterKey]);
    if(!picked && !f.dish.value.trim() && !f.kcal.value && !item.ml && !waterOnly && !id) {
      form.querySelector("[data-error]").textContent="写下吃了什么，或拍一张照片吧。";return;
    }
    confirmButton.disabled=true;
    form.querySelector("[data-close]").disabled=true;
    form.closest("dialog").oncancel=event=>event.preventDefault();
    for(const el of form.querySelectorAll("input,select,button")) el.disabled=true;
    form.querySelector("[data-error]").textContent=picked?"正在制作贴纸…":"";
    async function commit() {
      if(epoch!==photoEpoch || !form.isConnected) return;
      if(picked) {
        const blob=await preparation?.sticker || await makeMealSticker(picked);
        if(epoch!==photoEpoch || !form.isConnected) return;
        if(!id && meal && field!==freeId && await readMealSticker(day,meal)) {
          field=freeId;
          waterKey=mealWaterKey(field);
        }
        if(epoch!==photoEpoch || !form.isConnected) return;
        await saveMealSticker(day,intakePhotoSlot(field),blob);
      }
      if(epoch!==photoEpoch) return;
      const saved=sheetSave(form,day,d=>{
        if(water) d[waterKey]=water;
        else delete d[waterKey];
        if(!waterOnly) d[field]=item;
        if(meal && !old) {
          d[meal]=true;
          if(selected===day) {
            const keepMeal=dietFor(day) && agendaFields(day).includes(meal);
            pickedField=keepMeal?meal:"";lastMarked=keepMeal?"":meal;
          }
        }
        if(!waterOnly && item.kcal!==0 && item.time>d.lastBite) delete d.lastBite;
        if(intakePhotoSlot(field)===field && (picked || d["label_"+field])) d["label_"+field]=item.name;
      });
      if(saved && draft && (!cloudMode || !cloudVolatileQueue.size)) {
        await deleteMealDraft(draft).catch(()=>{});
      } else if(!saved && draft && !cloudMode && !get(day)[field]) {
        // The draft is still safe. Roll back its new sticker if the guest
        // record could not be written to localStorage.
        await deleteMealSticker(day,intakePhotoSlot(field)).catch(()=>{});
      }
    }
    try {
      if(draft) await withMealDraft(draft,commit);
      else await commit();
    } catch(err) {form.querySelector("[data-error]").textContent=err.message || "暂时未能保存，请重试。";}
    finally {
      if(form.isConnected) {
        for(const el of form.querySelectorAll("input,select,button")) el.disabled=false;
        f.kind.disabled=!!linked;
        form.closest("dialog").oncancel=null;
      }
    }
  };
}
function startNutrition() {
  const actions={cup:quickWater,water:editWater,add:editIntake,log:intakeLog,clock:editWindow,home:editHome,dinner:showDinner,goal:editGoal};
  app.addEventListener("click",event=>{
    const toggle=event.target.closest("[data-with-water]");
    if(toggle && !isFuture(selected) && (!cloudMode || cloudState==="ready")) {
      const active=toggle.getAttribute("aria-pressed")!=="true";
      toggle.setAttribute("aria-pressed",active);
      toggle.textContent=(active?"✓":"＋")+"白水 250 mL";
      toggle.closest(".focus-card").querySelector("[data-act=focus-toggle]").textContent=active?"一起打卡":"只打卡";
      return;
    }
    const b=event.target.closest("[data-food]");
    if(!b || (b.dataset.food!=="goal" && isFuture(selected)) || cloudMode && cloudState!=="ready") return;
    if(b.dataset.food==="edit-entry") {
      const id=b.dataset.entry;
      if(intakePattern.test(id) && get(selected)[id]) editIntake(selected,id);
      return;
    }
    if(b.dataset.food==="meal" || b.dataset.food==="meal-drink") {
      const meal=b.dataset.field;
      if(b.dataset.food==="meal-drink" && mealDrinkTotal(get(selected),meal)) {
        intakeLog(selected);return;
      }
      editIntake(selected,null,{meal,showDrink:b.dataset.food==="meal-drink"});
      return;
    }
    actions[b.dataset.food](selected);
  });
  setInterval(()=>{
    const zone=app.querySelector("[data-window]");
    if(zone && selected===todayKey() && !zone.contains(document.activeElement)) zone.innerHTML=windowPanel(selected);
  },30000);
}
