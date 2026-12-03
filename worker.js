import { DurableObject } from 'cloudflare:workers';
import { games, makeRound, count, compare, handResult, throwRps } from './client/rules.js';
import { gameAuth, gameUser } from './auth.js';
import { lossFee, recordOutcome } from './run-rules.js';

const game='all-ways-luck';
const keys=Object.keys(games);
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}});
const INPUT_GRACE_MS=1200;
const startRound=(name,now,deadline)=>({name,hand:makeRound(name),deadline:deadline??now+15000});
const randomGame=()=>keys[Math.floor(Math.random()*keys.length)];
const points=hand=>count(hand.map(card=>card.rank));

export default {
 async fetch(request,env){
  const url=new URL(request.url);
  if(url.pathname.startsWith('/auth/'))return await gameAuth(request,env,game)??json({},404);
  if(url.pathname==='/api/health')return json({ok:true,game});
  if(!url.pathname.startsWith('/api/'))return env.ASSETS.fetch(request);
  const path=url.pathname.slice(5),read=['session','state'].includes(path);
  if(!read&&!['start','act','next','leave'].includes(path))return json({},404);
  if(request.method!==(read?'GET':'POST'))return json({},405);
  if(!read&&request.headers.get('Origin')!==url.origin)return json({},403);
  const user=await gameUser(request,env,game).catch(()=>null);
  if(path==='session')return json({username:user?.username??null});
  if(!user)return json({error:'Sign in with Balagan to start a run.'},401);
  const input=read?{}:await request.json().catch(()=>({}));
  const run=env.RUNS.get(env.RUNS.idFromName(user.id));
  return run.fetch('https://run/'+path,{method:'POST',body:JSON.stringify({uid:user.id,input})});
 }
};

export class Runs extends DurableObject {
 async wallet(path,data){
  return this.env.WALLET.fetch('https://wallet.internal/'+path,{method:'POST',body:JSON.stringify({game,...data})});
 }
 view(run){
  if(!run?.round)return json({run:null,now:Date.now()});
  const {round}=run,{name,hand,deadline}=round;
  let cards={};
  if(name==='blackjack')cards={player:hand.player,rival:round.outcome?hand.rival:[hand.rival[0],null]};
  if(name==='jester')cards={initial:hand.initial,swaps:hand.swaps,target:round.outcome?hand.target:null};
  if(round.outcome)cards={...hand,deck:undefined,choice:round.selected,revealed:true};
  else if(name==='chopsticks')cards={sticks:[null,null,null,null,null]};
  return json({now:Date.now(),run:{id:run.id,wins:run.wins,seq:run.seq,ended:run.ended,
   round:{name,hand:cards,deadline,outcome:round.outcome,caption:round.caption,advanceAt:round.advanceAt},
   charge:run.charge??0,failures:run.failures??0,rounds:run.rounds??run.wins,earned:Math.floor(run.wins/30)*10}});
 }
 queue(run,path,extra){run.pending.push({path,extra});}
 finish(run,outcome,caption,now){
  const round=run.round;
  round.outcome=outcome;round.caption=caption;
  if(outcome==='tie'){
   round.advanceAt=now+800;return;
  }
  const result=recordOutcome(run,outcome);
  if(outcome==='win'){
   round.advanceAt=now+(round.name==='jester'?3200:1400);
   if(run.wins===10)this.queue(run,'luck-settle',{charge:0});
   if(run.wins%30===0)this.queue(run,'luck-reward',{milestone:run.wins/30});
   return;
  }
  if(result.ended){
   run.ended=true;
   run.charge=lossFee(run.rounds);
   this.queue(run,'luck-settle',{charge:run.charge});
  }
 }
 advance(run,now){
  const r=run.round;
  if(run.ended||!r)return;
  // Results stay confirmed until the client acknowledges seeing them.
  // Network or rendering delays cannot consume the next round's clock.
  if(now>=run.round.deadline+INPUT_GRACE_MS&&!run.round.outcome){
   this.finish(run,'loss','Time ran out',now);run.seq++;
  }
 }
 apply(run,action,now){
  const r=run.round,{name,hand}=r;
  if(r.outcome||run.ended)return false;
  if(name==='blackjack'){
   if(action==='hit'){
    hand.player.push(hand.deck.pop());
    if(points(hand.player)>21)this.finish(run,'loss','You busted at '+points(hand.player),now);
   }else if(action==='stand'){
    while(points(hand.rival)<17)hand.rival.push(hand.deck.pop());
    this.finish(run,handResult(points(hand.player),points(hand.rival)),points(hand.player)+' to '+points(hand.rival),now);
   }else return false;
  }else if(name==='rps'&&['rock','paper','scissors'].includes(action)){
   r.selected=action;
   this.finish(run,throwRps(action,hand.rival),action+' vs. '+hand.rival,now);
  }else if(name==='dice'&&action==='roll'){
   this.finish(run,compare(hand.player,hand.rival),hand.player+' to '+hand.rival,now);
  }else if(name==='chopsticks'&&/^stick:[0-4]$/.test(action)){
   r.selected=Number(action.slice(-1));
   const yours=hand.sticks[r.selected];
   this.finish(run,compare(yours,hand.rival),'Stick '+yours+' vs. '+hand.rival,now);
  }else if(name==='jester'&&/^jester:[0-2]$/.test(action)){
   r.selected=Number(action.slice(-1));
   const yours=r.selected===hand.target;
   this.finish(run,yours?'loss':'win','Card '+(r.selected+1)+(yours?' was the Jester':' was safe')+' · Jester: card '+(hand.target+1),now);
  }else return false;
  return true;
 }
 async save(run){
  await this.ctx.storage.put('run',run);
  const r=run.round;
  const alarm=run.pending.length?Date.now()+100:run.ended||!r||r.outcome?null:r.deadline+INPUT_GRACE_MS;
  if(alarm!==null)await this.ctx.storage.setAlarm(Math.max(Date.now()+25,alarm));
  else await this.ctx.storage.deleteAlarm();
 }
 async settle(run){
  while(run.pending.length){
   const {path,extra}=run.pending[0];
   const result=await this.wallet(path,{userId:run.uid,runId:run.id,...extra}).catch(()=>null);
   if(!result?.ok)return false;
   run.pending.shift();
   await this.ctx.storage.put('run',run);
  }
  return true;
 }
 async fetch(request){
  const path=new URL(request.url).pathname.slice(1);
  const {uid,input}=await request.json();
  return this.ctx.blockConcurrencyWhile(async()=>{
   let run=await this.ctx.storage.get('run');
   const now=Date.now();
   if(run?.round)this.advance(run,now);
   if(path==='start'&&(!run?.round||run.ended&&input.previous===run.id)){
    if(run?.pending.length&&!(await this.settle(run)))return json({error:'The wallet is still settling the last run.'},503);
    if(!run||run.round){
     run={id:crypto.randomUUID(),uid,wins:0,failures:0,rounds:0,seq:0,pending:[],ended:false};
     await this.ctx.storage.put('run',run);
    }
    const held=await this.wallet('luck-hold',{userId:uid,runId:run.id}).catch(()=>null);
    if(held?.status===402)return json({error:'You need at least 15 Balagan tokens to start.'},402);
    if(!held?.ok)return json({error:'The Balagan wallet is unavailable.'},503);
    run.round=startRound(randomGame(),Date.now());
   }else if(run?.round&&!run.ended&&input.id===run.id&&input.seq===run.seq){
    if(path==='next'&&run.round.outcome&&now>=(run.round.advanceAt??0)){
     const name=run.round.outcome==='tie'?run.round.name:randomGame();
     run.round=startRound(name,now);run.seq++;
    }
    if(path==='leave'){
     if(!run.round.outcome||run.round.outcome==='tie')this.finish(run,'loss','Run ended',now);
     if(!run.ended){run.ended=true;run.charge=lossFee(run.rounds??run.wins);this.queue(run,'luck-settle',{charge:run.charge});}
     run.seq++;
    }
    if(path==='act'&&typeof input.action==='string'&&this.apply(run,input.action,now))run.seq++;
   }
   if(run?.round)await this.save(run);
   return this.view(run);
  });
 }
 async alarm(){
  await this.ctx.blockConcurrencyWhile(async()=>{
   const run=await this.ctx.storage.get('run');
   if(!run?.round)return;
   this.advance(run,Date.now());
   const settled=await this.settle(run);
   if(settled)await this.save(run);
   else {
    await this.ctx.storage.put('run',run);
    await this.ctx.storage.setAlarm(Date.now()+15000);
   }
  });
 }
}
