// kcal per 100 g or per 100 mL for drinks (approximately 1 g/mL).
// Last column is a USDA SR Legacy FDC ID. Null denotes a rough recipe estimate.
// Amounts and household units are editable examples, not recommended servings.
const foodGuide = (() => {
  const rows = [
    ["鸡蛋|水煮蛋|水煮鸡蛋|白煮蛋|煮鸡蛋|煮蛋|茶叶蛋|卤蛋|土鸡蛋",50,"个",155,173424],
    ["煎蛋|煎鸡蛋|荷包蛋",50,"个",196,173423],
    ["蛋白|鸡蛋白|蛋清",33,"个",52,172183],
    ["米饭|白米饭|白饭|大米饭|熟米饭",150,"碗",130,168932],
    ["糙米饭|杂粮饭|杂粮米饭|杂粮杂豆饭|黑米饭|糙米",150,"碗",123,169704],
    ["红薯|紫薯|地瓜|番薯|蒸红薯|白薯",150,"个",76,168484],
    ["土豆|马铃薯|煮土豆",150,"个",86,170440],
    ["玉米|甜玉米|玉米棒|煮玉米|玉米粒",150,"根",96,168525],
    ["鸡胸肉|鸡胸|水煮鸡胸肉|鸡脯肉",120,"块",165,171477],
    ["鸡腿肉|去皮蒸鸡腿肉|鸡肉|蒸鸡腿|鸡腿|去皮鸡腿",120,"只",179,172388],
    ["三文鱼|鲑鱼",120,"块",206,175168],
    ["鲈鱼|清蒸鲈鱼",130,"条",124,174228],
    ["虾仁|虾|大虾|白灼虾|水煮虾|基围虾|鲜虾",100,"份",119,171971],
    ["金枪鱼|吞拿鱼",100,"份",86,173709],
    ["豆腐|嫩豆腐|南豆腐",150,"块",76,172476],
    ["北豆腐|老豆腐",150,"块",144,172475],
    ["毛豆|毛豆仁",100,"份",121,168411],
    ["豆浆|无糖豆浆|原味豆浆|豆奶|无糖豆奶",250,"杯",33,175215],
    ["牛奶|全脂牛奶|纯牛奶|鲜牛奶|鲜奶|全脂奶|纯奶",250,"杯",61,171265],
    ["低脂牛奶|低脂奶",250,"杯",51,170870],
    ["脱脂牛奶|脱脂奶",250,"杯",34,171269],
    ["无糖酸奶|原味无糖酸奶",150,"盒",61,171284],
    ["希腊酸奶|脱脂希腊酸奶",150,"盒",59,170894],
    ["奶油|淡奶油",15,"勺",340,170859],
    ["芝士|奶酪|芝士片",20,"片",410,170899],
    ["全麦面包|全麦吐司|全麦土司",30,"片",252,172688],
    ["面包|吐司|白吐司|白面包|土司|吐司面包",30,"片",267,172818],
    ["可颂|牛角包",60,"个",406,174987],
    ["贝果",95,"个",264,174899],
    ["燕麦片|燕麦|即食燕麦片|麦片",40,"份",379,173904],
    ["藜麦|藜麦饭",150,"碗",120,168917],
    ["面条|熟面条|鸡蛋面",200,"碗",138,168919],
    ["米粉|米线|河粉",200,"碗",108,168914],
    ["苹果|红富士",180,"个",52,171688],
    ["香蕉",115,"根",89,173944],
    ["橙子|橙|橘子|桔子",150,"个",47,169097],
    ["牛油果|鳄梨",140,"个",160,171705],
    ["蓝莓",100,"盒",57,171711],
    ["葡萄|提子",100,"份",69,174683],
    ["草莓",150,"份",32,167762],
    ["猕猴桃|奇异果",80,"个",61,168153],
    ["芒果",150,"个",60,169910],
    ["桃子|水蜜桃",150,"个",39,169928],
    ["西瓜",200,"块",30,167765],
    ["梨|雪梨|梨子",180,"个",63,167776],
    ["樱桃|车厘子",100,"份",63,171719],
    ["菠萝|凤梨",150,"份",45,168193],
    ["杏仁|巴旦木",20,"把",579,170567],
    ["核桃|核桃仁",20,"把",654,170187],
    ["花生酱",15,"勺",598,172470],
    ["花生|花生米",20,"把",587,173806],
    ["奇亚籽",10,"勺",486,170554],
    ["西兰花|西蓝花|水煮西兰花",150,"份",35,168510],
    ["菠菜",150,"份",23,168463],
    ["番茄|西红柿|小番茄|圣女果",150,"个",18,170457],
    ["黄瓜|小黄瓜",160,"根",15,168409],
    ["生菜",100,"份",15,169249],
    ["青菜|小白菜|小青菜|白菜|上海青|油菜",150,"份",12,168517],
    ["香菇|蘑菇",100,"份",56,168437],
    ["胡萝卜",100,"根",35,169339],
    ["花菜|菜花|花椰菜",150,"份",23,168520],
    ["南瓜|蒸南瓜",150,"份",20,168449],
    ["橄榄油|食用油|烹调油|油",5,"勺",884,171413],
    ["白糖|白砂糖|糖|糖浆",5,"勺",387,169655],
    ["蜂蜜",10,"勺",304,169640],
    ["黄油",10,"块",717,173410],
    ["美式|黑咖啡|美式咖啡|无糖美式|冰美式|热美式|无糖黑咖啡|咖啡|americano",300,"杯",2,171881],
    ["橙汁|鲜榨橙汁",250,"杯",45,169098],
    ["椰子水",330,"瓶",19,170174],
    ["黑巧克力|黑巧",10,"块",598,170273],
    ["无糖茶|茶|绿茶|红茶|乌龙茶|普洱茶|茉莉花茶|茶水",250,"杯",0,171910],
    ["可乐|可口可乐|百事可乐",330,"罐",41,174851],
    ["冰淇淋|冰激凌|雪糕",100,"份",207,167575],
    ["猪里脊|猪里脊肉|瘦猪肉",100,"份",143,168250],
    ["牛肉|瘦牛肉|牛排|煎瘦牛肉",110,"份",217,174031],
    ["彩椒|甜椒|青椒",100,"个",26,170108],
    ["茄子",150,"份",35,169229],
    ["山药",150,"份",116,170072],
    ["芋头",100,"份",142,168486],
    ["无糖杏仁奶",250,"杯",15,174832],
    ["白水|水|白开水|温水|开水|矿泉水|纯净水|温开水|凉白开|气泡水|苏打水",250,"杯",0,null],
    ["无糖可乐|零度可乐|零糖可乐",330,"罐",0,null],
    ["拿铁|拿铁咖啡|牛奶咖啡|冰拿铁|热拿铁|无糖拿铁|无糖拿铁咖啡|自制拿铁|鲜奶拿铁|咖啡拿铁|latte|澳白|馥芮白",300,"杯",50,null],
    ["低脂拿铁|燕麦拿铁|燕麦奶拿铁|卡布奇诺",300,"杯",40,null],
    ["生椰拿铁|香草拿铁|焦糖拿铁|抹茶拿铁|摩卡|焦糖玛奇朵",300,"杯",65,null],
    ["奶茶|珍珠奶茶|波霸奶茶|奶盖茶",400,"杯",70,null],
    ["果汁|苹果汁|柠檬茶|果茶",300,"杯",45,null],
    ["酸奶|原味酸奶",150,"盒",74,null],
    ["白粥|稀饭|粥|大米粥",250,"碗",30,null],
    ["小米粥|皮蛋瘦肉粥|燕麦粥",250,"碗",46,null],
    ["馒头|白馒头|花卷",100,"个",230,null],
    ["包子|肉包|肉包子|菜包|菜包子|豆沙包",90,"个",230,null],
    ["小笼包|小笼包子|小笼",30,"个",215,null],
    ["油条",60,"根",390,null],
    ["饺子|水饺|猪肉水饺|煮饺子|蒸饺",20,"个",200,null],
    ["馄饨|云吞|抄手",18,"个",160,null],
    ["米饭配菜|盖饭|盖浇饭|鸡肉饭|卤肉饭|煲仔饭|便当|咖喱饭",350,"份",165,null],
    ["炒饭|蛋炒饭|鸡蛋炒饭|扬州炒饭|炒米饭|拌饭|石锅拌饭",300,"份",180,null],
    ["汤面|拉面|牛肉面|青菜面|牛肉拉面|阳春面|云吞面|重庆小面|面|面汤|荞麦面|乌冬面|牛肉汤面",450,"碗",105,null],
    ["炒面|拌面|意面|意大利面|意大利面条|热干面|炸酱面|担担面",300,"份",175,null],
    ["螺蛳粉|牛肉粉|酸辣粉|桂林米粉",450,"碗",110,null],
    ["寿司",30,"个",160,null],
    ["调味鸡肉|宫保鸡丁|辣子鸡|鸡块",150,"份",220,null],
    ["炸鸡|炸鸡腿|鸡翅|炸鸡翅|炸鸡排",120,"份",260,null],
    ["猪肉|排骨|烤肉",100,"份",280,null],
    ["红烧肉|五花肉",100,"份",400,null],
    ["鱼肉|鱼|清蒸鱼",120,"份",140,null],
    ["番茄炒蛋|西红柿炒鸡蛋|西红柿炒蛋|番茄炒鸡蛋|炒鸡蛋|鸡蛋炒番茄",180,"份",95,null],
    ["蔬菜沙拉|沙拉|蔬菜色拉",200,"份",70,null],
    ["炒青菜|炒蔬菜|清炒时蔬|清炒西兰花|清炒青菜",150,"份",60,null],
    ["蔬菜|时蔬|混合蔬菜",150,"份",25,null],
    ["汤|蔬菜汤|蛋花汤|番茄鸡蛋汤|紫菜蛋花汤",250,"碗",40,null],
    ["汉堡|汉堡包|鸡腿堡|三明治",180,"个",235,null],
    ["披萨|比萨",120,"片",267,null],
    ["甜点|蛋糕|奶油蛋糕|甜甜圈|芝士蛋糕",80,"块",350,null],
    ["曲奇|饼干",15,"片",480,null],
    ["薯条|炸薯条",100,"份",310,null],
    ["水果",150,"份",60,null],
    ["坚果|混合坚果",20,"把",600,null],
    ["薯类|烤红薯",150,"份",100,null]
  ];
  const foods = new Map();
  for (const [aliases,amount,unit,density,fdc] of rows) {
    const names=aliases.split("|");
    const drink=["杯","罐","瓶"].includes(unit);
    const item={name:names[0],amount,unit,density,fdc,drink};
    for (const alias of names) foods.set(alias,item);
  }
  const individual={虾仁:12,蓝莓:2,葡萄:6,草莓:15,樱桃:8,杏仁:1.2,核桃:6,花生:1,鸡胸肉:120,鸡腿肉:120,炸鸡:65,香菇:15};
  const countUnits=["个","只","颗","枚","粒","块","根","片","条"];
  const token=/(\d+(?:\.\d+)?|[一二两三四五六七八九十半]+)(公斤|千克|毫升|公升|kg|ml|克|斤|两|升|g|l|份|碗|个|只|颗|枚|粒|块|根|片|条|杯|罐|瓶|盒|勺|把|袋|包|盘|串|支|张)?/y;
  const names=Array.from(foods.keys()).sort((a,b)=>b.length-a.length);
  const scales={公斤:1000,千克:1000,kg:1000,升:1000,公升:1000,l:1000,斤:500,两:50,克:1,g:1,毫升:1,ml:1};
  function numeral(v) {
    if(v==="半") return .5;
    if(/^\d/.test(v)) return Number(v);
    const digit=x=>"零一二三四五六七八九".indexOf(x.replace("两","二"));
    const parts=v.split("十");
    if(parts.length===1) return v.length===1?digit(v):NaN;
    return parts.length===2 ? (parts[0]?digit(parts[0]):1)*10+(parts[1]?digit(parts[1]):0) : NaN;
  }
  function portion(food,qty,alias) {
    if(!qty) return ({饺子:200,馄饨:180,小笼包:180,寿司:180,面包:60,全麦面包:60,曲奇:45})[food.name] || food.amount;
    const {n,u}=qty;
    if(scales[u]) return n*scales[u];
    if(u==="份" && ["饺子","馄饨","寿司","小笼包"].includes(food.name)) return n*({饺子:200,馄饨:180,寿司:180,小笼包:180})[food.name];
    if(u==="碗" && ["饺子","馄饨"].includes(food.name)) return n*200;
    if(u==="片" && food.name==="牛肉") return n*20;
    if(u==="勺" && !food.drink && food.unit!=="勺") return n*15;
    if(countUnits.includes(u) && ["小番茄","圣女果"].includes(alias)) return n*15;
    if(countUnits.includes(u) && individual[food.name]) return n*individual[food.name];
    if(food.name==="白水" && u==="瓶") return n*500;
    if(food.name==="牛奶" && u==="盒") return n*250;
    return n*food.amount;
  }
  function parse(raw) {
    const items=[], unknown=[];
    const text=raw.normalize("NFKC").toLowerCase().replace(/\s+/g,"").replace(/(\d+)个半/g,(_,n)=>Number(n)+.5+"个")
      .replace(/一(个|杯|碗|份)半/g,"1.5$1").replace(/(早餐|午餐|晚餐|早饭|午饭|晚饭|加餐|早上|中午|晚上|今天|我吃了|我喝了|吃了|喝了|吃的是|喝的是|大约|大概|约|一共|一小份的)/g,"")
      .replace(/([一二两三四五六七八九十半\d])(?:小|中|大)(碗|杯|份|个|块)/g,"$1$2")
      .replace(/\((\d+(?:\.\d+)?(?:克|毫升|g|ml|l))\)/g,"$1")
      .replace(/(\d+(?:\.\d+)?(?:克|毫升|g|ml|l))的/g,"$1")
      .replace(/(?:大杯|中杯|小杯)(?=冰?美式|生椰拿铁|冰?拿铁|奶茶|咖啡)/g,"")
      .replace(/不加糖(?=冰美式|黑咖啡|拿铁|美式|咖啡|茶水)|无糖(?=冰美式|咖啡|茶水)/g,"");
    for(const part of text.split(/[、,，+;；。&和与及/：:()（）]|还有|搭配|加上|以及/).filter(Boolean)) {
      const tokens=[];
      let rest="";
      for(let pos=0;pos<part.length;) {
        const alias=names.find(name=>part.startsWith(name,pos));
        if(alias) {
          tokens.push({food:foods.get(alias),alias});pos+=alias.length;continue;
        }
        token.lastIndex=pos;
        const match=token.exec(part);
        if(match) {
          tokens.push({n:numeral(match[1]),u:match[2]||"",raw:match[0]});
          pos=token.lastIndex;continue;
        }
        rest+=part[pos++];
      }
      const residue=rest.replace(/^(?:加|配|搭|再|的|熟重|净重|熟|去皮|清蒸|水煮|蒸|煮|热|冰|冰的|不加糖|无糖|不放糖|左右|共|喝|吃|自制|了|各)+$/g,"");
      if(residue || !tokens.some(t=>t.food)) {unknown.push(part);continue;}
      const start=items.length,unknownBefore=unknown.length;
      let pending=null;
      for(let i=0;i<tokens.length;i++) {
        const t=tokens[i];
        if(!t.food) {
          if(pending) {unknown.push(part);break;}
          pending=t;
          continue;
        }
        const next=tokens[i+1];
        let qty=pending;pending=null;
        if(next && !next.food && (scales[next.u] || i+2===tokens.length || !tokens[i+2].food || !qty && tokens[i+3]?.n && !tokens[i+4])) {
          if(!qty || scales[next.u]) {qty=next;i++;}
        }
        const amount=portion(t.food,qty,t.alias);
        if(!(amount>0 && amount<=5000) || qty && !t.food.drink && /^(ml|l|毫升|升|公升)$/.test(qty.u)) {
          unknown.push(part);break;
        }
        items.push({food:t.food,alias:t.alias,amount,explicit:!!qty,exact:!!scales[qty?.u]});
      }
      if(pending || unknown.length>unknownBefore) {
        items.splice(start);
        if(unknown.length===unknownBefore) unknown.push(part);
      }
    }
    return {items,unknown};
  }
  function sum(items) {
    const energy=item=>Math.round(item.amount*item.food.density/100);
    const kcal=items.reduce((s,item)=>s+energy(item),0);
    const ml=Math.round(items.reduce((s,item)=>s+(item.food.drink?item.amount:0),0));
    return {kcal,ml};
  }
  return {parse,sum,foods,portion};
})();

// Drinks in the food description use intake.ml. A separate glass of water
// uses the same suffix as its meal so a retake or edit replaces that glass.
// A standalone glass keeps its independent UUID and never starts the clock.
const waterPattern=/^water_[A-Za-z0-9_-]{8,64}$/;
function fluidState(day) {
  const since=Object.keys(db.days).filter(k=>k<=day && Number.isInteger(db.days[k].waterGoal)).sort().pop();
  const goal=since?db.days[since].waterGoal:0;
  const cups=Object.entries(db.days[day]||{}).filter(([id])=>waterPattern.test(id));
  const drinks=intakes(day).filter(row=>row.ml>0);
  const total=cups.reduce((n,[,ml])=>n+ml,0)+drinks.reduce((n,row)=>n+row.ml,0);
  return {goal,cups,drinks,total};
}
function fluidText(total,goal) {
  return total+(goal?" / "+goal:"")+" mL";
}
function mealWaterKey(field) {
  return "water_"+field.slice(4);
}
function mealFluid(data,field) {
  return (data[field]?.ml || 0)+(data[mealWaterKey(field)] || 0);
}
function mealDrinkTotal(data,meal) {
  const rows=mealRows(data,meal);
  return rows.reduce((sum,row)=>sum+mealFluid(data,row.field),0)+
    (!data["eat_"+meal]?data["water_"+meal]||0:0);
}
function mealWaterDraft(day,meal) {
  const chosen=app.querySelector('.focus-card [data-with-water][aria-pressed="true"]');
  return chosen && chosen.dataset.field===meal && day===selected ? 250 : 0;
}
const quickWaterMl=250;
function fluidPanel(day) {
  const {total,goal}=fluidState(day);
  return '<div class="fluid-panel"><button data-food="water" aria-label="今日饮用量 '+fluidText(total,goal)+'，查看明细和目标">'+
    '<svg aria-hidden="true" viewBox="0 0 20 24" width="16" height="20"><path d="M10 2C8 6 2 11 2 15a8 8 0 0 0 16 0c0-4-6-9-8-13Z" fill="#bce3f3" stroke="#46788d" stroke-width="1.5"/><path d="M6 15q0 3 3 4" stroke="white" stroke-linecap="round" stroke-width="2" fill="none"/></svg>'+
    '<span>饮用量 <span class="fluid-amount">'+fluidText(total,goal)+' ›</span></span></button>'+
    '<button data-food="cup" aria-label="喝了一杯，记录白水 '+quickWaterMl+' 毫升"><span>喝了一杯</span><small>'+quickWaterMl+' mL</small></button></div>';
}
function mealDrinkLine(meal,data) {
  const total=mealDrinkTotal(data,meal);
  const quick=!data[meal] && !total && !mealRows(data,meal).length;
  return '<div class="meal-drink-line"><span>随餐饮品'+(total?" · "+total+" mL":"")+'</span>'+
    (quick?'<button type="button" data-with-water data-field="'+meal+'" aria-pressed="false">＋白水 250 mL</button>':"")+
    '<button type="button" data-food="meal-drink" data-field="'+meal+'">'+(quick?"其他":total?"查看记录":"补记饮品")+' ›</button></div>';
}
function mealDrinkEditor() {
  return '<div class="drink-reminder"><div class="drink-heading"><b data-meal-fluids></b><span data-fluids aria-live="polite"></span></div>'+
    '<div class="meal-cups"><button type="button" data-add-water aria-pressed="false">白水</button>'+
    ["美式","拿铁","茶","牛奶"].map(name=>'<button type="button" data-beverage="'+name+'" aria-pressed="false">'+name+'</button>').join("")+'</div>'+
    '<div class="food-grid drink-inputs"><label data-fluid-box hidden><span data-drink-label>饮品（mL）</span><input name="ml" type="number" inputmode="numeric" min="0" max="10000" placeholder="不计可留空"></label>'+
    '<label data-water-box hidden>另喝白水（mL）<input name="sideWater" type="number" inputmode="numeric" min="0" max="5000" placeholder="按实际填写"></label></div>'+
    '<p data-tip></p></div>';
}
function quickWater(day) {
  const key="water_"+crypto.randomUUID();
  const rec=ensure(day);
  rec[key]=quickWaterMl; save();
  if(!cloudMode && saveError) {delete rec[key];bookNotice="未能保存饮水记录，请检查设备空间。";}
  renderBook(true);
}
function editWater(day) {
  const {total,goal,cups,drinks}=fluidState(day);
  const log=drinks.map(row=>'<div class="food-row"><span>'+esc(row.name)+'<small>'+esc(row.kind)+' · 随饮食记入</small></span><button type="button" data-drink="'+row.field+'">'+row.ml+' mL ›</button></div>').join("")+
    cups.map(([id,ml])=>{
      const suffix=id.slice(6), kind=mealNames[suffix] || get(day)["eat_"+suffix]?.kind;
      return '<div class="food-row"><span>'+esc(kind?kind+" · 随餐白水":"白水")+' · '+ml+' mL</span><button type="button" data-undo-water="'+id+'">撤销</button></div>';
    }).join("");
  const form=nutritionSheet("今天喝了多少",'<h3>'+fluidText(total,goal)+'</h3><p>咖啡、茶和牛奶按饮用量计入，随餐记过的不用再加一次。</p>'+
    '<label>再记一杯白水（mL）<input type="number" name="cup" min="1" max="5000" inputmode="numeric" placeholder="只改目标时留空"></label>'+
    '<div class="cup-options">'+[150,250,350,500].map(n=>'<button type="button" data-size="'+n+'">'+n+'</button>').join("")+'</div>'+
    '<label>我的每日目标（mL）<input type="number" name="goal" min="0" max="10000" inputmode="numeric" placeholder="留空只记录" value="'+(goal||"")+'"></label>'+
    '<div class="cup-options"><button type="button" data-goal="2000">设为 2 L</button><button type="button" data-goal="">只记录</button></div>'+
    '<p>目标从所选日期生效。饮水需求因人而异，天气热、出汗多时按需调整。若需限制饮水，请遵医嘱。</p>'+
    sheetSubmit("保存")+(log?'<h3>已记入</h3>'+log:""));
  for(const b of form.querySelectorAll("[data-size]")) b.onclick=()=>{form.elements.cup.value=b.dataset.size;};
  for(const b of form.querySelectorAll("[data-goal]")) b.onclick=()=>{form.elements.goal.value=b.dataset.goal;};
  for(const b of form.querySelectorAll("[data-undo-water]")) b.onclick=()=>sheetSave(form,day,d=>{delete d[b.dataset.undoWater];});
  for(const b of form.querySelectorAll("[data-drink]")) b.onclick=()=>{form.closest("dialog").close();editIntake(day,b.dataset.drink);};
  form.onsubmit=e=>{
    e.preventDefault();
    const cup=Number(form.elements.cup.value), target=Number(form.elements.goal.value);
    if(!cup && target===goal) {form.closest("dialog").close();return;}
    sheetSave(form,day,d=>{
      if(cup) d["water_"+crypto.randomUUID()]=cup;
      if(target!==goal) d.waterGoal=target;
    });
  };
}

function foodHint(items,kind,day,field,dish="") {
  const has=id=>dietFor(day)?.actions.includes(id);
  const names=items.map(t=>t.food.name);
  if(names.some(name=>["奶茶","可乐","橙汁"].includes(name))) return has("water")?"下次也可以试试无糖茶，今天这杯按实际喝的量记。":"饮料也算饮用量，糖和奶的热量按实际配方核对。";
  if(items.some(t=>t.alias==="咖啡")) return "咖啡暂按黑咖啡估算，加了奶可以改成拿铁。";
  if(items.some(t=>t.food.drink)) return "饮料按实际喝下的量记，核对一下杯量。";
  // Include earlier items in this meal, but exclude the row currently being edited.
  const earlier=intakes(day).filter(row=>row.kind===kind && row.field!==field);
  const foods=[...earlier.map(r=>r.name),...names,dish].join(" ");
  if(kind==="早餐" && has("egg") && !/蛋|奶|豆浆/.test(foods)) return "早餐可以配个水煮蛋，或来杯牛奶。";
  if(kind==="加餐" && has("fruit") && !/水果|苹果|梨|橙|桃|莓|蕉|葡萄|瓜/.test(foods)) return "想吃点水果的话，可以选一个苹果或一小碗草莓。";
  if(kind==="午餐" || kind==="晚餐" || kind==="第一餐" || kind==="第二餐") {
    const protein=/蛋|肉|鱼|虾|鸡|牛|豆腐|豆干|毛豆/.test(foods);
    if(!protein && has("beans")) return "可以加一份小葱拌豆腐。";
    if(!protein && has("fish")) return "这餐可以配清蒸鲈鱼或家常豆腐。";
    if(!protein && (has("lean")||has("pair"))) return "配些白灼虾或鸡肉，和主食一起吃。";
    if(!/蔬|菜|菠菜|西兰花|番茄|椒|沙拉|瓜|萝卜/.test(foods)) {
      if(has("leaf")) return "配一碟清炒菠菜怎么样？";
      if(has("color")) return "加点彩椒和西兰花，给这餐添些颜色。";
      if(has("greens")||has("pair")) return "可以配一碟香菇青菜。";
    }
    if(has("grain") && !/饭|米|面|麦|薯|杂粮|馒头/.test(foods)) return "主食可以试试杂粮饭。";
    if(has("steam") && /炸|煎/.test(foods)) return "下次也可以试试清蒸或白灼。";
    if(has("sauce")) return "酱汁可以单独放，按口味蘸取。";
    if(has("light")) return "可以用姜葱提味。";
    if(has("walk") && !get(day)[kind==="晚餐" || kind==="第二餐" ? "dinnerWalk":"lunchWalk"]) return "饭后有空，出门散个步吧。";
  }
  return has("water")?"口渴时可以配杯白水或无糖茶。":"";
}

// Keep the dish and its modifiers intact. Reference foods can share a calorie
// estimate (e.g. 三明治 and 汉堡), but must not share a person's saved portions.
function foodMemory(day) {
  const days=db.days, dishes=new Map();
  const portions=/(?:\d+(?:\.\d+)?|[一二两三四五六七八九十半]+)\s*(?:公斤|千克|毫升|公升|kg|ml|克|升|斤|g|l|份|碗|个|只|颗|枚|粒|块|根|片|条|杯|罐|瓶|盒|勺|把|袋|盘|串|支|张)/ig;
  const normalize=name=>name.normalize("NFKC").replace(/\s+/g,"").toLowerCase();
  for(const date of Object.keys(days).filter(key=>key<=day).sort().reverse()) {
    for(const row of intakes(date).reverse()) {
      if(typeof row.name!=="string" || row.name.length>100 || row.name===row.kind) continue;
      if(row.kcal!==null && !(Number.isInteger(row.kcal) && row.kcal>=0 && row.kcal<=20000)) continue;
      if(row.ml!=null && !(Number.isInteger(row.ml) && row.ml>=0 && row.ml<=10000)) continue;
      const name=row.name.normalize("NFKC").replace(portions,"").trim();
      const key=normalize(name);
      if(!key) continue;
      if(!dishes.has(key)) dishes.set(key,{name,last:row,byKind:new Map(),counts:new Map()});
      const {byKind,counts}=dishes.get(key);
      if(!byKind.has(row.kind)) byKind.set(row.kind,row);
      counts.set(row.kind,(counts.get(row.kind)||0)+1);
    }
  }
  function favorites(kind) {
    if(db.days!==days) return [];
    return [...dishes.values()].filter(d=>d.counts.get(kind)>=2)
      .sort((a,b)=>b.counts.get(kind)-a.counts.get(kind)).slice(0,3).map(d=>d.name);
  }
  function match(input,kind) {
    if(db.days!==days) return;
    // Only strip portions from history. A quantity in a new entry takes precedence.
    const dish=dishes.get(normalize(input));
    return dish?.byKind.get(kind) || dish?.last;
  }
  function photoFavorite(input,kind) {
    // A generic photo prediction can suggest a familiar variant. Never replace
    // a typed name, or turn one ingredient into a whole meal automatically.
    const key=normalize(input);
    if(key.length<2 || match(input)) return;
    return favorites(kind).find(name=>normalize(name).endsWith(key) &&
      !/[、,，+＋和与配&/；;]/.test(name) && !/\s/.test(name));
  }
  return {favorites,match,photoFavorite};
}

// Updates are previews until the intake form is submitted. An explicit calorie
// correction is sticky until the user chooses to use the reference again.
function attachFoodGuide(form, day, row, regular, locked, linked, targetField, updateButton) {
  const f=form.elements, status=form.querySelector("[data-estimate]");
  const panel=form.querySelector("[data-reference]");
  const memory=foodMemory(day);
  const reuse=document.createElement("button");
  reuse.type="button";
  reuse.className="food-memory";
  reuse.hidden=true;
  panel.before(reuse);
  let recalled=null;
  const fluid=fluidState(day), data=get(day);
  const originalKind=f.kind.value;
  let manual=locked, manualMl=false, manualKind=!!linked;
  let result={items:[],unknown:[]}, selectedIndex=0;
  const ml=f.ml, water=f.sideWater, box=form.querySelector("[data-fluid-box]");
  const waterBox=form.querySelector("[data-water-box]");
  const waterButton=form.querySelector("[data-add-water]");
  const beverageButtons=form.querySelectorAll("[data-beverage]");
  const drinkSummary=form.querySelector(".draft-drink summary");
  let waterField="", waterChosen=false;
  const savedExplicitWater=row.name && foodGuide.parse(row.name).items.some(t=>t.food.name==="白水");
  function offerMemory() {
    reuse.hidden=true;
    if(locked || manual || manualMl || recalled) return;
    const name=f.dish.value.trim();
    const favorite=f.dish.dataset.auto==="yes" && memory.photoFavorite(name,f.kind.value);
    const query=favorite || name || (form.querySelector(".food-actions") && !row.showDrink ? memory.favorites(f.kind.value)[0] : "");
    if(!query) return;
    const previous=memory.match(query,f.kind.value);
    if(!previous) return;
    const energy=regular ? null : previous.kcal;
    if(previous.name===name && (!previous.ml || previous.ml===Number(ml.value)) &&
       (energy===null || String(energy)===f.kcal.value)) return;
    const details=[previous.name];
    if(previous.ml && !/(?:mL|毫升|公升|升)/i.test(previous.name)) details.push(previous.ml+" mL");
    if(energy!==null) details.push(energy+" 千卡");
    const label=document.createElement("span");
    label.textContent=(name && !favorite?"上次 · ":"常吃 · ")+details.join(" · ");
    reuse.replaceChildren(label,"沿用");
    reuse.hidden=false;
    reuse.onclick=()=>{
      if(memory.match(query,f.kind.value)!==previous || reuse.hidden) return;
      f.dish.value=previous.name;
      // Treat the choice like typing, including cancellation of late photo predictions.
      f.dish.dispatchEvent(new Event("input",{bubbles:true}));
      recalled=previous;
      if(previous.ml) {
        ml.value=previous.ml;
        const drinks=result.items.filter(item=>item.food.drink);
        if(drinks.length===1) drinks[0].amount=previous.ml;
      }
      present();
    };
  }
  function syncWaterField() {
    const field=targetField();
    if(field===waterField) return;
    waterField=field;
    const saved=data[mealWaterKey(field)]||0;
    if(!waterChosen) water.value=(row.draft?.water ?? (saved || mealWaterDraft(day,field.slice(4)))) || "";
    waterBox.hidden=!water.value;
  }
  f.kind.addEventListener("change",()=>{manualKind=true;refreshFluid();offerMemory();});
  function refreshFluid() {
    syncWaterField();
    updateButton();
    const drinks=result.items.filter(item=>item.food.drink);
    const hasWater=drinks.some(item=>item.food.name==="白水");
    const added=Number(ml.value)+Number(water.value);
    if(drinkSummary) drinkSummary.textContent=added?"随餐饮品 · "+added+" mL":"随餐饮品";
    const projected=fluid.total-mealFluid(data,waterField)+added;
    box.hidden=!(drinks.length || ml.value || manualMl || f.kind.value==="饮料");
    form.querySelector("[data-drink-label]").textContent=(drinks.length===1?drinks[0].alias:"饮品合计")+"（mL）";
    form.querySelector("[data-meal-fluids]").textContent=added?"本次 "+added+" mL":"喝了什么？";
    form.querySelector("[data-fluids]").textContent="今日 "+fluidText(projected,fluid.goal);
    waterButton.setAttribute("aria-pressed",hasWater || !waterBox.hidden);
    waterButton.textContent=hasWater && waterBox.hidden?"白水 ✓":"白水";
    for(const b of beverageButtons) {
      const food=foodGuide.foods.get(b.dataset.beverage);
      const matched=drinks.some(t=>t.food===food);
      b.setAttribute("aria-pressed",matched);
    }
    form.querySelector("[data-tip]").textContent=manual && !regular && drinks.length && f.kcal.value!=="" ?
      "保留了手填的整餐热量，请确认已算上饮品。" : foodHint(result.items,f.kind.value,day,waterField,f.dish.value);
  }
  waterButton.onclick=()=>{
    if(waterBox.hidden && result.items.some(t=>t.food.name==="白水")) {ml.focus();return;}
    waterChosen=true;
    waterBox.hidden=!waterBox.hidden;
    water.value=waterBox.hidden?"":250;
    refreshFluid();
  };
  water.oninput=()=>{waterChosen=true;refreshFluid();};
  for(const b of beverageButtons) b.onclick=()=>{
    const name=b.dataset.beverage, food=foodGuide.foods.get(name);
    const match=result.items.find(t=>t.food===food);
    if(match) {
      const parts=f.dish.value.split("、");
      if(parts.includes(name)) {
        parts.splice(parts.indexOf(name),1);
        f.dish.value=parts.join("、");
      } else {ml.focus();return;}
    } else {
      const value=[f.dish.value.trim(),name].filter(Boolean).join("、");
      if(value.length>100) {status.textContent="名称太长，请先精简餐食描述。";return;}
      f.dish.value=value;
    }
    manualMl=false;
    f.dish.dispatchEvent(new Event("input",{bubbles:true}));
  };
  function showAmount(index) {
    selectedIndex=index;
    const item=result.items[index];
    const editor=form.querySelector("[data-portion]");
    editor.hidden=!item;
    if(!item) {f.grams.value="";return;}
    form.querySelector("[data-unit]").textContent=item.alias+"（"+(item.food.drink?"mL":"克")+"）";
    f.grams.value=Number(item.amount.toFixed(1));
    form.querySelectorAll("[data-factor]").forEach(b=>{
      b.onclick=()=>{f.grams.value=Math.max(1,Math.round(foodGuide.portion(item.food)*Number(b.dataset.factor)));f.grams.oninput();};
    });
  }
  function describe(items) {
    return items.map(x=>x.alias+Number(x.amount.toFixed(1))+(x.food.drink?"mL":"克")).join("、");
  }
  function present() {
    const {items,unknown}=result;
    const {kcal}=foodGuide.sum(items);
    const usable=items.length && !unknown.length && kcal<=20000;
    if(!regular && !manual) f.kcal.value=recalled?.kcal??(usable?kcal:"");
    offerMemory();
    if(!regular) {
      const message=unknown.length?"有食物未匹配，已认出部分不计作整餐。":kcal>20000?"请核对份量。":"";
      panel.hidden=!f.dish.value.trim() || (!items.length && recalled?.kcal!=null);
      panel.innerHTML=(items.length?'<div class="guide-title"><b>'+(unknown.length?"小计":"参考")+'约 '+kcal+' 千卡</b>'+
        ((manual || recalled) && usable && (f.kcal.value==="" || Number(f.kcal.value)!==kcal)?'<button type="button" data-use>采用参考值</button>':'<small>点食物改份量</small>')+'</div>'+
        items.map((t,i)=>'<button type="button" class="guide-item" data-food-index="'+i+'"><span>'+esc(t.alias)+' · '+Number(t.amount.toFixed(1))+(t.food.drink?" mL":" 克")+'</span><span>约 '+foodGuide.sum([t]).kcal+' 千卡 ›</span></button>').join(""):"")+
        (message?'<p>'+(items.length?message:"还没认出，可试试「米饭150克、鸡蛋1个」。")+'</p>':"");
      for(const b of panel.querySelectorAll("[data-food-index]")) b.onclick=()=>{
        const i=Number(b.dataset.foodIndex);
        const open=!form.querySelector("[data-portion]").hidden && selectedIndex===i;
        showAmount(open?-1:i);
      };
      const use=panel.querySelector("[data-use]");
      if(use) use.onclick=()=>{manual=false;recalled=null;present();};
    }
    refreshFluid();
  }
  function read(initial=false) {
    recalled=null;
    const previousDrinks=result.items.filter(t=>t.food.drink);
    result=foodGuide.parse(f.dish.value);
    const {items,unknown}=result;
    if(manualMl && previousDrinks.length) {
      const current=items.filter(t=>t.food.drink);
      if(current.length!==previousDrinks.length || current.some((t,i)=>t.food!==previousDrinks[i].food || t.amount!==previousDrinks[i].amount)) manualMl=false;
    }
    const {ml:total,kcal}=foodGuide.sum(items);
    if(initial && locked && items.length && !unknown.length && row.kcal===kcal) manual=false;
    if(!manualMl) ml.value=initial && locked ? (row.ml??"") : total || "";
    if(!manualKind && !initial) {
      const drinkOnly=items.length && !unknown.length && items.every(t=>t.food.drink);
      f.kind.value=drinkOnly?"饮料":originalKind;
      f.kind.onchange();
    }
    syncWaterField();
    // A typed glass of water replaces a tentative quick selection.
    if(!initial && items.some(t=>t.food.name==="白水") && !savedExplicitWater) {
      water.value="";waterBox.hidden=true;waterChosen=true;
    }
    showAmount(-1);
    present();
  }
  function rewriteAmount() {
    if(!result.unknown.length) {
      const name=describe(result.items);
      if(name.length<=100) f.dish.value=name;
    }
  }
  f.grams.oninput=()=>{
    const item=result.items[selectedIndex];
    if(!item || !f.grams.value || !f.grams.validity.valid) return;
    recalled=null;
    item.amount=Number(f.grams.value);
    rewriteAmount();
    if(item.food.drink) {ml.value=foodGuide.sum(result.items).ml;manualMl=false;}
    present();
  };
  f.kcal.oninput=()=>{manual=true;recalled=null;present();};
  ml.oninput=()=>{
    recalled=null;
    manualMl=true;
    const drinks=result.items.filter(t=>t.food.drink);
    if(drinks.length===1 && Number(ml.value)>0 && ml.validity.valid) {
      drinks[0].amount=Number(ml.value);
      rewriteAmount();
      if(!form.querySelector("[data-portion]").hidden && result.items[selectedIndex]===drinks[0]) f.grams.value=ml.value;
    }
    present();
  };
  read(true);
  return {
    read,
    favorites:()=>memory.favorites(f.kind.value),
    select(name) {
      f.dish.value=name;
      manual=false;manualMl=false;
      read();
    },
    clear() {
      if(!manual) f.kcal.value="";
      if(!manualMl) ml.value="";
      read();
      status.textContent="";
    }
  };
}
