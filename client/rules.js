export const games = {
  blackjack:{ name:'Blackjack', hint:'Tap the deck to draw. Tap the bell to stand.' },
  rps:{ name:'Rock Paper Scissors', hint:'Choose a piece to throw it against the dealer.' },
  dice:{ name:'Dice Duel', hint:'Flick the dice cup or tap it to roll.' },
  chopsticks:{ name:'Hidden Chopsticks', hint:'Pull a covered stick. The longer stick wins.' },
  jester:{ name:'Find the Jester', hint:'Watch the gold Jester and follow its cover.' },
};

export const options=['rock','paper','scissors'];
export function shuffle(list, random=Math.random){
  const output=[...list];
  for(let i=output.length-1; i>0; i--){
    const j=Math.floor(random()*(i+1));
    [output[i],output[j]]=[output[j],output[i]];
  }
  return output;
}
export function count(hand){
  let sum=hand.reduce((total,value)=>total+(value===1?11:Math.min(10,value)),0);
  let aces=hand.filter(value=>value===1).length;
  while(sum>21&&aces-- > 0)sum-=10;
  return sum;
}
export function compare(you, dealer){return you===dealer?'tie':you>dealer?'win':'loss';}
export function handResult(you, dealer){
  if(you>21)return 'loss';
  if(dealer>21)return 'win';
  return compare(you,dealer);
}
export function throwRps(yours,theirs){
  const diff=(options.indexOf(yours)-options.indexOf(theirs)+3)%3;
  return ['tie','win','loss'][diff];
}
export const cardRank = value => ['','A','2','3','4','5','6','7','8','9','10','J','Q','K'][value];
export function makeRound(id,random=Math.random){
  const pick=limit=>Math.floor(random()*limit);
  if(id==='blackjack'){
    const deck=shuffle(Array.from({length:52},(_,i)=>({rank:i%13+1,suit:Math.floor(i/13)})),random);
    return {deck, player:[deck.pop(),deck.pop()], rival:[deck.pop(),deck.pop()]};
  }
  if(id==='dice')return {player:1+pick(6),rival:1+pick(6)};
  if(id==='rps')return { rival:options[pick(3)] };
  if(id==='chopsticks')return { sticks:shuffle([1,2,3,4,5],random),rival:1+pick(5) };
  const initial=pick(3), swaps=[];
  let target=initial;
  for(let i=0;i<4;i++){
    const a=pick(3),b=(a+1+pick(2))%3;
    swaps.push([a,b]);
    if(target===a)target=b; else if(target===b)target=a;
  }
  return { initial,swaps,target,rival:pick(3) };
}
