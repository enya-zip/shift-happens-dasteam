import test from 'node:test';
import assert from 'node:assert/strict';
import { meta, setup, validateAction, applyAction, isGameOver, viewFor } from '../src/logic.js';
const act=(s,a,p='tester')=>applyAction(s,p,a);
const start=(level=1,id='tester')=>applyAction(setup([id]),id,{type:'start',level});
const tick=s=>applyAction(s,'@shift-clock',{type:'tick'});
test('one player, isolated state, private owner and deterministic setup',()=>{
 assert.equal(meta.minPlayers,1); assert.equal(meta.maxPlayers,1);
 const a=setup(['tester']),b=setup(['tester']); a.crew[0].job=99; assert.equal(b.crew[0].job,null);
 assert.deepEqual(setup(['tester']),setup(['tester']));
 assert.equal(viewFor(b,'outsider').canAct,false); assert.equal('seed' in viewFor(b,'tester'),false);
});
test('reject wrong trades, busy workers, forged ticks and bad input without mutation',()=>{
 let s=start(); const before=JSON.stringify(s);
 for(const a of [null,[],{}, {type:'start',level:99},{type:'assign',worker:1,job:1},{type:'assign',worker:-1,job:1},{type:'assign',worker:0,job:999},{type:'tick'}]) assert.equal(validateAction(s,'tester',a).ok,false);
 assert.equal(validateAction(s,'outsider',{type:'pause'}).ok,false);
 assert.equal(JSON.stringify(s),before);
 s=act(s,{type:'assign',worker:0,job:1}); assert.equal(s.crew[0].job,1);
 assert.equal(validateAction(s,'tester',{type:'assign',worker:0,job:1}).ok,false);
});
test('assigning is immutable, work completes and releases the worker',()=>{
 const s=start(), snapshot=JSON.stringify(s); let n=act(s,{type:'assign',worker:0,job:1});
 assert.equal(JSON.stringify(s),snapshot);
 for(let i=0;i<12;i++) n=tick(n);
 assert.equal(n.completed,1); assert.equal(n.crew[0].job,null); assert.ok(n.score>=100);
 assert.equal(n.jobs.some(j=>j.id===1),false);
});
test('backup picks a waiting job once and never steals an occupied job',()=>{
 let s=start(); s=act(s,{type:'assign',worker:0,job:1}); s=act(s,{type:'backup'});
 assert.equal(s.backupUsed,true); assert.equal(s.jobs.find(j=>j.id===1).worker,0);
 assert.equal(s.jobs.filter(j=>j.worker===4).length,1);
 assert.equal(validateAction(s,'tester',{type:'backup'}).ok,false);
});
test('pause freezes the simulation, resume permits clock, abandoned game ends',()=>{
 let s=act(start(),{type:'pause'}); const n=s.tick; s=tick(s); assert.equal(s.tick,n);
 s=act(s,{type:'resume'}); assert.equal(tick(s).tick,n+1);
 s=start(); for(let i=0;i<180&&!isGameOver(s).over;i++)s=tick(s);
 assert.equal(isGameOver(s).over,true); assert.equal(isGameOver(s).success,false); assert.ok(s.misses>=5||s.tick===180);
});
test('six levels can be won using a limited one-dispatch-per-second strategy',()=>{
 const metrics=[];
 for(let level=1;level<=6;level++){
 let wins=0;
 for(let seed=0;seed<30;seed++){
 const id='balance-'+seed; let s=start(level,id);
 for(let t=0;t<180&&!isGameOver(s).over;t++){
   if(t%2===0){
    const jobs=s.jobs.filter(j=>j.worker===null).sort((a,b)=>a.deadline-b.deadline);
    const j=jobs.find(j=>s.crew.some(w=>w.role===j.role&&w.job===null));
    if(j){const w=s.crew.find(w=>w.role===j.role&&w.job===null);s=act(s,{type:'assign',worker:w.id,job:j.id},id);}
    else if(!s.backupUsed&&jobs.some(j=>j.deadline-s.tick<9))s=act(s,{type:'backup'},id);
   }
   s=tick(s);
 }
 if(isGameOver(s).success)wins++;
 assert.doesNotThrow(()=>JSON.parse(JSON.stringify(s)));
 }
 metrics.push({level,wins,outOf:30}); assert.ok(wins>=28,'level '+level+' has only '+wins+'/30 wins with the baseline strategy');
 }
 console.log('Balance:',JSON.stringify(metrics));
});
