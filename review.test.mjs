import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const src=name=>readFileSync(new URL(name,import.meta.url),"utf8");
const html=src("index.html");
const ctx=vm.createContext({db:{days:{}}});
vm.runInContext(html.slice(html.indexOf("  function parseUTC("),html.indexOf("  function todayKey(")),ctx);
for(const file of ["journal.js","transfer.js","nutrition.js","food-guide.js","diet-plan.js","review.js"]) vm.runInContext(src(file),ctx);
test("body weight uses measured days only and is separate from check-ins and diary text",()=>{
  ctx.db.days={"2026-12-02":{weight10:554,weightGoal10:540},"2026-12-03":{water_a1234567:180},
    "2026-12-06":{weight10:557},"2026-12-07":{weightGoal10:0},"2026-12-08":{weight10:555}};
  const rows=ctx.weightsUntil("2026-12-07");
  assert.equal(rows.length,2);
  const previous=ctx.measuredWeek(rows,"2026-11-30","2026-12-06");
  assert.deepEqual({...previous},{count:2,mean:555.5});
  assert.equal(ctx.kg(previous.mean),"55.6");
  assert.deepEqual({...ctx.measuredWeek(rows,"2026-12-07","2026-12-07")},{count:0,mean:null});
  assert.equal(ctx.weightGoal("2026-12-06"),540);
  assert.equal(ctx.weightGoal("2026-12-07"),0);
  assert.equal(ctx.hasJournalActivity("2026-12-02"),false);
  assert.equal(ctx.intakes("2026-12-02").length,0);
});
test("weekly review separates quick meals, drinks, post-meal activity and exercise across year boundary",()=>{
  ctx.db.days={"2025-12-28":{home_previous:500,waterGoal:500},
    "2025-12-29":{breakfastDone:true,water_breakfastDone:300,lunchWalk:true},
    "2025-12-30":{water_lunchDone:500},"2025-12-31":{eat_earlycup:{kind:"饮料",ml:200,kcal:80,time:540}},
    "2026-01-01":{home_00000001:864,home_00000002:1140,dinnerWalk:true},
    "2026-01-02":{lunchDone:true,home_00000003:500}};
  const s=ctx.weekSnapshot("2026-01-01","2026-01-01");
  assert.equal(s.days[0].key,"2025-12-29");
  assert.equal(s.foodDays,1);
  assert.equal(s.water,1000); assert.equal(s.waterDays,3); assert.equal(s.reached,1);
  assert.equal(s.walks,2);assert.equal(s.exercise,2);
  assert.equal(s.days.filter(d=>d.future).length,3);
  assert.match(ctx.weeklyHeadline(s,true),/居家运动了 2 次，完成了周目标/);
  assert.equal(s.days[3].training.length,2);
  assert.deepEqual([...s.days[3].walks],["dinnerWalk"]);
});
test("weekly weight comparison handles missing weeks, either direction and sub-tenth differences",()=>{
  const compare=(a,b)=>ctx.weightComparison({count:a===null?0:1,mean:a},{count:b===null?0:1,mean:b});
  assert.match(compare(null,null),/还没有称重/);
  assert.match(compare(null,555),/本周称重后/);
  assert.match(compare(555,null),/上周没有/);
  assert.match(compare(555,555),/持平/);
  assert.match(compare(555.49,555.51),/不到 0.1 kg/);
  assert.match(compare(555,560),/低 0.5 kg/);
  assert.match(compare(561,558),/高 0.3 kg/);
});
test("the weekly headline distinguishes incomplete exercise, other records and an empty week",()=>{
  const day="2026-12-08",current=()=>ctx.weekSnapshot(day,day);
  ctx.db.days={[day]:{home_00000001:600}};
  assert.match(ctx.weeklyHeadline(current(),true),/再动 1 次/);
  assert.doesNotMatch(ctx.weeklyHeadline(current(),false),/再动/);
  ctx.db.days={[day]:{water_a1234567:300}};
  assert.match(ctx.weeklyHeadline(current(),true),/1 天.*饮品/);
  ctx.db.days={[day]:{weight10:560}};
  assert.match(ctx.weeklyHeadline(current(),true),/还没有饮食/);
});
test("sticker rotation is stable and only local approved artwork can be rendered",()=>{
  const ids=vm.runInContext("Object.keys(luoboPoses)",ctx);
  assert.equal(ids.length,20);
  for(const id of ids) {
    assert.equal(ctx.validLuobo(id),true);
    assert.ok(src(ctx.luoboSrc(id)).startsWith("RIFF"),id);
  }
  assert.equal(ctx.validLuobo("__proto__"),false);
  assert.equal(ctx.luoboSrc("../../other"),ctx.luoboSrc("tilt"));
  assert.equal(ctx.luoboForDay("2026-12-20"),ctx.luoboForDay("2026-12-20"));
  assert.notEqual(ctx.luoboForDay("2026-12-20"),ctx.luoboForDay("2026-12-21"));
});

test("the three main tabs keep weekly trends and weight inside My",()=>{
  const ui=vm.createContext({location:{origin:"https://example.test"},closePlanEditor(){}});
  vm.runInContext(src("review.js"),ui);
  vm.runInContext(src("book-ui.js"),ui);
  ui.renderBook=()=>{};
  const checkNav=active=>{
    const nav=ui.bookNav();
    assert.deepEqual([...nav.matchAll(/data-tab="([^"]+)"/g)].map(m=>m[1]),["today","journal","profile"]);
    assert.deepEqual([...nav.matchAll(/data-tab="([^"]+)" aria-current="page"/g)].map(m=>m[1]),[active]);
  };
  checkNav("today");
  ui.handleBookAction({dataset:{act:"tab",tab:"profile"}});
  for(const page of ["trends","weight"]) {
    assert.match(ui.profileReviewLinks(),new RegExp('data-act="review-'+page+'"'));
    ui.handleBookAction({dataset:{act:"review-"+page}});
    assert.equal(ui.bookTab,page);
    checkNav("profile");
    ui.handleBookAction({dataset:{act:"tab",tab:"profile"}});
    assert.equal(ui.bookTab,"profile");
  }
  ui.handleBookAction({dataset:{act:"tab",tab:"journal"}});
  checkNav("journal");
});

test("free stickers have distinct keys, bounded geometry and known images",()=>{
  const item={pose:"sleep",size:26,angle:8,x:85,y:780};
  assert.equal(ctx.validLuoboPiece(item),true);
  for(const bad of [{pose:"__proto__"},{pose:"https://example.com"},{size:99},{angle:31},{x:1001},{y:-1},{x:NaN},{x:3.5},{url:"url"}])
    assert.equal(ctx.validLuoboPiece({...item,...bad}),false);
  assert.equal(ctx.placedJournalPieces({luobo_12345678:item,luobo_22222222:item,luoboSticker:"sleep",luobo_short:item}).length,2);
  assert.equal(ctx.luoboCoordinate(-10),0);
  assert.equal(ctx.luoboCoordinate(1001),1000);
  assert.equal(ctx.luoboCoordinate(123.6),124);
});

test("multiple breakfast foods count as a single meal even if the first record was deleted",()=>{
  const day="2026-12-07";
  const data={breakfastDone:true,eat_breakfastDone:{kind:"早餐",name:"面包",kcal:200,time:500},
    eat_abcdefgh:{kind:"早餐",name:"鸡蛋",kcal:78,time:520}};
  ctx.db={days:{[day]:data}};
  const breakfast=()=>ctx.weekSnapshot(day,day).days[0].meals.join();
  assert.equal(breakfast(),"breakfastDone");
  ctx.removeIntake(data,"eat_breakfastDone");
  assert.equal(breakfast(),"breakfastDone");
  ctx.removeIntake(data,"eat_abcdefgh");
  assert.equal(breakfast(),"");
});

test("layout anchors contain only stable item IDs and bounded coordinates",()=>{
  const item={id:"photo:eat_55f43678",x:0,y:1000};
  assert.equal(ctx.validJournalLayout([item,{id:"note",x:300,y:320}]),true);
  for(const bad of [null,{},[item,item],[{...item,id:"__proto__"}],[{...item,id:"check:<img>"}],
    [{...item,x:-1}],[{...item,y:1001}],[{...item,y:2.3}],[{...item,name:"other"}]]) {
    assert.equal(ctx.validJournalLayout(bad),false);
  }
});
test("today shows statuses without thumbnails or a preferences checklist",()=>{
  assert.doesNotMatch(html,/path-photo|dailyPreferences|food-habits/);
  assert.doesNotMatch(src("diet-plan.js"),/data-habit|饮食小目标/);
  assert.doesNotMatch(src("nutrition.js"),/data-habit/);
  assert.match(src("journal.js"),/journal-add-sticker", "装扮"/);
});

test("album and ink pieces have distinct shapes and never become meals",()=>{
  const photo={x:133,y:196,size:36,angle:-7};
  const ink={...photo,size:21,color:"blue",text:"今天的光 ♡"};
  const rec={deco_12345678:photo,ink_12345678:ink,luobo_12345678:{...photo,pose:"sleep"}};
  assert.equal(ctx.placedJournalPieces(rec).length,3);
  assert.equal(ctx.validDecoration("ink_12345678",photo),false);
  assert.equal(ctx.validDecoration("deco_12345678",ink),false);
  for(const patch of [{text:" "},{text:"a\nb\nc\nd\ne"},{text:"字".repeat(61)},{color:"url(x)"},{size:33},{angle:16},{x:-1}])
    assert.equal(ctx.validDecoration("ink_12345678",{...ink,...patch}),false);
  const day="2026-12-08";
  ctx.db.days={[day]:rec};
  assert.equal(ctx.intakes(day).length,0);
  assert.equal(ctx.validJournalLayout([{id:"photo:breakfast",x:0,y:0},{id:"caption:breakfast",x:900,y:450}]),true);
});

test("active calories exclude resting energy; no duration or weight means no guess",()=>{
  assert.equal(ctx.estimateWorkout("home",30,600),84);
  assert.equal(ctx.estimateWorkout("dance",30,600),114);
  assert.equal(ctx.estimateWorkout("body",45,555),83);
  for(const args of [["home",null,600],["home",30,null],["other",30,600],["home",30,0],["unknown",30,650]]) {
    assert.equal(ctx.estimateWorkout(...args),null);
  }
  assert.equal(ctx.validHomeSession(0),true);
  const entry={time:500,kind:"body",minutes:45,manual:false,kcal:83};
  assert.equal(ctx.validHomeSession(entry),true);
  for(const patch of [{time:1440},{minutes:0},{minutes:3.3},{kind:"__proto__"},{manual:true,kcal:null},{kcal:-1},{weight10:555}])
    assert.equal(ctx.validHomeSession({...entry,...patch}),false);
});
test("exercise summaries separate times, partial calories and manual values without changing meals",()=>{
  const day="2026-12-08";
  const rec={energyGoal:1800,eat_breakfastDone:{kind:"早餐",time:500,kcal:1380,name:"已记餐食"},lunchWalk:true};
  ctx.db={days:{[day]:rec}};
  const dinner=()=>ctx.dinnerPlan(day,ctx.intakes(day));
  assert.equal(dinner().left,420);
  rec.home_00000001=0;
  rec.home_00000002={time:525,kind:"home",minutes:30,kcal:84,manual:false};
  rec.home_00000003={time:900,kind:"other",minutes:null,kcal:100,manual:true};
  ctx.db.days["2026-12-07"]={home_00000004:{time:780,kind:"home",minutes:15,kcal:42,manual:false}};
  ctx.db.days["2026-12-09"]={home_00000005:{time:800,kind:"dance",minutes:30,kcal:114,manual:false}};
  const week=ctx.weekSnapshot(day,day);
  assert.deepEqual({...week.workout},{count:4,known:3,minutes:45,kcal:226});
  assert.deepEqual({...week.days[1].workout},{count:3,known:2,minutes:30,kcal:184});
  assert.equal(week.exercise,4);
  assert.equal(week.walks,1);
  assert.equal(dinner().left,420);
  assert.equal(dinner().title,"小餐一顿");
  assert.equal(ctx.energyTotal(ctx.intakes(day)),1380);
  delete rec.home_00000002;
  assert.equal(ctx.weekSnapshot(day,day).workout.kcal,142);
});
