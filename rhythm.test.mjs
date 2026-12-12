import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import vm from "node:vm";

const src = file => readFileSync(new URL(file,import.meta.url),"utf8");
const html = src("index.html");
const day = "2026-12-12";

function journal(mode="regular", data={}) {
  const record = {dietPlan:{mode,actions:[]}, ...data};
  const ctx = vm.createContext({db:{days:{[day]:record}}, selected:day, pickedField:"", todayKey:()=>day});
  for (const file of ["diet-plan.js","food-guide.js","nutrition.js","journal.js"]) {
    vm.runInContext(src(file),ctx);
  }
  for (const [start,end] of [
    ["function blank(","function load("],
    ["function get(","function ensure("],
    ["function parseUTC(","function todayKey("],
    ["function dayMoment(","function header("],
    ["function usualMealStart(","var mealStickerConnection"]
  ]) vm.runInContext(html.slice(html.indexOf(start),html.indexOf(end)),ctx);
  return ctx;
}

test("meal selection adapts to repeated meal times, not single days or additional portions",()=>{
  const ctx = journal();
  const at = minute=>ctx.todayMealAt(day,minute);
  assert.equal(at(659),"breakfastDone");
  assert.equal(at(660),"lunchDone");
  assert.equal(at(1020),"dinnerDone");
  for (let i=1; i<=4; i++) {
    ctx.db.days[ctx.addDays(day,-i)] = {
      eat_lunchDone:{kind:"午餐",time:780},
      eat_after123:{kind:"午餐",time:910},
      eat_dinnerDone:{kind:"晚餐",time:1050}
    };
    if (i<4) assert.equal(at(660),"lunchDone");
  }
  assert.equal(at(719),"breakfastDone");
  assert.equal(at(720),"lunchDone");
  assert.equal(at(989),"lunchDone");
  assert.equal(at(990),"dinnerDone");
  ctx.db.days[ctx.addDays(day,-1)].eat_lunchDone.time=990;
  assert.equal(at(660),"lunchDone");
});

test("lunch and dinner keep their own cameras and independently offer post-meal activity",()=>{
  const ctx = journal("regular",{lunchDone:true, eat_lunchDone:{kind:"午餐",time:1010}});
  const record = ctx.db.days[day];
  const lateLunch = ctx.todayRhythm(day,1020);
  assert.equal(lateLunch.meal,"lunchDone");
  assert.match(ctx.dayMoment(lateLunch),/data-field="lunchWalk" aria-pressed="false"/);
  record.lunchWalk = true;
  assert.match(ctx.dayMoment(lateLunch),/data-field="lunchWalk" aria-pressed="true"/);
  assert.equal(ctx.todayMealAt(day,1040),"dinnerDone");
  record.dinnerDone = true;
  assert.match(ctx.dayMoment(ctx.todayRhythm(day,1100)),/data-field="dinnerWalk" aria-pressed="false"/);
  record.dinnerWalk = true;
  assert.match(ctx.dayMoment(ctx.todayRhythm(day,1100)),/data-tab="journal" data-today-page/);
  assert.equal(ctx.todayMealAt(day,1200),"dinnerDone");
});

test("a 16+8 day brings the dinner idea forward before switching the camera",()=>{
  const ctx = journal("window",{firstBite:576, lunchDone:true, lunchWalk:true});
  assert.equal(ctx.todayRhythm(day,965).moment,"lunchWalk");
  const early = ctx.todayRhythm(day,966);
  assert.equal(early.moment,"dinner");
  assert.equal(early.meal,"lunchDone");
  assert.match(ctx.dayMoment(early),/data-food="dinner"/);
  assert.equal(ctx.todayMealAt(day,996),"dinnerDone");
  ctx.db.days[day].lastBite = 900;
  assert.equal(ctx.todayMealAt(day,996),"lunchDone");
});

test("manual selection and historical dates override the automatic camera",()=>{
  const ctx = journal();
  const fields = ["breakfastDone","lunchDone","lunchWalk","dinnerDone"];
  const rhythm = ctx.todayRhythm(day,800);
  assert.equal(ctx.focusField(fields,{},rhythm),"lunchDone");
  ctx.pickedField = "breakfastDone";
  assert.equal(ctx.focusField(fields,{},rhythm),"breakfastDone");
  ctx.pickedField = "";
  ctx.requiredFields = ()=>fields;
  ctx.satisfied = (field,data)=>data[field];
  assert.equal(ctx.focusField(fields,{breakfastDone:true,lunchDone:true},null),"lunchWalk");
});

test("opening the evening suggestion returns to today's page, even after reading an older memo",()=>{
  const ctx = journal();
  ctx.location = {origin:"https://example.test"};
  vm.runInContext(src("book-ui.js"),ctx);
  ctx.bookMode = "memos";
  ctx.journalReadingDay = "2026-12-05";
  ctx.renderBook = ctx.closePlanEditor = ()=>{};
  ctx.handleBookAction({dataset:{act:"tab",tab:"journal",todayPage:""}});
  assert.equal(ctx.bookMode,"days");
  assert.equal(ctx.journalReadingDay,day);
});

test("a clock change waits for a camera or open form, then resumes on the right day",()=>{
  const ctx = journal();
  const events = {};
  let activeDialog = false, renders = 0;
  ctx.app = {addEventListener:(name,handler)=>events[name]=handler,querySelector:()=>true};
  ctx.document = {addEventListener(){}, querySelector:()=>activeDialog};
  ctx.window = {addEventListener(){}};
  ctx.location = {origin:"https://example.test"};
  ctx.setInterval = tick=>{events.tick=tick;};
  ctx.minuteNow = ()=>700;
  ctx.lastKey = day;
  ctx.planDraft = null;
  ctx.photoBusy = false;
  vm.runInContext(src("book-ui.js"),ctx);
  ctx.shownRhythm = ctx.todayRhythm(day,600);
  ctx.pickedField = "breakfastDone";
  ctx.renderBook = ()=>renders++;
  ctx.startBook();
  const input = {matches:()=>true, isConnected:true};
  events.click({target:input});
  events.tick();
  assert.equal(renders,1);
  events.cancel({target:input});
  events.tick();
  assert.equal(renders,2);
  assert.equal(ctx.pickedField,"");
  activeDialog = true;
  ctx.todayKey = ()=>"2026-12-13";
  events.tick();
  assert.equal(ctx.selected,day);
  activeDialog = false;
  events.tick();
  assert.equal(ctx.selected,"2026-12-13");
});
