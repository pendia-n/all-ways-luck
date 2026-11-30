import { games, shuffle, makeRound, count, compare, handResult, throwRps } from './rules.js';
import { Table } from './table.js';

const node=id=>document.getElementById(id);
const scene=node('scene');
const menu=node('menu'), hud=node('hud'), labels=node('prop-labels'), status=node('status');
const hint=node('hint'), streakLabel=node('streak'), time=node('timer'), retry=node('retry');
const names=Object.keys(games);
const cards=hand=>count(hand.map(card=>card.rank));
let mode='menu', game='', practice='', round=null, previous=performance.now(), deadline=0, nextAt=null;
let labelsKey='', streak=0, best=0, bag=[], intro=null;
try{best=Math.max(0,Number(localStorage.getItem('all-ways-best'))||0);}catch{}
let table;
try { table=new Table(scene,act); }
catch {
  node('start').disabled=true; node('practice').hidden=true;
  hint.textContent='This browser could not start the 3D table. Try a browser with WebGL enabled.';
}
const letter=(index)=>Number(index)+1;
const playLabels={
  blackjack:[['hit','Draw card'],['stand','Stand']],
  rps:[['rock','Rock'],['paper','Paper'],['scissors','Scissors']],
  dice:[['roll','Roll']],
  chopsticks:Array.from({length:5},(_,i)=>['stick:'+i,'']),
  jester:Array.from({length:3},(_,i)=>['jester:'+i,'']),
};

for(const id of names){
  const button=document.createElement('button');
  button.type='button';
  button.textContent=games[id].name;
  button.addEventListener('click',()=>begin(id));
  node('practice-list').append(button);
}
node('start').addEventListener('click',()=>begin());
node('back').addEventListener('click',leave);
retry.addEventListener('click',()=>begin(practice));
window.addEventListener('keydown',event=>{
  if(event.key==='Escape'&&mode!=='menu'){event.preventDefault();leave();return;}
  if(mode!=='play'||!/^[1-5]$/.test(event.key)||event.repeat)return;
  const choice=playLabels[game][Number(event.key)-1];
  if(choice){event.preventDefault();act(choice[0]);}
});

function labelScore(){
  streakLabel.textContent=practice?'Practice':streak+' won';
  node('best').textContent=best?'Best streak · '+best:'';
}
labelScore();

function begin(pick=''){
  if(!table)return;
  practice=pick;bag=[];streak=0;
  menu.hidden=true;hud.hidden=false;labels.hidden=false;status.hidden=true;retry.hidden=true;
  node('back').hidden=false;
  deal(pick||nextGame());
}

function nextGame(){
  if(!bag.length)bag=shuffle(names);
  return bag.pop();
}

function leave(){
  mode='menu';game='';intro=null;nextAt=null;
  drawMenu();
  menu.hidden=false;hud.hidden=true;labels.hidden=true;retry.hidden=true;status.hidden=true;
  node('back').hidden=true;
  hint.textContent='Play free with a mouse, touch, or keyboard.';
  node('start').focus({preventScroll:true});
}

function notify(message){
  status.hidden=!message;
  status.textContent=message;
}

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
      button.setAttribute('aria-label',text||((game==='jester'?'Lift cover ':'Pull stick ')+letter(index)));
      const number=document.createElement('i');
      number.textContent=letter(index);
      button.append(number,text||'');
      button.addEventListener('click',()=>act(id));
      labels.append(button);
    }
    labelsKey=key;
  }
  for(const button of labels.children){
    const point=table.position(button.dataset.prop);
    button.hidden=!point;
    if(point){button.style.left=100*point.x+'%';button.style.top=100*point.y+'%';}
  }
}

function drawMenu(){
  table.diceCup();
  table.props.clear();
}

function deal(id, keepTime=false){
  game=id;round=makeRound(id);
  nextAt=null;intro=null;
  labelScore();
  notify('');
  hint.textContent=games[id].hint;
  node('round-name').textContent=games[id].name;
  if(!keepTime)deadline=performance.now()+15000;
  mode='play';
  if(id==='blackjack')table.blackjack(round);
  else if(id==='rps')table.rps(round);
  else if(id==='dice')table.diceCup();
  else if(id==='chopsticks')table.sticks(round);
  else{
    mode='shuffle';
    if(!keepTime)deadline+=1710;
    intro=table.jester();
    intro.slots=table.jesterMix(intro,round,()=>{
      if(mode==='shuffle'){mode='play';renderProps();}
    });
  }
  renderProps();
}

function finish(outcome, caption){
  const now=performance.now();
  if(outcome==='win'&&!practice){
    streak++;
    if(streak>best){
      best=streak;
      try{localStorage.setItem('all-ways-best',String(best));}catch{}
    }
    labelScore();
  }
  let prefix=outcome==='win'?'You win':outcome==='tie'?'Tie':'Dealer wins';
  if(caption==='Time ran out')prefix=caption;
  notify(caption===prefix?prefix:prefix+' · '+caption);
  mode='result';
  renderProps();
  if(outcome==='tie'&&deadline>now+550){
    nextAt={when:now+550, game, sameClock:true};
  }else if(outcome==='win'&&!practice){
    nextAt={when:now+1450,game:nextGame(),sameClock:false};
  }else{
    retry.textContent=practice?'Try again':'Play again';
    retry.hidden=false;
    if(outcome!=='win'&&!practice)hint.textContent=streak===1?'Run ended with 1 win.':('Run ended with '+streak+' wins.');
  }
}

function act(action, gesture={}){
  if(mode!=='play'||performance.now()>=deadline||!table.props.has(action))return;
  if(game==='blackjack'){
    if(action==='hit'){
      round.player.push(round.deck.pop());
      const yours=cards(round.player);
      table.blackjack(round,'hit');
      if(yours>21){
        mode='animating';
        table.animate(.46,()=>{},()=>{
          round.revealed=true;table.blackjack(round,'stand');
          finish('loss','You busted at '+yours);
        });
      }
      return;
    }
    round.revealed=true;
    while(cards(round.rival)<17)round.rival.push(round.deck.pop());
    table.blackjack(round,'stand');
    const yours=cards(round.player),rivals=cards(round.rival);
    finish(handResult(yours,rivals),yours+' to '+rivals);
  }else if(game==='rps'){
    round.choice=action;round.revealed=true;
    table.rps(round);
    finish(throwRps(action,round.rival),action+' vs. '+round.rival);
  }else if(game==='dice'){
    mode='animating';
    renderProps();
    table.roll(round,gesture.motion??0,()=>finish(compare(round.player,round.rival),round.player+' to '+round.rival));
  }else if(game==='chopsticks'){
    round.revealed=true;round.choice=Number(action.split(':')[1]);
    table.sticks(round);
    const yours=round.sticks[round.choice];
    finish(compare(yours,round.rival),'Stick '+yours+' vs. '+round.rival);
  }else{
    const yours=Number(action.split(':')[1])===round.target;
    const rival=round.rival===round.target;
    table.jesterReveal(intro,round);
    finish(compare(Number(yours),Number(rival)),yours?'You found the Jester':'The Jester was under cover '+letter(round.target));
  }
}

function tick(now){
  const dt=Math.min(.06,(now-previous)/1000);
  previous=now;
  if(table){
    if(nextAt&&now>=nextAt.when){
      deal(nextAt.game,nextAt.sameClock);
    }
    if(mode!=='menu'){
      const remain=Math.min(15,Math.max(0,(deadline-now)/1000));
      time.querySelector('strong').textContent=Math.ceil(remain);
      time.querySelector('progress').value=remain;
      time.classList.toggle('low',remain<=4);
      if(remain<=0&&(mode==='play'||mode==='shuffle')){
        table.props.clear();
        finish('loss','Time ran out');
      }
    }
    table.frame(dt);
    if(mode==='play')renderProps();
  }
  requestAnimationFrame(tick);
}
if(table){
  drawMenu();
  requestAnimationFrame(tick);
}
