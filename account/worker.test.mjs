import assert from "node:assert/strict";
import { test } from "node:test";
import app from "./worker.mjs";

class R2 {
  data = new Map();
  count=0;
  collisions=0;
  async get(key) {
    const item=this.data.get(key);
    if(!item)return null;
    return { etag:item.etag, httpMetadata:item.meta, body:item.bytes.slice(),
      json:async()=>JSON.parse(new TextDecoder().decode(item.bytes)) };
  }
  async put(key,value,opts={}) {
    await new Promise(r=>setTimeout(r,1));
    const current = this.data.get(key);
    if (opts.onlyIf instanceof Headers && opts.onlyIf.get("if-none-match")==="*" && current ||
      opts.onlyIf?.etagMatches && opts.onlyIf.etagMatches!==current?.etag) {
      this.collisions++; return null;
    }
    if(this.rejectNextManifest && key.endsWith("book.json")) {
      this.rejectNextManifest=false;
      throw Error("manifest transport failure");
    }
    const bytes=typeof value==="string"?new TextEncoder().encode(value):new Uint8Array(value);
    const etag=String(++this.count);
    this.data.set(key,{bytes,etag,meta:opts.httpMetadata});
    if(this.afterPut)await this.afterPut(key);
    return {etag};
  }
  async delete(keys) {
    if (this.deleteFault)throw Error("bucket temporarily unavailable");
    for(const key of [].concat(keys))this.data.delete(key);
  }
  async list({prefix, cursor,limit}) {
    const keys=[...this.data.keys()].filter(k=>k.startsWith(prefix)&&(!cursor||k>cursor)).sort();
    const page=keys.slice(0,Math.min(2,limit));
    return {objects:page.map(key=>({key})),truncated:page.length<keys.length,cursor:page.at(-1)};
  }
}
const day="2026-12-03", meal="/api/photos/"+day+"/lunchDone";
const png=new Uint8Array(34);
png.set([137,80,78,71,13,10,26,10]);
const ctxs=new Set();
function session(){
  const bucket=new R2(),ctx={waitUntil(p){ctxs.add(p);p.finally(()=>ctxs.delete(p));}};
  const call=async (user,path,method="GET",data,headers={})=>{
    const h = new Headers({"Origin":"https://book.test", ...headers});
    if (user) {
      h.set("oai-authenticated-user-id", user);
      if (!h.has("x-daka-account")) h.set("x-daka-account", user);
    }
    const raw=data instanceof Uint8Array;
    if(data!==undefined&&!h.has("content-type"))h.set("content-type",raw?"image/png":"application/json");
    const req=new Request("https://book.test"+path,{method,headers:h,
      body:data===undefined?undefined:raw?data:JSON.stringify(data)});
    return app.fetch(req,{BUCKET:bucket},ctx);
  };
  return {bucket,call};
}
const read=async r=>(await r).json();
const changes=(day, field, value)=>({changes:[{day,field,value}]});

test("auth, route and CSRF boundaries",async()=>{
  const {call}=session();
  assert.equal((await call(null,"/")).status,200);
  for(const [path,method] of [["/api/me","GET"],["/api/book","GET"],["/api/book","DELETE"],[meal,"GET"]]) {
    assert.equal((await call(null,path,method)).status,401);
  }
  assert.equal((await call("u","/api/book","PATCH",changes(day,"lunchDone",true),{Origin:"https://elsewhere.test"})).status,403);
  const missing = new Request("https://book.test/api/book", {headers:{"oai-authenticated-user-id":"u"}});
  assert.equal((await app.fetch(missing,{BUCKET:new R2()},{})).status,412);
  assert.equal((await call("u","/api/book","GET",undefined,{"X-Daka-Account":"v"})).status,412);
  assert.equal((await call("u",meal,"PUT",png,{"X-Daka-Account":"v"})).status,412);
  assert.equal((await call("u","/api/book","DELETE",undefined,{"X-Daka-Account":"v"})).status,412);
  const me = new Request("https://book.test/api/me",{headers:{"oai-authenticated-user-id":"u"}});
  assert.equal((await app.fetch(me,{BUCKET:new R2()},{})).status,200);
  assert.equal((await call("u","/api/book?uid=x")).status,400);
  assert.equal((await call("u","/api/book","PATCH",{uid:"other",...changes(day,"lunchDone",true)})).status,400);
  assert.equal((await call("u","/api/me","GET",undefined,{
    "oai-authenticated-user-email":"member@example.test","oai-authenticated-user-full-name":"%E5%B0%8F%E6%AE%B7",
    "oai-authenticated-user-full-name-encoding":"percent-encoded-utf-8"
  })).headers.get("cache-control"),"private, no-store");
  assert.equal((await read(call("u","/api/me"))).id,"u");
});

test("CAS concurrent records, plans, journal, unsafe keys and old fields",async()=>{
  const {call,bucket}=session();
  const planA={from:day,week:[[],[],[],[{id:"custom_abc12345",title:"看书"}],[],[],[]]};
  const planB={from:"2026-12-04",week:[[],[],[],[],[{id:"lunchDone"}],[],[]]};
  const writes=await Promise.all([
    call("a","/api/book","PATCH",changes(day,"lunchDone",true)),
    call("a","/api/book","PATCH",changes(day,"journalNote","今天天气好")),
    call("a","/api/book","PATCH",{...changes(day,"custom_abc12345",true),plans:[planA]}),
    call("a","/api/book","PATCH",{...changes(day,"extras",[{id:"x",title:"散步",done:true}]),plans:[planB]})
  ]);
  writes.forEach(r=>assert.equal(r.status,200));
  assert.ok(bucket.collisions>0);
  const book=await read(call("a","/api/book"));
  assert.equal(book.days[day].lunchDone,true);
  assert.equal(book.days[day].custom_abc12345,true);
  assert.equal(book.days[day].journalNote,"今天天气好");
  assert.equal(book.days[day].extras[0].title,"散步");
  assert.deepEqual(book.plans,[planA,planB]);
  assert.deepEqual(await read(call("b","/api/book")),{days:{},photos:{},plans:[]});
  assert.equal((await call("a","/api/book","PATCH",changes(day,"journalNote",""))).status,200);
  assert.equal((await call("a","/api/book","PATCH",changes(day,"journalNote","x".repeat(301)))).status,400);
  for (const style of ["fan", "cascade"]) {
    const saved = await read(call("a","/api/book","PATCH",changes(day,"journalArrangement",style)));
    assert.equal(saved.days[day].journalArrangement, style);
  }
  await call("a","/api/book","PATCH",{...changes(day,"journalArrangement","fan"),onlyMissing:true});
  assert.equal((await read(call("a","/api/book"))).days[day].journalArrangement, "cascade");
  assert.equal((await call("a","/api/book","PATCH",changes(day,"journalArrangement","invalid"))).status, 400);
  for (const slot of ["breakfastDone","eat_12345678","deco_12345678","auto"]) {
    const saved = await read(call("a","/api/book","PATCH",changes(day,"journalFeaturedPhoto",slot)));
    assert.equal(saved.days[day].journalFeaturedPhoto,slot);
  }
  assert.equal((await call("a","/api/book","PATCH",changes(day,"journalFeaturedPhoto","not-a-photo"))).status,400);
  assert.equal((await read(call("b","/api/book"))).days[day], undefined);
  for(const [d,f,v] of [[day,"__proto__","x"],["2026-02-30","lunchDone",true],[day,"constructor",true]])assert.equal((await call("a","/api/book","PATCH",changes(d,f,v))).status,400);
  assert.equal((await call("a","/api/book","PATCH",{plans:[{from:day,week:[]}]})).status,400);
  assert.deepEqual((await read(call("a","/api/book","PATCH",{plans:[]}))).plans,[planA,planB]);
  const edited=await read(call("a","/api/book","PATCH",changes(day,"custom_abc12345",null)));
  assert.equal(edited.days[day].custom_abc12345,undefined);assert.equal(edited.days[day].lunchDone,true);
});

test("immutable photos, isolation, concurrent replacement, removal and full reset",async()=>{
  const {call,bucket}=session();
  const invalid=await call("a",meal,"PUT",new TextEncoder().encode("<script>alert(0)</script>"),{"content-type":"image/svg+xml"});
  assert.equal(invalid.status,415);
  assert.equal((await call("a",meal,"PUT",png,{"content-length":"6000000"})).status,413);
  const writes=await Promise.all(['a','a','b'].map((u,i)=>{
    const bytes=png.slice();bytes[33]=i+1;return call(u,meal,"PUT",bytes);
  }));
  const versions=await Promise.all(writes.map(r=>r.json()));
  assert.equal(new Set(versions.map(v=>v.version)).size,3);
  const v=(await read(call("a","/api/book"))).photos[day+"/lunchDone"];
  const res=await call("a",meal);assert.equal(res.headers.get("ETag"),'"'+v+'"');
  assert.equal(res.headers.get("content-type"),"image/png");
  assert.ok([1,2].includes(new Uint8Array(await res.arrayBuffer())[33]));
  assert.equal(new Uint8Array(await (await call("b",meal)).arrayBuffer())[33],3);
  assert.equal((await call("a",meal,"DELETE")).status,200);
  assert.equal((await call("a",meal)).status,404);
  assert.equal((await call("b",meal)).status,200);
  for(const field of ['lunchDone','breakfastDone','dinnerDone','meal1Done']) await call("a","/api/photos/"+day+"/"+field,"PUT",png);
  const keysBefore=bucket.data.size;
  assert.equal((await call("a","/api/book","DELETE")).status,200);
  assert.ok(bucket.data.size<=keysBefore-4);
  assert.deepEqual(await read(call("a","/api/book")),{days:{},photos:{},plans:[]});
  assert.equal((await call("b",meal)).status,200);
});

test("reset wins against in-flight upload",async()=>{
  const {call,bucket}=session();
  let resume,started;
  const wait=new Promise(r=>resume=r);
  const began=new Promise(r=>started=r);
  bucket.afterPut=async key=>{if(key.includes('/photos/')){started();await wait;}};
  const uploading=call("a",meal,"PUT",png);
  await began;
  assert.equal((await call("a","/api/book","DELETE")).status,200);
  resume();
  assert.equal((await uploading).status,409);
  assert.equal((await call("a",meal)).status,404);
  assert.equal([...bucket.data.keys()].filter(k=>k.includes("/photos/")).length,0);
});

test("failed full deletion remains retryable and preserves another account",async()=>{
  const {call,bucket}=session();
  await call("a",meal,"PUT",png);
  await call("b",meal,"PUT",png);
  bucket.deleteFault=true;
  assert.equal((await call("a","/api/book","DELETE")).status,503);
  assert.equal((await call("a",meal)).status,404);
  bucket.deleteFault=false;
  assert.equal((await call("a","/api/book","DELETE")).status,200);
  assert.equal((await call("b",meal)).status,200);
  assert.equal([...bucket.data.keys()].filter(k=>k.includes('/photos/')).length,1);
  await Promise.all(ctxs);
});

test("merge-only import preserves newer fields, extras and plans inside CAS",async()=>{
  const {call} = session();
  const p = {from:day, week:[[],[],[],[],[{id:"fridayPrep"}],[],[{id:"weekendActivity"}]]};
  await call("a","/api/book","PATCH",{changes:[{day,field:"lunchDone",value:false},
    {day,field:"extras",value:[{id:"older",title:"新标题",done:true}]}],plans:[p]});
  const incoming = {onlyMissing:true,changes:[{day,field:"lunchDone",value:true},{day,field:"strength",value:true},
    {day,field:"extras",value:[{id:"older",title:"旧标题",done:false},{id:"new",title:"旅行",done:false}]}],
    plans:[{...p,week:[[],[],[],[],[],[],[]]}]};
  const book = await read(call("a","/api/book","PATCH",incoming));
  assert.equal(book.days[day].lunchDone,false);
  assert.equal(book.days[day].strength,true);
  assert.equal(book.days[day].extras[0].title,"新标题");
  assert.equal(book.days[day].extras[1].title,"旅行");
  assert.deepEqual(book.plans,[p]);
});
test("all checklist types can have pictures; parallel imports cannot replace them",async()=>{
  const {call} = session();
  for(const field of ["dinnerWalk","strength","prepBreakfast","fridayPrep","weekendActivity","custom_long-id_123","extra_x0","memo_long-id_123"]) {
    const path = "/api/photos/"+day+"/"+field;
    const both = await Promise.all([1,2].map(()=>call("a",path,"PUT",png,{"If-None-Match":"*"})));
    assert.deepEqual(both.map(r=>r.status).sort(),[200,409]);
    assert.equal((await call("a",path)).status,200);
  }
});

test("dated notes can be created, imported without overwriting, and removed",async()=>{
  const {call}=session();
  const field="memo_12345678";
  const note={title:"记住这件事",body:"周末提前准备食材"};
  const book=await read(call("u","/api/book","PATCH",changes(day,field,note)));
  assert.deepEqual(book.days[day][field], note);
  const merged=await read(call("u","/api/book","PATCH",{onlyMissing:true,...changes(day,field,{title:"旧标题",body:"旧内容"})}));
  assert.deepEqual(merged.days[day][field],note);
  assert.equal((await call("u","/api/book","PATCH",changes(day,field,{title:"",body:"  "}))).status,400);
  const labelKey = "label_" + field;
  assert.equal((await call("u","/api/book","PATCH",changes(day,labelKey,"字".repeat(120)))).status,200);
  assert.equal((await call("u","/api/book","PATCH",changes(day,labelKey,"字".repeat(121)))).status,400);
  assert.equal((await call("u","/api/book","PATCH",changes(day,labelKey,"当时的标题"))).status,200);
  const remaining=await read(call("u","/api/book","PATCH",changes(day,field,null)));
  assert.equal(remaining.days[day][labelKey],"当时的标题");
});

test("meal and home workout events sync independently and stay private", async () => {
  const {call} = session();
  const path = "/api/book";
  const food = {time:615,kind:"饮料",name:"无糖拿铁",kcal:150};
  const saved = {firstBite:615,lastBite:1000,energyGoal:1820,eat_abcdefgh:food,home_abcdefgh:0,home_ijklmnop:800};
  const results = await Promise.all(Object.entries(saved).map(([key,value])=>call("a",path,"PATCH",changes(day,key,value))));
  results.forEach(response=>assert.equal(response.status,200));
  assert.deepEqual((await read(call("a",path))).days[day],saved);
  assert.equal((await read(call("b",path))).days[day],undefined);
  for(const [key,value] of [["firstBite",1440],["lastBite",-1],["home_abcdefgh",false],["energyGoal",-200],
    ["eat_abcdefgh",{...food,time:1600}],["eat_abcdefgh",{...food,kcal:-1}],["eat_abcdefgh",{...food,age:28}]]) {
    assert.equal((await call("a",path,"PATCH",changes(day,key,value))).status,400);
  }
  const photo="/api/photos/"+day+"/eat_abcdefgh";
  assert.equal((await call("a",photo,"PUT",png)).status,200);
  assert.equal((await call("b",photo)).status,404);
  await call("a",path,"PATCH",changes(day,"home_abcdefgh",null));
  assert.equal((await read(call("a",path))).days[day].home_ijklmnop,800);
});

test("diet choices sync per account, rejecting profile fields and invalid habit IDs",async()=>{
  const {call}=session();
  const patch=(key,value)=>call("a","/api/book","PATCH",changes(day,key,value));
  for(const mode of ["regular","energy","window"]) {
    const plan={mode,actions:["walk","color","water","fish"]};
    assert.equal((await patch("dietPlan",plan)).status,200);
    assert.deepEqual((await read(call("a","/api/book"))).days[day].dietPlan,plan);
  }
  assert.equal((await patch("habit_water",true)).status,200);
  assert.equal((await patch("habit_water",1)).status,400);
  assert.equal((await patch("habit_unknown",true)).status,400);
  for(const invalid of [{mode:"window",actions:[],weight:55},{mode:"regular",actions:["walk","walk"]},
    {mode:"fast",actions:[]},{mode:"energy",actions:["constructor"]},{mode:"energy",actions:null}]) {
    assert.equal((await patch("dietPlan",invalid)).status,400);
  }
  assert.deepEqual((await read(call("b","/api/book"))).days,{});
  assert.equal((await patch("dietPlan",null)).status,200);
  assert.equal((await patch("habit_water",null)).status,200);
});

test("drinks stay linked to meals, independent cups sync, older records still work",async()=>{
  const {call}=session();
  const patch=(field,value)=>call("a","/api/book","PATCH",changes(day,field,value));
  const key="eat_breakfastDone",cup="water_01234567";
  const meal={name:"拿铁和鸡蛋",time:510,kind:"早餐",kcal:228};
  for(const entry of [meal,{...meal,ml:300},{...meal,ml:200}]) {
    assert.equal((await patch(key,entry)).status,200);
    assert.deepEqual((await read(call("a","/api/book"))).days[day][key],entry);
  }
  assert.equal((await patch("waterGoal",2000)).status,200);
  assert.equal((await patch(cup,250)).status,200);
  for(const ml of [-1,1.5,"300",10001]) {
    assert.equal((await patch(key,{...meal,ml})).status,400);
    assert.equal((await patch(cup,ml)).status,400);
    assert.equal((await patch("waterGoal",ml)).status,400);
  }
  assert.equal((await patch("water_short",120)).status,400);
  assert.equal((await patch("water_breakfastDone",180)).status,200);
  const breakfast=(await read(call("a","/api/book"))).days[day];
  assert.equal(breakfast.water_breakfastDone,180);
  assert.equal(breakfast[key].ml,200);
  assert.equal((await patch("water_breakfastDone",null)).status,200);
  assert.equal((await patch(key,null)).status,200);
  assert.deepEqual((await read(call("a","/api/book"))).days[day],{waterGoal:2000,[cup]:250});
  assert.equal((await patch(cup,null)).status,200);
  assert.deepEqual((await read(call("b","/api/book"))).days,{});
});

test("weight is optional, scoped to an account, validated, and independently editable", async()=>{
  const {call}=session();
  const write=(field,value,date=day)=>call("a","/api/book","PATCH",changes(date,field,value));
  const list=async()=> (await read(call("a","/api/book"))).days[day];
  assert.equal((await write("weight10",569)).status,200);
  assert.equal((await write("weightGoal10",550)).status,200);
  assert.equal((await write("breakfastDone",true)).status,200);
  assert.equal((await write("weight10",568)).status,200);
  for(const value of [0,-10,52.3,"516",5001,true,{}]) assert.equal((await write("weight10",value)).status,400);
  assert.equal((await write("weightGoal10",510.5)).status,400);
  assert.equal((await write("weight10",543,"2999-01-01")).status,400);
  assert.deepEqual(await list(),{weight10:568,weightGoal10:550,breakfastDone:true});
  assert.deepEqual((await read(call("b","/api/book"))).days,{});
  assert.equal((await write("weight10",null)).status,200);
  assert.equal((await write("weightGoal10",0)).status,200);
  assert.deepEqual(await list(),{weightGoal10:0,breakfastDone:true});
});

test("a diary mascot is independent of meal photos and cannot contain an arbitrary URL",async()=>{
  const {call}=session();
  const pick=value=>call("a","/api/book","PATCH",changes(day,"luoboSticker",value));
  assert.equal((await pick("sketch-tilt")).status,200);
  assert.equal((await pick("sleep")).status,200);
  for(const bad of ["../",42,"https://example.org/private.jpg",["tilt"],"constructor"]) {
    assert.equal((await pick(bad)).status,400);
  }
  const book=await read(call("a","/api/book"));
  assert.deepEqual(book.days[day],{luoboSticker:"sleep"});
  assert.deepEqual(book.photos,{});
  assert.deepEqual((await read(call("b","/api/book"))).days,{});
  assert.equal((await pick(null)).status,200);
  assert.ok(!(await read(call("a","/api/book"))).days[day]?.luoboSticker);
});

test("independent diary stickers sync only to their owner and validate every property",async()=>{
  const {call}=session();
  const field="luobo_12345678", second="luobo_22222222";
  const item={pose:"sleep",size:26,angle:8,x:130,y:799};
  const patch=(key,value,date=day)=>call("a","/api/book","PATCH",changes(date,key,value));
  assert.equal((await patch(field,item)).status,200);
  assert.equal((await patch(second,item)).status,200);
  for (const bad of [{pose:"bad"},{size:39},{angle:-35},{x:1001},{y:-1},{x:3.2},{src:"https://example.org"}])
    assert.equal((await patch(field,{...item,...bad})).status,400);
  assert.equal((await patch("luobo_x",item)).status,400);
  assert.equal((await patch(field,item,"2099-12-31")).status,400);
  assert.equal((await patch(second,{...item,x:0,y:1000,angle:30})).status,200);
  assert.equal((await patch(field,null)).status,200);
  assert.deepEqual((await read(call("a","/api/book"))).days[day],{[second]:{...item,x:0,y:1000,angle:30}});
  assert.deepEqual((await read(call("b","/api/book"))).days,{});
});

test("separate breakfast photos and items survive independent edits without exposing another account",async()=>{
  const {call}=session();
  const edit=(key,value)=>call("a","/api/book","PATCH",changes(day,key,value));
  const bread={kind:"早餐",time:500,name:"面包",kcal:255};
  const eggs={kind:"早餐",time:510,name:"鸡蛋",kcal:78};
  const first="eat_breakfastDone", second="eat_12345678-1234-4567-89ab-123456789012";
  for(const [key,value] of [[first,bread],[second,eggs],["breakfastDone",true]]) assert.equal((await edit(key,value)).status,200);
  for(const slot of ["breakfastDone",second]) {
    const url="/api/photos/"+day+"/"+slot;
    assert.equal((await call("a",url,"PUT",png)).status,200);
    assert.equal((await call("b",url)).status,404);
  }
  await edit(second,{...eggs,name:"两个鸡蛋",kcal:155});
  const record=(await read(call("a","/api/book"))).days[day];
  assert.deepEqual(record[first],bread);
  assert.equal(record[second].kcal,155);
  await edit(first,null);
  const updated=await read(call("a","/api/book"));
  assert.deepEqual(updated.days[day][second],record[second]);
  assert.ok(updated.days[day].breakfastDone);
  assert.ok(updated.photos[day+"/breakfastDone"] && updated.photos[day+"/"+second]);
});

test("daily layout validates anchors and resets independently from photos and preferences",async()=>{
  const {call}=session();
  const set=(field,value,date=day)=>call("a","/api/book","PATCH",changes(date,field,value));
  const item={id:"photo:breakfast",x:224,y:863};
  const positions=[item,{id:"note",x:35,y:700},{id:"cat",x:400,y:1000}];
  const name="journalLayout";
  assert.equal((await set("habit_fish",true)).status,200);
  assert.equal((await set(name,positions)).status,200);
  assert.deepEqual((await read(call("a","/api/book"))).days[day][name],positions);
  assert.equal((await read(call("b","/api/book"))).days[day],undefined);
  for(const invalid of [[item,item],[{...item,y:1001}],[{...item,x:-1}],[{...item,id:"html:script"}],[{...item,url:"x"}],{}]) {
    assert.equal((await set(name,invalid)).status,400);
  }
  assert.equal((await set(name,positions,"2099-01-01")).status,400);
  assert.equal((await set(name,null)).status,200);
  const remaining=(await read(call("a","/api/book"))).days[day];
  assert.equal(remaining[name],undefined);
  assert.equal(remaining.habit_fish,true);
});

test("standalone decorations and captions stay private and separate from breakfast",async()=>{
  const {call}=session();
  const set=(field,value,date=day)=>call("a","/api/book","PATCH",changes(date,field,value));
  const album="deco_abcdefgh", words="ink_abcdefgh", url="/api/photos/"+day+"/"+album;
  const image={x:0,y:1000,size:60,angle:30};
  const ink={...image,size:22,angle:-5,color:"rose",text:"一页好心情 ♡"};
  assert.equal((await call("a",url,"PUT",png)).status,200);
  assert.equal((await call("a",url)).status,200);
  assert.equal((await call("b",url)).status,404);
  assert.equal((await call("a",url.replace(album,words),"PUT",png)).status,404);
  assert.equal((await call("a",url.replace(day,"2099-01-01"),"PUT",png)).status,400);
  assert.equal((await set(album,image)).status,200);
  assert.equal((await set(words,ink)).status,200);
  assert.equal((await set("journalLayout",[{id:"caption:breakfast",x:200,y:500}])).status,200);
  assert.equal((await set(words,ink,"2099-01-01")).status,400);
  for(const invalid of [image,{...ink,size:50},{...ink,color:"url(x)"},{...ink,text:" "},{...ink,html:"<script>"}])
    assert.equal((await set(words,invalid)).status,400);
  for(const invalid of [ink,{...image,size:61},{...image,x:1.7},{...image,url:"https://example.com"}])
    assert.equal((await set(album,invalid)).status,400);
  assert.equal((await read(call("b","/api/book"))).days[day],undefined);
  assert.equal((await call("a",url,"DELETE")).status,200);
  assert.equal((await set(album,null)).status,200);
  const remaining=(await read(call("a","/api/book"))).days[day];
  assert.equal(remaining[album],undefined);
  assert.deepEqual(remaining[words],ink);
  assert.equal(remaining.breakfastDone,undefined);
});

test("workouts accept legacy and detailed sessions, keep measurements private and validate edits",async()=>{
  const {call}=session(),field="home_abcd1234";
  const write=(entry,date=day)=>call("a","/api/book","PATCH",changes(date,field,entry));
  const item={time:660,kind:"dance",minutes:30,kcal:114,manual:false};
  for(const value of [0,1439,{...item,minutes:null,kcal:null},{...item,kind:"other",manual:true,minutes:null},item])
    assert.equal((await write(value)).status,200);
  for(const bad of [{...item,time:1440},{...item,minutes:0},{...item,minutes:null},{...item,kcal:-2},{...item,kcal:1.2},
    {...item,weight10:600},{...item,manual:true,kcal:null},{...item,kind:"unknown"},{...item,kind:"other"},[],true])
    assert.equal((await write(bad)).status,400);
  assert.equal((await write(item,"2099-10-02")).status,400);
  assert.deepEqual((await read(call("a","/api/book"))).days[day][field],item);
  assert.equal((await read(call("b","/api/book"))).days[day],undefined);
  assert.equal((await write(null)).status,200);
  assert.equal((await read(call("a","/api/book"))).days[day]?.[field],undefined);
});
