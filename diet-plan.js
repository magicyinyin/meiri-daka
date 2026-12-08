// Plans take effect on the selected Shanghai date. Only the choices are saved.
const dailyCore = ["breakfastDone","lunchDone","lunchWalk","dinnerDone","dinnerWalk","strength"];
const dietModes = {
  window:["16＋8 控时控卡","从第一口计时，跟踪 8 小时窗口和热量"],
  energy:["热量管理","看摄入和目标，三餐时间自己定"],
  regular:["规律三餐","拍照记三餐，不显示热量和倒计时"]
};
const dietGroups = [
  ["控糖饮食", {water:"饮料选无糖",pair:"主食搭配蔬菜和蛋白质",walk:"餐后走一走"}],
  ["抗炎饮食", {color:"搭配多色蔬菜",fish:"选鱼类或豆制品",grain:"主食加入全谷物"}],
  ["蛋白质搭配", {egg:"早餐加蛋或奶",beans:"搭配豆制品",lean:"选鱼虾或瘦肉"}],
  ["少油少盐", {steam:"多蒸煮，少油炸",sauce:"酱汁分开放",light:"少加盐，用香料调味"}],
  ["多吃蔬果", {greens:"午晚餐都有蔬菜",fruit:"用鲜果替代果汁",leaf:"吃一份深色叶菜"}]
];
const dietActions = Object.assign({}, ...dietGroups.map(group=>group[1]));
function validDietPlan(plan) {
  return plan && typeof plan==="object" && Object.keys(plan).length===2 &&
    typeof plan.mode==="string" && Object.hasOwn(dietModes,plan.mode) && Array.isArray(plan.actions) &&
    new Set(plan.actions).size===plan.actions.length && plan.actions.every(id=>typeof id==="string" && Object.hasOwn(dietActions,id));
}
// Rebuild on a cloud snapshot or a local plan change. A journal can span years.
let dietIndex = null;
function dietFor(day) {
  if(dietIndex?.days !== db.days) {
    const dates=Object.keys(db.days).filter(key=>validDietPlan(db.days[key]?.dietPlan)).sort().reverse();
    dietIndex={days:db.days,dates};
  }
  const start=dietIndex.dates.find(key=>key<=day);
  return start ? db.days[start].dietPlan : null;
}
function dietMode(day) { return dietFor(day)?.mode || "window"; }
function dailyPreferences(day,plan) {
  if(!plan?.actions.length) return "";
  const data=get(day);
  const done=id=>id==="walk" ? !!(data.lunchWalk && data.dinnerWalk) : !!data["habit_"+id];
  return '<details class="food-habits"><summary>饮食小目标　'+plan.actions.filter(done).length+' / '+plan.actions.length+'</summary>'+
    plan.actions.map(id=>id==="walk" ? '<p>餐后走一走 · 已完成 '+(+!!data.lunchWalk + +!!data.dinnerWalk)+' / 2，随饭后活动记录</p>' :
      '<button type="button" data-habit="'+id+'" aria-pressed="'+done(id)+'">'+esc(dietActions[id])+'</button>').join("")+'</details>';
}
function renderDietSetup() {
  const current=dietFor(todayKey());
  const chosen=new Set(current?.actions || []);
  const titles=["从认识自己开始","想改善哪些习惯？","选一种记录方式"];
  const notes=["身高和体重用来计算 BMI，帮你挑选记录方式。","可以多选。展开后，挑几件想坚持的小事。","三种方式都能拍照打卡，也能在「我的」里更换。"];
  const modes=Object.entries(dietModes).map(([id,[title,note]])=>
    '<button type="button" class="diet-mode" data-mode="'+id+'"><b>'+title+(current?.mode===id?" · 当前":"")+'</b><small>'+note+'</small></button>').join("");
  const groups=dietGroups.map(([title,choices])=>'<details><summary>'+title+'<span></span></summary><div>'+
    Object.entries(choices).map(([key,label])=>'<button type="button" data-choice="'+key+'" aria-pressed="'+chosen.has(key)+'">'+label+'</button>').join("")+'</div></details>').join("");
  app.innerHTML='<main class="diet-setup" data-diet-setup><form autocomplete="off">'+
    '<div class="diet-nav"><b class="review-brand"><img src="assets/diary/luobo-180-v1.png" alt="" width="32" height="32">一口一页</b><button type="button" data-back>上一步</button><span></span></div>'+
    '<header><div><h1 tabindex="-1"></h1><p></p></div><img alt="" src="assets/diary/luobo-tilt-v1.webp"></header>'+
    '<div class="diet-page"><div class="diet-paper"><h2>我的身体资料</h2>'+
    [["height","身高","厘米",100,250],["weight","体重","公斤",30,350],["age","年龄","岁",1,120]].map(([key,label,unit,min,max])=>
      '<label>'+label+'<input required type="number" name="'+key+'" inputmode="'+(key==="age"?"numeric":"decimal")+'" step="'+(key==="age"?1:0.1)+'" min="'+min+'" max="'+max+'" placeholder="填写'+label+'"><span>'+unit+'</span></label>').join("")+
    '<p>资料只用于本次计算，不会自动写入体重记录。</p></div>'+
    '<button class="diet-continue">下一步，选饮食目标</button><button type="button" data-skip>跳过资料，使用规律三餐</button>'+
    (!cloudMode?'<a href="'+BOOK_ACCOUNT_URL+'/">已有账号？登录同步手账</a>':'')+'</div>'+
    '<div class="diet-page" hidden><div class="diet-choices">'+groups+'</div><p>用于记录饮食习惯，不能代替个体化医疗建议。</p>'+
    '<button class="diet-continue" type="button" data-next>下一步，选记录方式</button></div>'+
    '<div class="diet-page" hidden><p class="diet-fit"></p><button type="button" data-fill>填写身体资料，查看其他方式 ›</button>'+modes+
    '<p data-caution>孕哺期、有进食障碍史或使用降糖药时，请先咨询专业人员再考虑限时进食。</p></div>'+
    '<p role="status" data-error></p></form></main>';
  const form=app.querySelector("[data-diet-setup] form");
  const back=form.querySelector("[data-back]");
  const pages=form.querySelectorAll(".diet-page");
  let profile=null, stage=0, skip=false;
  function show(index) {
    stage=index;
    pages.forEach((p,i)=>p.hidden=i!==stage);
    form.querySelector("h1").textContent=titles[stage];
    form.querySelector("header p").textContent=notes[stage];
    form.querySelector("header img").src=luoboSrc(["tilt","drink","bowl"][stage]);
    back.hidden=!stage && !current;
    form.querySelector(".review-brand").hidden=!back.hidden;
    back.textContent=stage && !(stage===1 && current && !profile && !skip)?"‹ 上一步":"‹ 返回我的";
    form.querySelector(".diet-nav span").textContent=["身体资料","饮食目标","记录方式"].map((name,i)=>i===stage?"♡ "+name:"○").join("　");
    form.querySelector("[data-error]").textContent="";
    if(index===2) {
      const bmi=profile && profile.weight / ((profile.height/100)**2);
      const adult=profile && profile.age>=18;
      const simple=profile ? !adult || bmi<18.5 || bmi>60 : skip || !current || current.mode==="regular";
      const fill=form.querySelector("[data-fill]");
      fill.hidden=!!profile;
      fill.textContent=simple?"填写身体资料，查看其他方式 ›":"重新填写资料，估算每日热量 ›";
      form.querySelector("header p").textContent=simple?"拍照打卡，记录每餐。以后也能在「我的」里调整。":notes[2];
      const reference=adult?"BMI "+bmi.toFixed(1)+" · ":"";
      form.querySelector(".diet-fit").textContent=reference+(simple?
        "先用规律三餐，留意每一顿的节奏。":!profile?"保留原有记录。要重新计算，可返回填写身体资料。":
        bmi>=24?"想了解每天吃了多少，可以选热量管理。BMI 只作参考。":"可以从规律三餐开始，按自己的作息选择。");
      form.querySelectorAll("[data-mode]").forEach(b=>b.hidden=simple && b.dataset.mode!=="regular");
      form.querySelector("[data-caution]").hidden=simple;
    }
    window.scrollTo(0,0);
  }
  function counts() {
    for(const box of form.querySelectorAll("details")) {
      const n=box.querySelectorAll('[aria-pressed="true"]').length;
      box.querySelector("summary span").textContent=n?"选了 "+n+" 项":"";
    }
  }
  back.onclick=()=>{
    if(stage===1 && current && !profile && !skip) {bookTab="profile";renderBook(false);}
    else if(stage) show(stage-1);
    else if(current) {bookTab="profile";renderBook(false);}
  };
  form.onsubmit=e=>{
    e.preventDefault();
    if(stage!==0) return;
    skip=false; profile=Object.fromEntries(new FormData(form));
    show(1);
  };
  form.querySelector("[data-skip]").onclick=()=>{skip=true;profile=null;show(1);};
  form.querySelector("[data-fill]").onclick=()=>show(0);
  form.querySelector("[data-next]").onclick=()=>show(2);
  form.querySelectorAll("[data-choice]").forEach(b=>b.onclick=()=>{
    const id=b.dataset.choice;
    if(chosen.has(id)) chosen.delete(id); else chosen.add(id);
    b.setAttribute("aria-pressed",chosen.has(id));
    counts();
  });
  form.querySelectorAll("[data-mode]").forEach(b=>b.onclick=()=>{
    if(stage!==2 || b.hidden || cloudMode && cloudState!=="ready") return;
    const day=todayKey(), before=db.days[day], mode=b.dataset.mode;
    db.days[day]={...before,dietPlan:{mode,actions:[...chosen]}};
    dietIndex=null;
    save();
    if(!cloudMode && saveError) {
      if(before) db.days[day]=before; else delete db.days[day];
      dietIndex=null;
      form.querySelector("[data-error]").textContent="保存失败，请检查设备存储空间。";
      return;
    }
    selected=day; pickedField=""; lastMarked=""; bookTab="today";
    renderBook(false);
    if(mode!=="regular" && profile && profile.age>=19 && profile.age<=78) editGoal(profile);
  });
  counts();
  show(current && current.mode!=="regular" ? 1 : 0);
}
