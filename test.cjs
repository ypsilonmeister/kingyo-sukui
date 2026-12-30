const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
const js=html.split('<script>')[1].split('</script>')[0];

// 画面にない id を参照していないか(偽の DOM は何でも返すので別に確かめる)
for(const [,id] of js.matchAll(/\$\('([A-Za-z0-9]+)'\)(?!\s*\+)/g))assert.ok(html.includes(`id="${id}"`),'missing id: '+id);

function boot(store={}){
  const elements={};const fake=()=>({textContent:'',innerHTML:'',style:{},classList:{toggle(){}},addEventListener(){},getContext(){}});
  const context=vm.createContext({document:{getElementById(id){return elements[id]??=fake()},hidden:false},window:{scrollTo(){}},performance:{now:()=>0},requestAnimationFrame(){},localStorage:{getItem:k=>store[k]??null,setItem:(k,v)=>{store[k]=String(v)},removeItem:k=>{delete store[k]}},console});
  vm.runInContext(js,context);
  return {run:s=>vm.runInContext(s,context),elements,store};
}
let game=boot();const run=s=>game.run(s),el=id=>game.elements[id];
const wait=sec=>{for(let i=0;i<Math.round(sec*10);i++)run('tick(.1)')};
const freshTank=()=>run('state.tank=[];state.year=1;state.total=0');
// healthy 匹の元気な子と weak 匹の弱った子を袋に入れて帰宅する
function bag(healthy,weak=0){run(`start();state.catch=state.fish.filter(f=>!f.weak).slice(0,${healthy});if(${weak}){const w=state.fish.find(f=>f.weak)||Object.assign(state.fish.find(f=>!state.catch.includes(f)),{weak:true});state.catch.push(w)}goHome()`)}
// S=小さな一杯 B=大きな一杯。gap 秒おきに注いで、すぐ放す
function mix(recipe,gap=2.4){[...recipe].forEach((c,i)=>{if(i)wait(gap);run(`mix(${c==='B'?36:16})`)});run('finish()');return saved()}
const saved=()=>Number(el('saved').textContent);
const weakSaved=()=>run('state.saved.some(f=>f.weak&&f.age===1)');

// 欲張るほど救えない(定員4、丁寧な水合わせ)
const curve=[1,2,3,4,5,6,7,8,9].map(n=>{freshTank();bag(n);return mix('SSSSSSS')});
assert.deepEqual(curve,[1,2,3,4,3,2,1,0,0]);
// 空きが2匹なら2匹が頂点
const curve2=[1,2,3,4,5].map(n=>{freshTank();run("state.tank=[1,2].map(i=>({id:i,color:'#e05e54',age:1,r:11,wiggle:i}))");bag(n);return mix('SSSSSSS')});
assert.deepEqual(curve2,[1,2,1,0,0]);

// 弱った子: 100%まで丁寧に混ぜると体力がもたない
freshTank();bag(3,1);assert.equal(mix('SSSSSSS'),3);assert.equal(weakSaved(),false);assert.match(el('resultText').textContent,/体力がもたなかった/);
// 大きな一杯を混ぜて手早く仕上げると全員救える
freshTank();bag(3,1);assert.equal(mix('BSSSS'),4);assert.equal(weakSaved(),true);
// 早めに放しても全員救える
freshTank();bag(3,1);assert.equal(mix('SSSSS'),4);assert.equal(weakSaved(),true);
// 大きな一杯を急いで重ねると元気な子まで傷む
freshTank();bag(3,1);assert.ok(mix('BBB',.6)<3);
// あふれたら弱った子から救えなくなる
freshTank();bag(4,1);mix('BSSSS');assert.equal(weakSaved(),false);
// 混ぜ始めるまで弱った子の体力は減らない
freshTank();bag(1,1);wait(5);assert.equal(run('state.vital'),100);run('mix(16)');wait(2);assert.ok(run('state.vital')<90);
// 人の手の遅れ(一杯ごとに0.5秒)があっても、大きな一杯なら弱った子まで救える
freshTank();bag(3,1);assert.equal(mix('BSSSS',2.9),4);freshTank();bag(3,1);mix('SSSSSSS',2.9);assert.equal(weakSaved(),false);
// 放置・持ち帰りなし
freshTank();bag(4);run('tick(45)');assert.equal(run('state.phase'),'result');assert.equal(saved(),0);
run('start();goHome()');assert.equal(run('state.phase'),'result');assert.equal(saved(),0);
run('start();tick(30)');assert.equal(run('state.phase'),'result');

// 持ち越し: 4匹救っても次の夏の空きは必ず1匹以上
game=boot();bag(4);assert.equal(mix('SSSSSSS'),4);assert.equal(run('state.tank.length'),3);assert.equal(run('free()'),1);assert.equal(run('state.year'),2);assert.match(el('resultText').textContent,/広い池/);
// 再読み込みしても残る
game=boot(game.store);assert.equal(run('state.tank.length'),3);assert.equal(run('state.year'),2);assert.equal(run('state.total'),4);
// 欲張った翌年は1匹しか入らない
bag(1);assert.equal(mix('SSSSSSS'),1);
// 何も持ち帰らない夏が続けば水槽は空く
for(let i=0;i<3;i++)run('start();goHome()');assert.equal(run('free()'),4);
// 最初からやり直すは2回押し
bag(2);mix('SSSSSSS');run("show('intro')");el('reset').onclick();assert.ok(run('state.year')>1);el('reset').onclick();assert.equal(run('state.year'),1);assert.equal(run('state.total'),0);assert.equal(run('free()'),4);assert.equal(game.store['kingyo-save'],undefined);
// 壊れた保存データでも起動する
game=boot({'kingyo-save':'{broken'});assert.equal(run('free()'),4);
game=boot({'kingyo-save':JSON.stringify({year:'x',tank:[null,1,{}, ...Array(9).fill({color:'#e05e54',age:1})]})});assert.equal(run('free()'),1);

// 掬う操作: 真上に落とすと逃げる
game=boot();
const place=(x,y,weak=false)=>run(`start();state.fish=[fish(0,${x},${y},${weak})];state.fish[0].a=0;state.fish[0].speed=${weak?7:20};state.fish[0].wiggle=0`);
place(200,200);run('begin({x:200,y:200},1)');wait(.5);run('scoop()');assert.equal(run('state.catch.length'),0,'真上の元気な子は逃げる');
// 押してすぐ離しても掬えない
place(200,200,true);run('begin({x:200,y:200},1);scoop()');assert.equal(run('state.catch.length'),0);assert.ok(run('state.paper')<100);
// 弱った子は逃げないので、少し待てば掬える
place(200,200,true);run('begin({x:200,y:200},1)');wait(.5);run('scoop()');assert.equal(run('state.catch.length'),1);
// 離れて入れて、泳いできた子は掬える
place(148,200);run('state.fish[0].speed=30;begin({x:200,y:200},1)');wait(1.5);run('scoop()');assert.equal(run('state.catch.length'),1,'待てば寄ってくる');
// ポイの破れと予備、重ね注ぎの防止
run('start();state.paper=3;begin({x:100,y:100},1);tick(1)');assert.equal(run('state.paper'),0);assert.equal(run('state.pointer'),null);el('newPoi').onclick();assert.equal(run('state.paper'),100);assert.equal(run('state.spare'),0);el('newPoi').onclick();assert.equal(run('state.spare'),0);
freshTank();bag(1);run('mix(16);mix(16)');assert.equal(run('state.adapt'),16);
run('start()');assert.equal(run('state.catch.length'),0);assert.equal(run('state.paper'),100);assert.equal(run('state.spare'),1);

console.log('ok: 欲張りの曲線 4匹空き='+curve.join(',')+' / 2匹空き='+curve2.join(','));

// v0.3: 個性ごとの最短救助の違い、酸素込みの共通判定、記録の持ち越し
function chooseProfile(i,healthy,weak=1){game=boot();run('state.year='+(i+1));bag(healthy,weak);assert.equal(run('state.profile'),i);}
const recipes=[];
for(let len=1;len<=7;len++)for(let bits=0;bits<2**len;bits++)recipes.push(Array.from({length:len},(_,i)=>bits&(1<<i)?'B':'S').join(''));
const report=[];
for(let i=0;i<3;i++){
  const wins=[];
  for(const recipe of recipes){chooseProfile(i,0);if(mix(recipe)===1)wins.push(recipe);}
  assert.ok(wins.length);
  assert.ok(!wins.some(r=>r.length===1));
  const min=Math.min(...wins.map(r=>r.length));
  const fast=wins.filter(r=>r.length===min);
  // 元気な3匹も一緒に救えるレシピが存在する。
  const full=[];
  for(const recipe of wins){chooseProfile(i,3);if(mix(recipe,2.9)===4)full.push(recipe);}
  assert.ok(full.length,'mixed rescue possible for profile '+i);
  report.push({profile:i,fast,full:full.slice(0,5)});
}
assert.equal(new Set(report.map(x=>String(x.fast))).size,3);
console.log('profiles',JSON.stringify(report));
// 酸素不足で旧UIなら緑だった状態。新UIと実判定は一致。
chooseProfile(0,3);wait(32);run('mix(16)');assert.equal(run('rescuePlan().weakReady'),false);
assert.match(el('releasePrediction').textContent,/弱った子は水合わせ不足/);assert.equal(el('vital').className,'danger');
let predicted=run('rescuePlan().rescued.length');run('finish()');assert.equal(saved(),predicted);
chooseProfile(0,3);for(const a of [36,16,16,16,16]){run('mix('+a+')');if(run('state.adapt')<100)wait(2.9);}
assert.equal(run('rescuePlan().rescued.length'),4);assert.match(el('releasePrediction').textContent,/4 \/ 4/);assert.equal(el('vital').className,'');run('finish()');assert.equal(saved(),4);assert.equal(run('state.types.length'),1);assert.equal(run('state.types[0]'),0);
game=boot(game.store);assert.equal(run('state.types.length'),1);assert.equal(run('state.types[0]'),0);
game=boot({'kingyo-save': JSON.stringify({year:4,total:9,tank:[{color:'#e05e54',age:1}],types:[0,0,1,8,'2',null]})});assert.deepEqual(Array.from(run('state.types')),[0,1]);assert.equal(run('state.total'),9);
console.log('v0.3 profiles, oxygen/marker, prediction, persistence passed');
// 水合わせ量の条件を満たしても、酸素損失で白線が上がる（旧表示が誤って緑になる条件）。
chooseProfile(0,3);wait(34);run('mix(36)');wait(2.4);run('mix(16)');
assert.ok(run('state.adapt>=profile().min&&state.vital>100-state.adapt'));
assert.ok(run('state.vital<=rescuePlan().weakNeed&&state.ox<28'));
assert.equal(el('vital').className,'danger');
assert.match(el('releasePrediction').textContent,/弱った子は体力不足/);
const before=run('rescuePlan().rescued.length');run('finish()');assert.equal(saved(),before);
console.log('oxygen-only white-line regression passed');
