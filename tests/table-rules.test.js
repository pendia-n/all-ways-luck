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
test('one hidden Jester can occupy any slot',()=>{
 for(let i=0;i<3;i++)assert.deepEqual(makeRound('jester',()=>(i+.5)/3),{target:i});
});
