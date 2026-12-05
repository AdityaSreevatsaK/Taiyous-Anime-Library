/** Keep raw provider values in storage. Only display a single decimal at most. */
export function displayScore(score:unknown):string|undefined{
  if(typeof score!=='number'||!Number.isFinite(score)||score<0||score>10)return undefined;
  return String(Math.round((score+Number.EPSILON)*10)/10);
}
