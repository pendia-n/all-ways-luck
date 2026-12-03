import { games, cardRank, count } from './rules.js';
import { Table } from './table.js';

const node=id=>document.getElementById(id);
const label=(element,key)=>{element.dataset.l10n=key;element.textContent=window.balaganText?.(key)??key;};
const scene=node('scene'),menu=node('menu'),hud=node('hud'),labels=node('prop-labels'),status=node('status');
const hint=node('hint'),streakLabel=node('streak'),time=node('timer'),retry=node('retry');
let mode='menu',game='',run=null,seen=-1,previous=performance.now(),offset=0,labelsKey='',intro=null,waiting=false,signed=false;
let resultShownAt=0;
let table;
try{table=new Table(scene,act);}catch{node('start').disabled=true;hint.textContent='This browser could not start 3D.';}
const letter=index=>Number(index)+1;
const playLabels={
  blackjack:[['hit','Draw card'],['stand','Stand']],
  rps:[['rock','Rock'],['paper','Paper'],['scissors','Scissors']],
  dice:[['roll','Roll']],
  chopsticks:Array.from({length:5},(_,i)=>['stick:'+i,'']),
  jester:Array.from({length:3},(_,i)=>['jester:'+i,'']),
};

function renderProps(){
  const set=mode==='play'?playLabels[game]:[];
  const key=set.map(([id])=>id).join(',');
  if(key!==labelsKey){
    labels.replaceChildren();
    for(const [index,[id,text]] of set.entries()){
      const button=document.createElement('button');
      button.type='button';
      button.className='prop';
      button.dataset.prop=id;
      button.setAttribute('aria-label',text||((game==='jester'?'Draw card ':'Pull stick ')+letter(index)));
      const number=document.createElement('i');
      number.textContent=letter(index);
      button.append(number,text||'');
      button.addEventListener('click',()=>act(id));
      labels.append(button);
    }
    labelsKey=key;
  }
  labels.classList.toggle('choice-bar',game==='rps' && mode==='play');
  for(const button of labels.children){
    if(game==='rps'){button.hidden=false;continue;}
    const point=table.position(button.dataset.prop);
    button.hidden=!point;
    if(point){button.style.left=100*point.x+'%';button.style.top=100*point.y+'%';}
  }
}


async function request(path,payload){
 const response=await fetch('/api/'+path,payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:undefined);
 const data=await response.json();
 if(!response.ok)throw new Error(data.error??'Could not reach the table.');
 return data;
}
function note(message){status.textContent=message;status.hidden=!message;}
const translated=key=>window.balaganText?.(key)??key;
function menuView(){
 mode='menu';menu.hidden=false;hud.hidden=true;labels.hidden=true;retry.hidden=true;node('back').hidden=true;
 node('hand-readout').hidden=true;
 table?.diceCup();table?.props.clear();
}
function readHand(hand){
 const suits=['♠','♥','♣','♦'];
 const name=hand.player.map(card=>cardRank(card.rank)+suits[card.suit]).join('  ');
 node('hand-readout').textContent=name+' · '+count(hand.player.map(card=>card.rank));
}
function receive(data){
 offset=data.now-Date.now();
 if(!data.run)return;
 const old=run,newRun=old?.id!==data.run.id;
 if(!newRun&&data.run.seq<old.seq)return;
 run=data.run;
 if(seen===run.seq&&!newRun&&mode!=='menu')return;
 seen=run.seq;
 const oldGame=game,r=run.round;
 game=r.name;
 menu.hidden=true;hud.hidden=false;labels.hidden=false;node('back').hidden=run.ended;
 node('round-name').textContent=games[game].name;
 hint.textContent=games[game].hint;
 streakLabel.textContent=run.wins+' won · '+run.earned+' tokens earned';
 const failures=Math.max(0,Math.min(3,Number(run.failures)||0));
 node('failure-count').textContent=failures+'/3';
 node('losses').setAttribute('aria-valuenow',String(failures));
 node('hand-readout').hidden=game!=='blackjack';
 if(game==='blackjack')readHand(r.hand);
 const ending=Boolean(r.outcome);
 mode=ending?'result':'play';
 if(ending)resultShownAt=performance.now();
 const state=r.hand;
 if(game==='blackjack')table.blackjack(state,ending?'stand':oldGame===game&&!newRun&&old?.round.hand.player?.length<state.player.length?'hit':undefined);
 else if(game==='rps')table.rps(state.choice?state:{});
 else if(game==='chopsticks')table.sticks(Number.isInteger(state.choice)?state:{sticks:[0,0,0,0,0]});
 else if(game==='dice'){
  if(ending&&r.caption!=='Time ran out')table.roll(state,0,()=>{});
  else table.diceCup();
 }else table.jester(state);
 if(ending){
  const heading=run.ended?(run.failures>=3?'Three losses. Run over.':'Run ended'):r.outcome==='win'?'You win':r.outcome==='tie'?'Tie':'Loss '+run.failures+' of 3. Your run continues.';
  note(translated(heading)+' · '+r.caption+(run.ended&&run.charge?' · '+run.charge+' tokens lost':''));
 }else note('');
 retry.hidden=!run.ended;
 renderProps();
}
async function operation(path,body){
 if(waiting)return;
 waiting=true;
 try{receive(await request(path,body));}
 catch(error){note(error.message);}
 finally{waiting=false;for(const choice of labels.children)choice.removeAttribute('aria-pressed');}
}
async function begin(){
 if(!table)return;
 if(!signed){location.href='/auth/start';return;}
 await operation('start',{previous:run?.id});
}
function act(action){
 if(mode!=='play'||waiting||Date.now()+offset>=run.round.deadline+600||!playLabels[game].some(([id])=>id===action))return;
 const choice=labels.querySelector('[data-prop="'+action+'"]');
 if(choice)choice.setAttribute('aria-pressed','true');
 note((choice?.getAttribute('aria-label')||action)+' · Submitting…');
 void operation('act',{id:run.id,seq:run.seq,action});
}
node('start').addEventListener('click',begin);
retry.addEventListener('click',begin);
node('back').addEventListener('click',()=>{
 if(run&&!run.ended&&confirm(window.balaganText?.('End this run? An early loss can cost tokens.')??'End this run? An early loss can cost tokens.'))void operation('leave',{id:run.id,seq:run.seq});
});
window.addEventListener('keydown',event=>{
 if(mode!=='play'||!/^[1-5]$/.test(event.key)||event.repeat)return;
 const choice=playLabels[game][Number(event.key)-1];
 if(choice){event.preventDefault();act(choice[0]);}
});
function tick(now){
 const dt=Math.min(.06,(now-previous)/1000);previous=now;
 if(run&&!run.ended&&mode!=='menu'){
  const ms=Date.now()+offset;
  const remain=Math.min(15,Math.max(0,(run.round.deadline-ms)/1000));
  time.querySelector('strong').textContent=Math.ceil(remain);
  time.querySelector('progress').value=remain;
  time.classList.toggle('low',remain<=4);
  if(run.round.outcome&&now-resultShownAt>=(game==='jester'?3200:1600)){
   if(now>lastRefresh+500){lastRefresh=now;void operation('next',{id:run.id,seq:run.seq});}
  }else if(!run.round.outcome&&remain<=0){
   if(now>lastRefresh+500){lastRefresh=now;void operation('state');}
  }
 }
 table.frame(dt);
 if(mode==='play')renderProps();
 requestAnimationFrame(tick);
}
let lastRefresh=0;
if(table){
 menuView();
 requestAnimationFrame(tick);
 request('session').then(async session=>{
  signed=Boolean(session.username);
  if(!signed){label(node('start'),'Sign in to start');return;}
  const data=await request('state');
  if(data.run&&!data.run.ended){
   run=data.run;label(node('start'),'Resume run');
  }else if(data.run)run=data.run;
 }).catch(error=>note(error.message));
}
