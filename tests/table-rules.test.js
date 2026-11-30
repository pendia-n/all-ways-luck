import test from 'node:test';
import assert from 'node:assert/strict';
import { compare,count,handResult,makeRound,shuffle,throwRps } from '../client/rules.js';

test('blackjack deals from one finite deck and counts aces both ways',()=>{
 const state=makeRound('blackjack',()=>.7);
 assert.equal(new Set([...state.deck,...state.player,...state.rival].map(card=>card.suit+':'+card.rank)).size,52);
 assert.equal(count([1,13]),21);
 assert.equal(count([1,1,13]),12);
 assert.equal(handResult(22,23),'loss');
 assert.equal(handResult(19,23),'win');
 assert.equal(handResult(16,16),'tie');
});
test('RPS matches the three circular comparisons',()=>{
 for(const [a,b,result] of [['rock','scissors','win'],['paper','rock','win'],['scissors','paper','win'],['rock','paper','loss'],['scissors','scissors','tie']]){
  assert.equal(throwRps(a,b),result);
 }
});
test('dice compares actual pips and hidden sticks contain varied lengths',()=>{
 assert.deepEqual(makeRound('dice',()=>0),{player:1,rival:1});
 assert.deepEqual(makeRound('dice',()=>.999),{player:6,rival:6});
 assert.equal(compare(6,2),'win');
 assert.deepEqual(makeRound('chopsticks',()=>.5).sticks.toSorted(),[1,2,3,4,5]);
 assert.notDeepEqual(makeRound('chopsticks',()=>.5).sticks,[1,2,3,4,5]);
});
test('jester location tracks each cover through the shuffle and reaches all three slots',()=>{
 const targets=new Set();
 for(let seed=1;seed<60;seed++){
  let r=seed*0x9e3779b9>>>0;
  const state=makeRound('jester',()=>{r=(Math.imul(1664525,r)+1013904223)>>>0;return r/4294967296;});
  const covers=[0,1,2];
  for(const [a,b] of state.swaps)[covers[a],covers[b]]=[covers[b],covers[a]];
  assert.equal(covers[state.target],state.initial);
  targets.add(state.target);
 }
 assert.equal(targets.size,3);
 assert.equal(new Set(shuffle([0,1,2,3,4])).size,5);
});
