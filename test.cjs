const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const js=fs.readFileSync(__dirname+'/index.html','utf8').split('<script>')[1].split('</script>')[0];
const elements={};const fake=()=>({textContent:'',innerHTML:'',style:{},classList:{toggle(){}},addEventListener(){},getContext(){}});
let clock=0;const context=vm.createContext({document:{getElementById(id){return elements[id]??=fake()},hidden:false},window:{scrollTo(){}},performance:{now:()=>clock},requestAnimationFrame(){},localStorage:{getItem(){return null},setItem(){}},console});
vm.runInContext(js,context);const run=s=>vm.runInContext(s,context);
function catchN(n){run('start()');for(let i=0;i<n;i++){run('state.paper=100; state.fish.forEach((f,i)=>{f.x=i?350:100;f.y=i?300:100});begin({x:100,y:100},1);scoop()')}}
function careful(){run('goHome(); for(let i=0;i<7;i++){mix(16);tick(2.5)};finish()')}
catchN(4);assert.equal(run('state.catch.length'),4);careful();assert.equal(run('state.saved.length'),4);
catchN(8);careful();assert.ok(run('state.saved.length')<4);
catchN(4);run('goHome(); mix(36);tick(.6);mix(36);tick(.6);mix(36);finish()');assert.ok(run('state.saved.length')<4);
catchN(4);run('goHome();tick(45)');assert.equal(run('state.phase'),'result');assert.ok(run('state.saved.length')<4);
run('start();goHome()');assert.equal(run('state.phase'),'result');assert.equal(run('state.saved.length'),0);
run('start();state.paper=3;begin({x:100,y:100},1);tick(1)');assert.equal(run('state.paper'),0);assert.equal(run('state.pointer'),null);elements.newPoi.onclick();assert.equal(run('state.paper'),100);assert.equal(run('state.spare'),0);elements.newPoi.onclick();assert.equal(run('state.spare'),0);
run('start();tick(30)');assert.equal(run('state.phase'),'result');
run('start();state.catch.push(state.fish[0]);goHome();mix(16);mix(16)');assert.equal(run('state.adapt'),16);assert.equal(run('state.phase'),'transfer');
run('start()');assert.equal(run('state.catch.length'),0);assert.equal(run('state.paper'),100);assert.equal(run('state.spare'),1);
console.log('9 scenarios passed: 4/4 careful, overloaded, rushed, expiry, zero, paper break+replacement, festival expiry, duplicate cup guard, reset');
