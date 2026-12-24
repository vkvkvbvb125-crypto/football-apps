import type { Vote } from './tokens'
// others excludes the current user. A second press clears a choice.
export function voteToSave(current:Vote, requested:Vote, others:number, capacity:number):Vote {
  if(current===requested) return null
  if(requested==='참석' && others>=capacity) return current
  return requested
}
// Keep the order of the roster fixed while collecting payments.
export function splitWon(total:number, count:number):number[] {
  if(!Number.isSafeInteger(total)||!Number.isSafeInteger(count)||count<1||total<count)
    throw new RangeError('인원과 총액을 확인하세요.')
  return Array.from({length:count},(_,i)=>Math.floor(total/count)+Number(i<total%count))
}
