// All times refer to the same Shanghai calendar as the existing checklist.
const mealNames = {breakfastDone:"早餐",lunchDone:"午餐",dinnerDone:"晚餐",meal1Done:"第一餐",meal2Done:"第二餐"};
const intakePattern = /^eat_[A-Za-z0-9_-]{8,64}$/;
const homePattern = /^home_[A-Za-z0-9_-]{8,64}$/;
function minuteNow() {
  const now = new Date();
  return ((now.getUTCHours() + 8) % 24) * 60 + now.getUTCMinutes();
}
function clockText(minutes) {
  const local = (minutes % 1440 + 1440) % 1440;
  return [Math.floor(local / 60), local % 60].map(n => String(n).padStart(2,"0")).join(":");
}
function dayTime(minutes) {
  return (minutes >= 1440 ? "次日 " : minutes < 0 ? "昨日 " : "") + clockText(minutes);
}
function intakes(day) {
  return Object.entries(db.days[day] || {}).filter(([field, value]) => intakePattern.test(field) && value)
    .map(([field, value]) => ({...value,field})).sort((a,b) => a.time - b.time);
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
function homeSessions(day) {
  const sessions = [];
  for(let i=0;i<7;i++) {
    const key = addDays(mondayOf(day),i);
    for(const [id, time] of Object.entries(db.days[key] || {})) {
      if(homePattern.test(id)) sessions.push({key,id,time});
    }
  }
  return sessions.sort((a,b) => a.key.localeCompare(b.key) || a.time-b.time);
}
function homePanel(day) {
  const n = homeSessions(day).length;
  const message = ["这周，给自己留两次运动时间","再动一次，就完成本周目标","两次达标啦，第三次随心"][n] || "本周已完成 " + n + " 次，好好恢复";
  return '<button class="home-week" data-food="home" aria-label="记录居家运动，本周已完成 '+n+' 次"><span><b>居家运动 · 本周 '+n+' 次</b><small>'+message+'</small></span>'+
    '<span class="home-marks" aria-hidden="true">'+[0,1,2].map(i=>'<i class="'+(n>i?"filled":"")+'">'+(n>i?"✓":i===2?"+":"")+'</i>').join("")+'</span></button>';
}

// Rounded example portions include a small amount of cooking oil.
function dinnerIdeas(rows,goal,actions=[]) {
  const has=id=>actions.includes(id);
  const names = rows.map(row=>row.name).join(" ");
  const remaining = goal - energyTotal(rows);
  const known = !!goal && rows.length && rows.every(row=>row.kcal !== null);
  const rice = known && remaining < 500 ? 100 : known && remaining >= 650 ? 180 : 140;
  const greens = /蔬菜|沙拉|青菜|西兰花|白菜|菠菜|菜心|番茄/.test(names);
  const veg = has("color") ? "彩椒、西兰花和胡萝卜 300 克" : has("leaf") ? "菠菜和香菇 250 克" : has("greens") || has("pair") ? "双拼时蔬 300 克" : greens ? "香菇青菜 250 克" : "西兰花和彩椒 300 克";
  const options = [
    ["虾仁","清炒虾仁 120 克",120,/虾|海鲜/],
    ["豆腐","香煎北豆腐 180 克",170,/豆腐|豆干/],
    ["鸡腿","去皮蒸鸡腿肉 120 克",210,/鸡|禽/],
    ["牛肉","煎瘦牛肉 110 克",220,/牛肉|牛排/]
  ];
  if(has("fish")) options.unshift(["鲈鱼","清蒸鲈鱼 130 克",150,/鱼/]);
  const staple=has("grain") || has("pair") ? "杂粮饭" : "米饭";
  const notes={water:"饮品搭配白水或无糖茶",pair:"主食和蔬菜、蛋白质一起吃",walk:"饭后按自己的节奏走一走",sauce:"酱汁单放",light:"用姜葱提味，少放盐",fruit:"想吃水果时选鲜果",egg:"明早可搭配鸡蛋或奶"};
  const tip=actions.map(id=>notes[id]).filter(Boolean).join("，");
  return options.map(([label,main,kcal,repeated])=>{
    if(has("steam")) main=main.replace(/^(清炒|香煎|煎)/,"清蒸");
    const total = Math.round((kcal + (greens?65:90) + rice*1.3 + 45)/10)*10;
    const preferred = has("beans") && label==="豆腐" || has("fish") && ["鲈鱼","豆腐"].includes(label) ||
      has("lean") && ["虾仁","牛肉","鲈鱼"].includes(label);
    const score = (repeated.test(names)?300:0) + Math.abs(total-(known?Math.min(650,remaining):480)) - (preferred?200:0);
    return {label,main,veg,staple,tip,rice,total,score};
  }).sort((a,b)=>a.score-b.score);
}
function waterOnlyMeals(data) {
  return Object.keys(mealNames).filter(id=>data["water_"+id] && !data["eat_"+id]);
}
function nutritionPanel(day) {
  if (isFuture(day)) return "";
  const plan=dietFor(day), mode=dietMode(day), regular=mode==="regular";
  const rows=intakes(day), total=energyTotal(rows), goal=regular?0:energyGoal(day);
  const logCount=rows.length+waterOnlyMeals(get(day)).length;
  const missing=rows.filter(r=>r.kcal===null).length;
  const count=["breakfastDone","lunchDone","dinnerDone"].filter(key=>get(day)[key]).length;
  const balance=goal ? (total>goal?"超出 "+(total-goal):"余 "+(goal-total))+" 千卡" : "估算目标";
  const dinner=get(day).dinnerDone || rows.some(r=>r.kcal!==0 && (r.kind==="晚餐" || r.kind==="第二餐"));
  const idea=dinnerIdeas(rows,goal,plan?.actions)[0];
  const rhythm=mode==="window" ? '<div data-window>'+windowPanel(day)+'</div>' :
    '<div class="rhythm-top"><div><span class="rhythm-kicker">'+dietModes[mode][0]+'</span><h2>'+
    (regular?'三餐已记 '+count+' / 3':'已记 '+total+' 千卡')+'</h2></div><button class="add-food" data-food="add">＋ 记饮食</button></div>';
  const energy=regular?"":'<div class="energy-line"><button data-food="log">'+
    (mode==="energy" ? (goal?"每日目标 "+goal+" 千卡":"今天已记 "+logCount+" 笔") : '<b>'+total+'</b> '+(goal?" / "+goal:"")+' 千卡')+
    (missing?" · "+missing+" 笔待补":"")+'</button><button data-food="goal">'+(missing && goal?"修改目标":balance)+'</button></div>'+
    (goal?'<progress max="'+goal+'" value="'+Math.min(total,goal)+'" aria-label="已记录热量"></progress>':"");
  return '<section class="nutrition"><div class="rhythm-card">'+rhythm+energy+fluidPanel(day)+
    '<div class="energy-links"><button data-food="log">明细 · '+logCount+' 笔</button>'+
    (mode==="window"?'<button data-food="add">＋ 记饮食</button>':"")+
    (dinner?"":'<button data-food="dinner">晚饭建议 · '+idea.label+'</button>')+'</div></div>'+
    (plan?"":homePanel(day))+'</section>';
}
function nutritionSummary(day) {
  const rows = intakes(day), data = db.days[day] || {};
  const times = rows.filter(r=>r.kcal!==0).map(r=>r.time);
  if (Number.isInteger(data.firstBite)) times.push(data.firstBite);
  const pieces = [], mode=dietMode(day);
  if (mode==="window" && times.length) pieces.push("第一口 "+clockText(Math.min(...times)));
  if (mode==="window" && Number.isInteger(data.lastBite) && data.lastBite >= Math.max(...times)) pieces.push("最后一口 "+clockText(data.lastBite));
  const fluid=fluidState(day);
  if(fluid.total) pieces.push("饮用量 "+fluid.total+" mL");
  const workouts = Object.keys(data).filter(k=>homePattern.test(k)).length;
  if (workouts) pieces.push("居家运动 "+workouts+" 次");
  const details = rows.map(r=>clockText(r.time)+"　"+r.name);
  return [pieces.join(" · "),...details].filter(Boolean).join("\n");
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
    if(which.value==="firstBite" && first && time>first.time) error="已有更早的饮食，请先在饮食明细里改时间。";
    if(which.value==="firstBite" && time>data.lastBite) error="第一口应早于最后一口。";
    if(error) {form.querySelector("[data-error]").textContent=error;return;}
    sheetSave(form,day,record=>{record[which.value]=time;});
  };
}
function editHome(day) {
  const sessions = homeSessions(day);
  const rows = sessions.map((s,i)=>'<div class="food-row"><span>'+formatMD(s.key)+'　'+clockText(s.time)+' · 居家运动</span>'+
    '<button type="button" data-undo="'+i+'">撤销</button></div>').join("");
  const form = nutritionSheet("本周居家运动",'<p>每周 2 次达标，3 次是加分。只记实际完成的居家锻炼。</p>'+
    rows+'<h3>'+formatMD(day)+' · 记一次</h3>'+timeInput(day,day===todayKey()?minuteNow():1080)+sheetSubmit("完成一次居家运动"));
  form.querySelectorAll("[data-undo]").forEach(button=>button.onclick=()=>{
    const session = sessions[Number(button.dataset.undo)];
    sheetSave(form,session.key,record=>{delete record[session.id];});
  });
  form.onsubmit=e=>{
    e.preventDefault();
    const time=timeValue(form);
    if(sessions.some(s=>s.key===day && s.time===time)) {
      form.querySelector("[data-error]").textContent="这个时间已经记过一次了。";
      return;
    }
    sheetSave(form,day,record=>{record["home_"+crypto.randomUUID()]=time;});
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
  const mode=dietMode(day), regular=mode==="regular";
  const rows=intakes(day).filter(row=>row.kcal!==0), goal=regular?0:energyGoal(day), total=energyTotal(rows);
  const ideas=dinnerIdeas(rows,goal,dietFor(day)?.actions);
  let index=0;
  const form=nutritionSheet("晚饭吃什么",'<p data-context></p><div class="dinner-note"></div>'+
    '<button type="button" data-next>换一道</button>'+sheetSubmit("吃了这份，核对记录"));
  const space=goal-total;
  const complete=rows.length && !rows.some(r=>r.kcal===null);
  const context=rows.length?"已记 "+rows.map(r=>r.name).join("、")+"。":"还没记饮食，先给你一份参考搭配。";
  form.querySelector("[data-context]").textContent=context+(regular?"":goal && complete?
    (space>=0?"目标还余 "+space+" 千卡。":"已超出目标 "+(-space)+" 千卡。"):"记全食物和目标后会结合余量调整。");
  function paint() {
    const idea=ideas[index];
    const state=windowFor(day,day===todayKey()?minuteNow():1439);
    const timing=mode!=="window" || state.start===null?"":state.closed?"今天已记最后一口。": "本次进食窗口到 "+dayTime(state.start+480)+"。";
    const extra=goal && complete && idea.total>space ? "这份高于账面余量。按饥饿感正常进餐，无需跳餐。" : "饭肉按熟重，另计约 5 克烹调油。";
    form.querySelector(".dinner-note").innerHTML='<h3>'+idea.main+'</h3><p>'+idea.veg+' · '+idea.staple+' '+idea.rice+' 克</p>'+
      (regular?"":'<strong>约 '+idea.total+' 千卡</strong><p>'+timing+extra+'</p>')+(idea.tip?'<p>'+idea.tip+'。</p>':"");
  }
  paint();
  form.querySelector("[data-next]").onclick=()=>{index=(index+1)%ideas.length;paint();};
  form.onsubmit=e=>{
    e.preventDefault();
    const idea=ideas[index];
    form.closest("dialog").close();
    editIntake(day,null,{kind:"晚餐",name:idea.main+"、"+idea.veg+"、"+idea.staple+" "+idea.rice+" 克",kcal:idea.total});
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
  const form=nutritionSheet(formatMD(day)+" · 饮食明细",list+'<p>已记 '+(regular?(rows.length+cups.length)+' 笔':energyTotal(rows)+' 千卡')+(list?"，点任意一笔可修改。":"")+'</p>'+sheetSubmit("＋ 记一笔"));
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
  const mode=dietMode(day),regular=mode==="regular";
  const linked=id && Object.hasOwn(mealNames,id.slice(4)) ? id.slice(4) : "";
  const mealByKind=value=>Object.keys(mealNames).find(key=>mealNames[key]===value);
  const freeId=id || "eat_"+crypto.randomUUID();
  const epoch=photoEpoch;
  const now=day===todayKey()?minuteNow():720;
  const kind=mealNames[linked] || row.kind || (now<600?"早餐":now<900?"午餐":"晚餐");
  const kinds=["早餐","午餐","晚餐","加餐","饮料"];
  if(!dietFor(day) || !kinds.includes(kind)) kinds.push("第一餐","第二餐");
  const options=kinds.map(k=>'<option'+(kind===k?" selected":"")+'>'+k+'</option>').join("");
  const form=nutritionSheet(linked?mealNames[linked]+"打卡":old?"修改饮食":"记一笔饮食",
    (!source && !old?'<div class="food-actions"><label>拍照记录<input hidden type="file" accept="image/*" capture="environment"></label><label>从相册选<input hidden type="file" accept="image/*"></label></div>':"")+
    '<img class="food-preview" alt="本次餐食" hidden><p role="status" data-estimate></p><div data-choices></div>'+
    '<div class="food-grid"><label'+(linked?' hidden':'')+'>餐次<select name="kind">'+options+'</select></label>'+timeInput(day,row.time??now)+'</div>'+
    '<label>吃了什么<input name="dish" maxlength="100" placeholder="例如，拿铁和两个鸡蛋" value="'+esc(row.name||"")+'"></label>'+
    '<div data-reference hidden></div><div data-portion hidden><label><span data-unit></span><input name="grams" type="number" min="0.1" max="5000" step="0.1" inputmode="decimal"></label>'+
    '<div class="cup-options"><button type="button" data-factor="0.5">半份</button><button type="button" data-factor="1">一份</button><button type="button" data-factor="1.5">一份半</button></div></div>'+
    '<div class="food-grid intake-amounts"><label'+(regular?' hidden':'')+'>整份热量（千卡）<input name="kcal" type="number" min="0" max="20000" step="1" inputmode="numeric" placeholder="可留空或手填" value="'+(row.kcal??"")+'"></label>'+
    '</div>'+mealDrinkEditor()+
    (regular?"":'<details class="food-help"><summary>热量参考怎么算？</summary><p>按可食部分和常见份量估算。米饭、肉类按熟重，燕麦片按干重。照片不能测重，油、糖、酱料和品牌会影响结果。饮料按实际喝下的容量计算。可用包装标示的热量覆盖参考值。</p><a href="https://fdc.nal.usda.gov/download-datasets/" target="_blank" rel="noopener noreferrer">基础食材参考 USDA FoodData Central</a><p>复合餐食按示例配方粗估。未识别全时请补全名称或手填总热量。</p></details>')+
    sheetSubmit("确认记录")+(old?'<button type="button" data-remove>删除这笔饮食</button>':""));
  const f=form.elements;
  const status=form.querySelector("[data-estimate]");
  const confirmButton=form.querySelector("[type=submit]");
  const preview=form.querySelector(".food-preview");
  let picked=source, version=0, changed=false;
  f.kind.disabled=!!linked;
  function targetMeal() {return linked || (!id && mealByKind(f.kind.value)) || "";}
  function standaloneWater() {
    return !id && !picked && !f.dish.value.trim() && !f.kcal.value && !f.ml.value;
  }
  function updateButton() {
    const meal=targetMeal();
    if(standaloneWater() && Number(f.sideWater.value)>0) {
      confirmButton.textContent="只记录白水";
      return;
    }
    confirmButton.textContent=meal ? "确认并打卡"+mealNames[meal] : "确认记录";
  }
  f.kind.onchange=updateButton;
  updateButton();
  const targetField=()=>targetMeal()?"eat_"+targetMeal():freeId;
  // A blank “记一笔” defaults to the current meal, but its water is a new cup.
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
    const predictions=await recognizeFood(canvas).catch(()=>null);
    if(!form.isConnected || stamp!==version || changed || confirmButton.disabled) return;
    const guesses=portionChoices(predictions);
    if(!guesses.length) {
      status.textContent="没认准。可以写下食物，或点选常用项。";
      for(const name of ["美式","拿铁","鸡蛋","米饭配菜"]) {
        const b=document.createElement("button");b.type="button";b.textContent=name;
        b.onclick=()=>choose(name);choices.append(b);
      }
      return;
    }
    function choose(name) {
      guide.select(name);f.dish.dataset.auto="yes";
      status.textContent=regular?"核对一下餐食名称。":"按常见份量估算，可补写配菜，点食物改份量。";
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
    if(confirm((linked?"删除这笔饮食和随餐饮用量，并撤销打卡？":"删除这笔饮食和对应饮用量？")+"已保存的手账照片会保留。")) {
      sheetSave(form,day,d=>{delete d[id];delete d[mealWaterKey(id)];if(linked) d[linked]=false;});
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
    const meal=targetMeal(), field=targetField();
    const existing=get(day)[field];
    if(!id && existing && !confirm(f.kind.value+"已记过「"+existing.name+"」，要用这次内容更新吗？")) return;
    const item={time:timeValue(form),kind:f.kind.value,name:f.dish.value.trim()||f.kind.value,
      kcal:regular?(existing?.kcal??null):f.kcal.value===""?null:Number(f.kcal.value)};
    if(Number(f.ml.value)>0) item.ml=Number(f.ml.value);
    const waterKey=mealWaterKey(field);
    // Recording only plain water must not create a meal time or an energy entry.
    const waterOnly=linked && !old && !picked && !f.dish.value.trim() && !f.kcal.value && !item.ml && (water || get(day)[waterKey]);
    confirmButton.disabled=true;
    form.querySelector("[data-close]").disabled=true;
    form.closest("dialog").oncancel=event=>event.preventDefault();
    for(const el of form.querySelectorAll("input,select,button")) el.disabled=true;
    form.querySelector("[data-error]").textContent=picked?"正在制作贴纸…":"";
    try {
      if(picked) {
        let sticker;
        try {sticker=await cutMealSticker(picked);} catch {sticker=scenePhoto(picked);}
        const blob=await encodeSticker(sticker);
        if(epoch!==photoEpoch || !form.isConnected) return;
        await saveMealSticker(day,meal || field,blob);
      }
      if(epoch!==photoEpoch) return;
      sheetSave(form,day,d=>{
        if(water) d[waterKey]=water;
        else delete d[waterKey];
        if(!waterOnly) d[field]=item;
        if(meal) {
          d[meal]=true;
          if(selected===day) {pickedField="";lastMarked=meal;}
        }
        if(!waterOnly && item.kcal!==0 && item.time>d.lastBite) delete d.lastBite;
        if(!meal && (picked || d["label_"+field])) d["label_"+field]=item.name;
      });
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
    const habit=event.target.closest("[data-habit]");
    if(habit && !isFuture(selected) && (!cloudMode || cloudState==="ready") && dietFor(selected)?.actions.includes(habit.dataset.habit)) {
      const data=ensure(selected), field="habit_"+habit.dataset.habit;
      data[field]=!data[field]; save(); renderBook(true); return;
    }
    const b=event.target.closest("[data-food]");
    if(!b || (b.dataset.food!=="goal" && isFuture(selected)) || cloudMode && cloudState!=="ready") return;
    if(b.dataset.food==="meal" || b.dataset.food==="meal-drink") {
      editIntake(selected,"eat_"+b.dataset.field,{kind:mealNames[b.dataset.field],showDrink:b.dataset.food==="meal-drink"});
      return;
    }
    actions[b.dataset.food](selected);
  });
  setInterval(()=>{
    const zone=app.querySelector("[data-window]");
    if(zone && selected===todayKey() && !zone.contains(document.activeElement)) zone.innerHTML=windowPanel(selected);
  },30000);
}
