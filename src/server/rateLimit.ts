import type { D1Binding } from './d1LibraryRepository';
// A single atomic statement prevents concurrent requests exceeding the fixed window.
const SQL = `INSERT INTO anime_rate_limits (key,count,expires_at) VALUES (?1,1,?2)
ON CONFLICT(key) DO UPDATE SET count=CASE WHEN expires_at<=?3 THEN 1 ELSE count+1 END,
expires_at=CASE WHEN expires_at<=?3 THEN excluded.expires_at ELSE expires_at END
WHERE expires_at<=?3 OR count<?4`;
export async function rateKey(secret:string,scope:string):Promise<string>{
  const encoder=new TextEncoder();
  const key=await crypto.subtle.importKey('raw',encoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  const digest=new Uint8Array(await crypto.subtle.sign('HMAC',key,encoder.encode('anime-rate-v1:'+scope)));
  return Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
}
export async function consumeRateLimit(db:D1Binding,key:string,now:number,limit:number,windowSeconds:number){
  const result=await db.prepare(SQL).bind(key,now+windowSeconds,now,limit).run();
  if(!result.success)throw new Error('Rate limiter unavailable');
  return result.meta.changes===1;
}
