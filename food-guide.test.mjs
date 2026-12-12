import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const ctx=vm.createContext({db:{days:{}}});
for(const file of ["food-guide.js","nutrition.js","diet-plan.js"]) vm.runInContext(readFileSync(new URL(file,import.meta.url),"utf8"),ctx);
const guide=vm.runInContext("foodGuide",ctx);
const total=text=>guide.sum(guide.parse(text).items);
test("the diary receives only activity presence, while meals and drinks remain in the tracker",()=>{
  const day="2026-12-07";
  for(const mode of ["window","energy","regular"]) {
    ctx.db={days:{[day]:{
      dietPlan:{mode,actions:[]},
      eat_breakfastDone:{time:480,kind:"早餐",name:"牛奶",kcal:153,ml:250},
      eat_lunchDone:{time:730,kind:"午餐",name:"青菜面",kcal:null}
    }}};
    assert.equal(ctx.hasJournalActivity(day),true);
    assert.equal(ctx.intakes(day)[0].name,"牛奶");
    assert.equal(ctx.intakes(day)[1].time,730);
    assert.equal(ctx.fluidState(day).total,250);
    assert.equal(ctx.energyTotal(ctx.intakes(day)),153);
  }
});
test("Chinese portions, alternative units, mixed meals and drinks",()=>{
  for(const text of ["拿铁300ml+鸡蛋两个","一杯拿铁、两个鸡蛋","300毫升无糖拿铁 和 水煮蛋2个","拿铁0.3L、鸡蛋100g"]) {
    const t=total(text);
    assert.equal(t.kcal,305,text); assert.equal(t.ml,300,text);
  }
  assert.equal(total("鸡胸肉120克 米饭150克 西兰花200克").kcal,463);
  assert.equal(total("半碗米饭").kcal,98);
  assert.equal(total("两片全麦吐司").kcal,151);
  assert.equal(total("500ml白开水").kcal,0);
  assert.equal(total("冰美式350ml").ml,350);
  assert.ok(total("美式").kcal<total("拿铁").kcal);
  assert.equal(guide.parse("鸡蛋、没有收录的小炒").unknown.length,1);
  assert.equal(guide.parse("番茄炒蛋").items.length,1);
  assert.equal(guide.parse("鸡蛋炒饭").items.length,1);
  assert.equal(guide.parse("鸡蛋200毫升").items.length,0);
});
test("camera choices group similar labels and use the same guide as typing",()=>{
  const picks=ctx.portionChoices([{name:"Dashi",score:.36},{name:"Udon",score:.13},{name:"Lamian",score:.12}]);
  assert.equal(picks[0].name,"汤面");
  assert.equal(picks.length,2);
  const names=vm.runInContext("photoFoods.map(x=>x[1]).filter(Boolean)",ctx);
  for(const name of names) assert.ok(guide.parse(name).items.length,name);
  assert.equal(ctx.portionChoices([{name:"Eggplant",score:.9}])[0].name,"茄子");
  assert.equal(ctx.portionChoices([{name:"Rice noodles",score:.9}])[0].name,"汤面");
});

test("a memory offers the latest portion for the whole dish, including custom names and zero calories",()=>{
  const day="2026-12-11";
  const meal=(name,kcal,time,ml)=>({kind:"早餐",name,kcal,time,ml});
  ctx.db={days:{
    "2026-12-10":{eat_breakfastDone:meal("抹茶面包50克",200,530)},
    [day]:{
      eat_breakfastDone:meal("抹茶面包８０ 克",285,565),
      eat_latte000:meal("无糖拿铁 380 mL",159,560,380),
      eat_food0001:meal("抹茶面包70克",252,530),
      eat_food0002:meal("鸡蛋、牛奶250mL",231,580,250),
      eat_food0003:meal("美式",0,600,400),
      eat_food0004:meal("面包",null,590),
      eat_food0005:meal("早餐",500,570),
      water_test0000:250
    },
    "2026-12-12":{eat_breakfastDone:meal("抹茶面包",388,550)}
  }};
  const memory=ctx.foodMemory(day);
  assert.equal(memory.match("抹茶面包").kcal,285);
  assert.equal(memory.match("抹茶面包50克"),undefined);
  assert.equal(memory.match("无糖拿铁").ml,380);
  assert.equal(memory.match("拿铁"),undefined);
  assert.equal(memory.match("鸡蛋"),undefined);
  assert.equal(memory.match("牛奶"),undefined);
  assert.equal(memory.match("鸡蛋、牛奶").kcal,231);
  assert.equal(memory.match("早餐"),undefined);
  assert.equal(memory.match("美式").kcal,0);
  assert.equal(memory.match("面包").kcal,null);
  assert.deepEqual(Array.from(memory.favorites("早餐")),["抹茶面包"]);
  assert.deepEqual(Array.from(memory.favorites("午餐")),[]);
  const camera=ctx.portionChoices([{name:"Coffee",score:.93}])[0];
  assert.equal(memory.match(camera.name).ml,400);
});

test("photo suggestions can offer a frequent variant without changing typed matches or inferring a combo",()=>{
  const day="2026-12-11";
  const meal=name=>({kind:"早餐",name,kcal:235,time:520});
  const data={eat_breakfastDone:meal("抹茶面包80克"),eat_drink123:meal("拿铁、鸡蛋")};
  ctx.db={days:{"2026-12-10":data,[day]:{...data,
    eat_lunchDone:{kind:"午餐",name:"抹茶面包100克",kcal:300,time:750}}}};
  const memory=ctx.foodMemory(day);
  assert.equal(memory.match("面包"),undefined);
  assert.equal(memory.photoFavorite("面包","早餐"),"抹茶面包");
  assert.equal(memory.match("抹茶面包","早餐").kcal,235);
  assert.equal(memory.match("抹茶面包","午餐").kcal,300);
  assert.equal(memory.photoFavorite("面包","午餐"),undefined);
  assert.equal(memory.photoFavorite("鸡蛋","早餐"),undefined);
  assert.equal(memory.photoFavorite("抹茶面包","早餐"),undefined);
  ctx.db={days:{}};
  assert.equal(memory.photoFavorite("面包","早餐"),undefined);
});

test("food memories follow edits and account changes without extra storage",()=>{
  const day="2026-12-11";
  const data={eat_breakfastDone:{name:"两个鸡蛋",kind:"早餐",time:500,kcal:165}};
  ctx.db={days:{[day]:data}};
  assert.equal(ctx.foodMemory(day).match("鸡蛋").kcal,165);
  data.eat_breakfastDone.name="水煮蛋";
  assert.equal(ctx.foodMemory(day).match("鸡蛋"),undefined);
  const old=ctx.foodMemory(day);
  ctx.db={days:{}};
  assert.equal(old.match("水煮蛋"),undefined);
  assert.equal(ctx.foodMemory(day).match("水煮蛋"),undefined);
});
test("one cup is never counted twice on an edit, goal is dated",()=>{
  const day="2026-12-08", data={waterGoal:2000,water_test1234:250,eat_lunchDone:{ml:300,time:650}};
  ctx.db.days[day]=data;
  assert.equal(ctx.fluidState(day).total,550);
  data.eat_lunchDone.ml=200; assert.equal(ctx.fluidState(day).total,450);
  delete data.eat_lunchDone; assert.equal(ctx.fluidState(day).total,250);
  assert.equal(ctx.fluidState("2026-12-07").goal,0);
  assert.equal(ctx.fluidState("2026-12-09").goal,2000);
  assert.equal(ctx.fluidState("2026-12-09").total,0);
});
test("water with a meal and independent cups do not change the meal's energy",()=>{
  const day="2026-12-05", data={water_lunchDone:180,water_12345678:250};
  ctx.db={days:{[day]:data}};
  assert.equal(ctx.mealFluid(data,"eat_lunchDone"),180);
  assert.equal(ctx.intakes(day).length,0);
  data.eat_lunchDone={name:"拿铁和鸡蛋",kind:"午餐",time:720,kcal:305,ml:300};
  assert.equal(ctx.mealFluid(data,"eat_lunchDone"),480);
  assert.equal(ctx.fluidState(day).total,730);
  data.water_lunchDone=120;
  assert.equal(ctx.fluidState(day).total,670);
  assert.equal(ctx.energyTotal(ctx.intakes(day)),305);
  delete data.water_lunchDone;
  assert.equal(ctx.mealFluid(data,"eat_lunchDone"),300);
  assert.equal(ctx.fluidState(day).total,550);
});

test("the current meal changes at 11:00 and 17:00 Shanghai time",()=>{
  for(const [minute,meal] of [[0,"breakfastDone"],[659,"breakfastDone"],[660,"lunchDone"],[1019,"lunchDone"],[1020,"dinnerDone"],[1439,"dinnerDone"]]) {
    assert.equal(ctx.mealAt(minute),meal);
  }
});

test("new breakfast items never reuse food, water or sticker slots; editing keeps the selected ID",()=>{
  const day="2026-12-08", data={breakfastDone:true};
  ctx.db={days:{[day]:data}};
  const slot=(newId,id)=>ctx.intakeSlot(data,"breakfastDone",newId,id);
  const first=slot("eat_first000");
  assert.equal(first,"eat_breakfastDone");
  data[first]={kind:"早餐",name:"抹茶面包",kcal:255,time:500};
  data.water_breakfastDone=200;
  const second=slot("eat_eggs0000");
  assert.notEqual(second,first);
  data[second]={kind:"早餐",name:"鸡蛋",kcal:78,time:515};
  const third=slot("eat_latte000");
  data[third]={kind:"早餐",name:"拿铁",ml:300,kcal:150,time:530};
  assert.equal(ctx.intakePhotoSlot(first),"breakfastDone");
  assert.equal(ctx.intakePhotoSlot(third),third);
  assert.equal(ctx.mealDrinkTotal(data,"breakfastDone"),500);
  assert.equal(ctx.energyTotal(ctx.intakes(day)),483);
  assert.equal(slot("eat_new00000",second),second);
  data[second].kcal=155;
  assert.equal(ctx.energyTotal(ctx.intakes(day)),560);
  assert.equal(data[first].name,"抹茶面包");
  ctx.removeIntake(data,first);
  assert.equal(ctx.mealDrinkTotal(data,"breakfastDone"),300);
  assert.equal(data.breakfastDone,true);
  assert.equal(slot("eat_next0000"),"eat_next0000");
  ctx.removeIntake(data,second);
  assert.equal(data.breakfastDone,true);
  ctx.removeIntake(data,third);
  assert.equal(data.breakfastDone,false);
});
test("meal inspiration uses the day's complete estimates, respects preferences and matches editable portions",()=>{
  const day="2026-12-08",data={energyGoal:1800,breakfastDone:true};
  ctx.db={days:{[day]:data}};
  const plan=()=>ctx.dinnerPlan(day,ctx.intakes(day));
  assert.equal(plan().title,"晚餐灵感");
  data.eat_breakfastDone={kind:"早餐",name:"面包",time:490,kcal:400};
  data.eat_lunchDone={kind:"午餐",name:"牛肉",time:730,kcal:null};
  assert.equal(plan().left,null);
  for(const [left,title] of [[650,"丰盛一餐"],[649,"均衡一餐"],[500,"均衡一餐"],[499,"小餐一顿"],[420,"小餐一顿"],[0,"晚餐灵感"],[-20,"晚餐灵感"]]) {
    data.eat_lunchDone.kcal=1400-left;
    assert.equal(plan().title,title);
    assert.equal(plan().left,left);
    const ideas=ctx.dinnerIdeas(ctx.intakes(day),plan(),["color","grain","fish","water"]);
    if(left>0)assert.ok(ideas[0].total<=left);
    for(const idea of ideas) {
      assert.ok(idea.name.includes("杂粮饭") && idea.name.includes("彩椒"));
      assert.equal(guide.parse(idea.name).unknown.length,0);
      assert.equal(total(idea.name).kcal,idea.total);
    }
  }
  data.eat_lunchDone.kcal=980;
  data.energyGoal=0;
  assert.equal(plan().title,"晚餐灵感");
  data.energyGoal=1800;
  ctx.db={days:{[day]:{...data,dietPlan:{mode:"regular",actions:[]}}}};
  assert.equal(plan().left,null);
});

test("food preferences shape a meal and one relevant hint, without a second checklist",()=>{
  const day="2026-12-06";
  const actions=["pair","walk","fish","grain","egg","lean","steam","greens","leaf","color","light","water"];
  const data={dietPlan:{mode:"energy",actions},energyGoal:1800};
  ctx.db={days:{[day]:data}};
  const breakfast=guide.parse("面包").items;
  assert.match(ctx.foodHint(breakfast,"早餐",day),/水煮蛋/);
  data.eat_breakfastDone={kind:"早餐",name:"鸡蛋",kcal:78,time:490};
  assert.doesNotMatch(ctx.foodHint(breakfast,"早餐",day,"eat_next0001"),/水煮蛋/);
  assert.match(ctx.foodHint(guide.parse("米饭").items,"午餐",day),/鲈鱼/);
  const top=ctx.dinnerIdeas(ctx.intakes(day),ctx.dinnerPlan(day,ctx.intakes(day)),actions)[0];
  assert.equal(top.main,"清蒸鲈鱼");
  assert.equal(top.staple,"杂粮饭");
  assert.ok(top.name.includes("菠菜") && top.name.includes("彩椒"));
  assert.equal(top.tip,"蒸煮时加两片姜和一点葱花提味");
  assert.equal(guide.parse(top.name).unknown.length,0);
  assert.equal(total(top.name).kcal,top.total);
});
