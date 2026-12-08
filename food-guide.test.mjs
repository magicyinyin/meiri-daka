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
