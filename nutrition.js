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
  let title = "第一口，几点吃的？";
  let note = "第一口食物或有热量的饮料，开启 8 小时";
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
  return '<div class="rhythm-top"><div><span class="rhythm-kicker">16 + 8　进食窗口</span><h2>'+title+'</h2></div>'+
    '<img alt="" src="assets/diary/berry-cat-v1.webp"></div><p>'+note+'</p>'+
    '<div class="rhythm-actions"><button data-food="clock">'+(start===null?"记第一口":closed?"修改时间":"记最后一口")+'</button>'+
    '<button data-food="add">＋ 记饮食</button></div>';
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
function dinnerIdeas(rows,goal) {
  const names = rows.map(row=>row.name).join(" ");
  const remaining = goal - energyTotal(rows);
  const known = !!goal && rows.length && rows.every(row=>row.kcal !== null);
  const rice = known && remaining < 500 ? 100 : known && remaining >= 650 ? 180 : 140;
  const greens = /蔬菜|沙拉|青菜|西兰花|白菜|菠菜|菜心|番茄/.test(names);
  const veg = greens ? "香菇青菜 250 克" : "西兰花和彩椒 300 克";
  const options = [
    ["虾仁","清炒虾仁 120 克",120,/虾|海鲜/],
    ["豆腐","香煎北豆腐 180 克",170,/豆腐|豆干/],
    ["鸡腿","去皮蒸鸡腿肉 120 克",210,/鸡|禽/],
    ["牛肉","煎瘦牛肉 110 克",220,/牛肉|牛排/]
  ];
  return options.map(([label,main,kcal,repeated])=>{
    const total = Math.round((kcal + (greens?65:90) + rice*1.3 + 45)/10)*10;
    const score = (repeated.test(names)?300:0) + Math.abs(total-(known?Math.min(650,remaining):480));
    return {label,main,veg,rice,total,score};
  }).sort((a,b)=>a.score-b.score);
}
function nutritionPanel(day) {
  if (isFuture(day)) return "";
  const rows = intakes(day), total = energyTotal(rows), goal = energyGoal(day);
  const missing = rows.filter(r=>r.kcal===null).length;
  const balance = goal ? (total > goal ? "已超出 " + (total-goal) : "余 " + (goal-total)) + " 千卡" : "估算目标";
  const dinner = rows.some(r=>r.kcal!==0 && (r.kind==="晚餐" || r.kind==="第二餐"));
  const idea = dinnerIdeas(rows,goal)[0];
  return '<section class="nutrition"><div class="rhythm-card"><div data-window>'+windowPanel(day)+'</div>'+
    '<div class="energy-line"><button data-food="log"><b>'+total+'</b> '+(goal?" / "+goal:"")+' 千卡'+(missing?" · "+missing+" 笔待补":"")+'</button>'+
    '<button data-food="goal">'+(missing && goal?"目标 "+goal:balance)+'</button></div>'+
    (goal?'<progress max="'+goal+'" value="'+Math.min(total,goal)+'" aria-label="已记录热量"></progress>':"")+
    '<div class="energy-links"><button data-food="log">饮食明细 · '+rows.length+' 笔</button>'+
    (dinner?"":'<button data-food="dinner">晚饭建议 · '+idea.label+'</button>')+'</div></div>'+homePanel(day)+'</section>';
}
function nutritionSummary(day) {
  const rows = intakes(day), data = db.days[day] || {};
  const times = rows.filter(r=>r.kcal!==0).map(r=>r.time);
  if (Number.isInteger(data.firstBite)) times.push(data.firstBite);
  const pieces = [];
  if (times.length) pieces.push("第一口 "+clockText(Math.min(...times)));
  if (Number.isInteger(data.lastBite) && data.lastBite >= Math.max(...times)) pieces.push("最后一口 "+clockText(data.lastBite));
  if (rows.length) pieces.push("已记 "+energyTotal(rows)+" 千卡"+(rows.some(r=>r.kcal===null)?"（待补）":""));
  const workouts = Object.keys(data).filter(k=>homePattern.test(k)).length;
  if (workouts) pieces.push("居家运动 "+workouts+" 次");
  const details = rows.map(r=>clockText(r.time)+"　"+r.name+"　"+(r.kcal===null?"待补":r.kcal+" 千卡"));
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
function editGoal() {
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

// Photo classification identifies a likely dish, not its weight. Each reference
// portion is editable, and no estimate enters the diary without confirmation.
const portionsByDish = [
  [/chicken rice|bento|bibimbap|rice bowl|donburi|katsudon|gyudon/i,"米饭配菜",350,550],
  [/fried rice|pilaf|biryani|paella|risotto|omurice/i,"炒饭或拌饭",300,540],
  [/noodle|ramen|lamian|udon|pho\b|soba|laksa|chow mein/i,"汤面",450,450],
  [/pasta|spaghetti|lasagna|macaroni|penne/i,"意面",300,480],
  [/congee|porridge/i,"粥",250,120],
  [/rice|onigiri/i,"米饭",150,195],
  [/dumpling|jiaozi|gyoza|wonton/i,"饺子或馄饨",200,400],
  [/baozi|mantou|steamed bun/i,"包子或馒头",100,230],
  [/fried chicken|orange chicken|kung pao|chicken nugget/i,"调味鸡肉",150,330],
  [/chicken|poultry/i,"鸡肉",120,210],
  [/steak|beef/i,"牛肉",120,260],
  [/pork|ribs|bacon/i,"猪肉",100,280],
  [/shrimp|prawn/i,"虾仁",120,120],
  [/salmon|fish|seafood/i,"鱼肉",120,200],
  [/tofu|doufu/i,"豆腐",150,135],
  [/egg|omelet/i,"鸡蛋",55,85],
  [/salad/i,"蔬菜沙拉",200,140],
  [/potato|yam/i,"薯类",150,140],
  [/corn\b/i,"玉米",180,175],
  [/soup|broth|dashi/i,"汤",250,100],
  [/sushi/i,"寿司",200,320],
  [/burger|sandwich/i,"汉堡或三明治",180,420],
  [/bread|toast|bagel/i,"面包",60,160],
  [/pizza/i,"披萨",120,320],
  [/cake|pastry|cookie|donut|doughnut/i,"甜点",80,280],
  [/latte|coffee|cappuccino/i,"牛奶咖啡",300,150],
  [/milk tea|bubble tea/i,"奶茶",400,280],
  [/yogurt/i,"酸奶",150,110],
  [/ice cream/i,"冰淇淋",100,210],
  [/apple|banana|fruit|melon/i,"水果",150,90]
];
function portionChoices(predictions) {
  if (!predictions?.length || predictions[0].score < .16) return [];
  const choices = [];
  for (const p of predictions) {
    if (p.score < .06) continue;
    const match = portionsByDish.find(row=>row[0].test(p.name));
    if (match && !choices.includes(match)) choices.push(match);
  }
  // A bowl of noodles can score higher for its broth than for its main ingredient.
  if (choices[0]?.[1] === "汤" && choices.some(item=>item[1]==="汤面")) choices.push(choices.shift());
  return choices.slice(0,3);
}
function showDinner(day) {
  const rows=intakes(day).filter(row=>row.kcal!==0), goal=energyGoal(day), total=energyTotal(rows);
  const ideas=dinnerIdeas(rows,goal);
  let index=0;
  const form=nutritionSheet("晚饭吃什么",'<p data-context></p><div class="dinner-note"></div>'+
    '<button type="button" data-next>换一道</button>'+sheetSubmit("吃了这份，核对记录"));
  const space=goal-total;
  const complete=rows.length && !rows.some(r=>r.kcal===null);
  const context=rows.length?"已记 "+rows.map(r=>r.name).join("、")+"。":"还没记饮食，先给你一份参考搭配。";
  form.querySelector("[data-context]").textContent=context+(goal && complete?
    (space>=0?"目标还余 "+space+" 千卡。":"已超出目标 "+(-space)+" 千卡。"):"记全食物和目标后会结合余量调整。");
  function paint() {
    const idea=ideas[index];
    const state=windowFor(day,day===todayKey()?minuteNow():1439);
    const timing=state.start===null?"":state.closed?"今天已记最后一口。": "本次进食窗口到 "+dayTime(state.start+480)+"。";
    const extra=goal && complete && idea.total>space ? "这份高于账面余量。按饥饿感正常进餐，无需跳餐。" : "饭肉按熟重，另计约 5 克烹调油。";
    form.querySelector(".dinner-note").innerHTML='<h3>'+idea.main+'</h3><p>'+idea.veg+' · 米饭 '+idea.rice+' 克</p><strong>约 '+idea.total+' 千卡</strong><p>'+timing+extra+'</p>';
  }
  paint();
  form.querySelector("[data-next]").onclick=()=>{index=(index+1)%ideas.length;paint();};
  form.onsubmit=e=>{
    e.preventDefault();
    const idea=ideas[index];
    form.closest("dialog").close();
    editIntake(day,null,{kind:"晚餐",name:idea.main+"、"+idea.veg+"、米饭 "+idea.rice+" 克",kcal:idea.total});
  };
}
function intakeLog(day) {
  const rows=intakes(day);
  const list=rows.map((r,i)=>'<button class="food-row" type="button" data-row="'+i+'"><span>'+clockText(r.time)+' · '+esc(r.kind)+'<small>'+esc(r.name)+'</small></span><b>'+(r.kcal===null?"补热量":r.kcal+" 千卡")+'</b></button>').join("");
  const form=nutritionSheet(formatMD(day)+" · 饮食明细",list+'<p>已记 '+energyTotal(rows)+' 千卡'+(rows.length?"，点任意一笔可修改。":"")+'</p>'+sheetSubmit("＋ 记一笔"));
  form.querySelectorAll("[data-row]").forEach(b=>b.onclick=()=>{
    form.closest("dialog").close();
    editIntake(day,rows[Number(b.dataset.row)].field);
  });
  form.onsubmit=e=>{e.preventDefault();form.closest("dialog").close();editIntake(day);};
}
function editIntake(day, id, preset={}, source=null) {
  const old=id && get(day)[id];
  const row=old || preset;
  const field=id || "eat_"+crypto.randomUUID();
  const epoch=photoEpoch;
  const now=day===todayKey()?minuteNow():720;
  const kind=row.kind || (now<600?"早餐":now<900?"午餐":"晚餐");
  const options=["早餐","午餐","晚餐","加餐","饮料","第一餐","第二餐"].map(k=>'<option'+(kind===k?" selected":"")+'>'+k+'</option>').join("");
  const form=nutritionSheet(old?"修改饮食":"记一笔饮食",
    (!source && !old?'<div class="food-actions"><label>拍照估算<input hidden type="file" accept="image/*" capture="environment"></label><label>从相册选<input hidden type="file" accept="image/*"></label></div>':"")+
    '<img class="food-preview" alt="本次餐食" hidden><p role="status" data-estimate></p><div data-choices></div>'+
    '<div class="food-grid"><label>餐次<select name="kind">'+options+'</select></label>'+timeInput(day,row.time??now)+'</div>'+
    '<label>吃了什么<input name="dish" maxlength="100" placeholder="例如，拿铁和两个鸡蛋" value="'+esc(row.name||"")+'"></label>'+
    '<label>整份热量（千卡）<input name="kcal" type="number" min="0" max="20000" step="1" inputmode="numeric" placeholder="不确定可以先留空" value="'+(row.kcal??"")+'"></label>'+
    '<div data-portion hidden><label>参考份量（克）<input name="grams" type="number" min="1" max="5000" step="1" inputmode="numeric"></label></div>'+
    '<p>按实际进食时间确认。含热量的饮料也计入，0 千卡饮品不启动窗口。</p>'+
    sheetSubmit("确认记录")+(old?'<button type="button" data-remove>删除这笔饮食</button>':""));
  const f=form.elements;
  const status=form.querySelector("[data-estimate]");
  const confirmButton=form.querySelector("[type=submit]");
  const preview=form.querySelector(".food-preview");
  let picked=null, version=0, changed=false;
  f.dish.oninput=f.kcal.oninput=()=>{changed=true;status.textContent="按你填写的内容记录。";form.querySelector("[data-portion]").hidden=true;f.grams.value="";};
  async function estimate(canvas,stamp) {
    preview.src=canvas.toDataURL("image/jpeg",.75);
    preview.hidden=false;
    status.textContent="正在本机识别，首次需加载约 5 MB…";
    const predictions=await recognizeFood(canvas).catch(()=>null);
    if(!form.isConnected || stamp!==version || changed) return;
    const guesses=portionChoices(predictions);
    if(!guesses.length) {
      status.textContent=predictions?"没认准这份食物，请核对名称并填写热量。":"识别暂时不可用，可以直接填热量。";
      return;
    }
    function choose(guess) {
      const [,name,grams,kcal] = guess;
      status.textContent = "可能是"+name+"。按参考份量粗估，请核对品种、克数和油酱。";
      f.dish.value = name;
      f.kcal.value = kcal;
      f.grams.value = grams;
      form.querySelector("[data-portion]").hidden = false;
      f.grams.oninput = ()=>{f.kcal.value=f.grams.value?Math.round(kcal*f.grams.value/grams):"";};
    }
    const alternatives = form.querySelector("[data-choices]");
    if (guesses.length>1) guesses.forEach(guess=>{
      const option=document.createElement("button");
      option.type="button";
      option.textContent=guess[1];
      option.onclick=()=>choose(guess);
      alternatives.append(option);
    });
    if (old) {
      status.textContent="已保留上次记录，点候选食物可改用这次估算。";
      if (guesses.length===1) {
        const reuse=document.createElement("button");
        reuse.type="button";
        reuse.textContent=guesses[0][1]+" · 约 "+guesses[0][3]+" 千卡";
        reuse.onclick=()=>choose(guesses[0]);
        alternatives.append(reuse);
      }
    } else choose(guesses[0]);
  }
  if(source) estimate(source,version);
  form.querySelectorAll("[type=file]").forEach(input=>input.onchange=async()=>{
    if(!input.files.length) return;
    const stamp=++version;
    confirmButton.disabled=true;
    changed=false;
    picked=null;
    preview.hidden=true;
    f.dish.value=f.kcal.value=f.grams.value="";
    form.querySelector("[data-choices]").replaceChildren();
    form.querySelector("[data-portion]").hidden=true;
    try {
      const canvas=await decodeMealPhoto(input.files[0]);
      if(stamp!==version) return;
      picked=canvas;
      estimate(canvas,stamp);
    } catch(err) {status.textContent=err.message;}
    finally {if(stamp===version) confirmButton.disabled=false;}
  });
  if(old) form.querySelector("[data-remove]").onclick=()=>{
    if(confirm("删除这笔进食记录？已保存的手账照片会保留。")) sheetSave(form,day,d=>{delete d[field];});
  };
  form.onsubmit=async e=>{
    e.preventDefault();
    if(confirmButton.disabled || photoEpoch!==epoch || !form.isConnected) return;
    const item={time:timeValue(form),kind:f.kind.value,name:f.dish.value.trim()||f.kind.value,kcal:f.kcal.value===""?null:Number(f.kcal.value)};
    confirmButton.disabled=true;
    form.querySelector("[data-close]").disabled=true;
    try {
      if(picked) {
        let sticker;
        try {sticker=await cutMealSticker(picked);} catch {sticker=framedPhoto(picked);}
        const blob=await encodeSticker(sticker);
        if(epoch!==photoEpoch || !form.isConnected) return;
        await saveMealSticker(day,field,blob);
      }
      if(epoch!==photoEpoch) return;
      sheetSave(form,day,d=>{
        d[field]=item;
        if(item.kcal!==0 && item.time>d.lastBite) delete d.lastBite;
        if(picked || d["label_"+field]) d["label_"+field]=item.name;
      });
    } catch(err) {form.querySelector("[data-error]").textContent=err.message || "暂时未能保存，请重试。";}
    finally {confirmButton.disabled=false;form.querySelector("[data-close]").disabled=false;}
  };
}
function startNutrition() {
  const actions={add:editIntake,log:intakeLog,clock:editWindow,home:editHome,dinner:showDinner,goal:editGoal};
  app.addEventListener("click",event=>{
    const b=event.target.closest("[data-food]");
    if(!b || (b.dataset.food!=="goal" && isFuture(selected)) || cloudMode && cloudState!=="ready") return;
    actions[b.dataset.food](selected);
  });
  setInterval(()=>{
    const zone=app.querySelector("[data-window]");
    if(zone && selected===todayKey() && !zone.contains(document.activeElement)) zone.innerHTML=windowPanel(selected);
  },30000);
}
