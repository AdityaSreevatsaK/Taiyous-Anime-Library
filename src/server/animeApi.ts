import { exportLibrary, importLibrary, MAX_IMPORT_BYTES } from '../domain/library';
import { RevisionConflict } from '../domain/libraryRepository';
import { D1LibraryRepository, type D1Binding } from './d1LibraryRepository';
import { normaliseTvmazeResults,normaliseTvmazeDetail } from '../domain/metadata';
import { consumeRateLimit, rateKey } from './rateLimit';

export interface AnimeEnv {
  ANIME_DB?:D1Binding;
  ANIME_APP_ORIGIN?:string;
  HF_CLIENT_ID?:string;
  HF_CLIENT_SECRET?:string;
  HF_OWNER_SUBJECT?:string;
}
const FLOW='__Host-taiyou-anime-flow',SESSION='__Host-taiyou-anime-session';
const FLOW_SECONDS=600,SESSION_SECONDS=43200;
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
function base64url(bytes:Uint8Array){return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
function randomToken(){return base64url(crypto.getRandomValues(new Uint8Array(32)));}
async function hash(value:string){return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))));}
function cookie(name:string,value:string,seconds:number){return name+'='+value+'; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age='+seconds;}
function readCookie(request:Request,name:string):string|undefined{
  const raw=request.headers.get('Cookie')??'';
  if(raw.length>8192)return;
  const found=raw.split(';').map(s=>s.trim()).filter(s=>s.startsWith(name+'='));
  if(found.length!==1)return;
  const value=found[0]!.slice(name.length+1);
  return tokenPattern.test(value)?value:undefined;
}
const headers={'Cache-Control':'no-store, private','Cross-Origin-Resource-Policy':'same-origin','Strict-Transport-Security':'max-age=31536000','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; base-uri 'none'"};
function json(status:number,data:unknown,extra:Record<string,string>={}){return new Response(JSON.stringify(data),{status,headers:{...headers,...extra,'Content-Type':'application/json; charset=utf-8'}});}
function redirect(location:string,cookies:string[]=[]){
  const h=new Headers({...headers,Location:location});
  for(const c of cookies)h.append('Set-Cookie',c);
  return new Response(null,{status:303,headers:h});
}
function configured(env:AnimeEnv,request:Request):env is Required<AnimeEnv>{
  try{
    const origin=new URL(env.ANIME_APP_ORIGIN??'');
    return origin.protocol==='https:'&&origin.origin===env.ANIME_APP_ORIGIN&&new URL(request.url).origin===origin.origin&&
      !!env.ANIME_DB&&!!env.HF_CLIENT_ID&&!!env.HF_CLIENT_SECRET&&!!env.HF_OWNER_SUBJECT&&env.HF_OWNER_SUBJECT.length<=200;
  }catch{return false;}
}
async function readBoundedBody(request:Request|Response,max:number){
  const declared=Number(request.headers.get('Content-Length')??0);
  if(declared>max)throw new Error('Body too large');
  const reader=request.body?.getReader();if(!reader)throw new Error('Missing body');
  const chunks:Uint8Array[]=[];let size=0;
  try{
    while(true){const r=await reader.read();if(r.done)break;size+=r.value.byteLength;
      if(size>max){await reader.cancel();throw new Error('Body too large');}chunks.push(r.value);}
  }finally{reader.releaseLock();}
  const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
function isJson(request:Request){return request.headers.get('Content-Type')?.split(';',1)[0]?.trim().toLowerCase()==='application/json';}
async function consumeBody(request:Request){
  if(!isJson(request))throw new Error('Invalid content type');
  return readBoundedBody(request,MAX_IMPORT_BYTES);
}
async function sessionOwner(request:Request,env:Required<AnimeEnv>,now:number){
  const token=readCookie(request,SESSION);if(!token)return null;
  const row=await env.ANIME_DB.prepare('SELECT owner_subject FROM anime_sessions WHERE token_hash = ? AND expires_at > ?').bind(await hash(token),now).first<{owner_subject:string}>();
  return row?.owner_subject===env.HF_OWNER_SUBJECT?row.owner_subject:null;
}
export async function handleAnimeApi(request:Request,env:AnimeEnv,providerFetch:typeof fetch=fetch):Promise<Response>{
  if(!configured(env,request))return json(503,{error:'Private cloud not configured for this origin'});
  const url=new URL(request.url),path=url.pathname,method=request.method;
  const db=env.ANIME_DB,now=Math.floor(Date.now()/1000),callback=env.ANIME_APP_ORIGIN+'/api/auth/callback';
  if(method!=='GET'&&request.headers.get('Origin')!==env.ANIME_APP_ORIGIN)return json(403,{error:'Origin rejected'});
  // Reject unknown methods, browser cross-origin requests and malformed callbacks before D1 work.
  const methods:Record<string,string[]>={'/api/auth/login':['GET'],'/api/auth/callback':['GET'],'/api/auth/logout':['POST'],'/api/auth/logout-all':['POST'],'/api/library':['GET','PUT'],'/api/metadata/search':['POST'],'/api/metadata/detail':['POST']};
  const allowed=Object.hasOwn(methods,path)?methods[path]:undefined;
  if(!allowed)return json(404,{error:'Unknown endpoint'});
  if(!allowed.includes(method))return json(405,{error:'Method not allowed'},{Allow:allowed.join(', ')});
  const site=request.headers.get('Sec-Fetch-Site');
  if(path!=='/api/auth/callback'&&(site==='cross-site'||site==='same-site'))return json(403,{error:'Cross-origin request rejected'});
  const state=url.searchParams.get('state'),code=url.searchParams.get('code');
  if(path==='/api/auth/callback'&&(!state||!tokenPattern.test(state)||state!==readCookie(request,FLOW)||!code||code.length>4096||url.searchParams.getAll('state').length!==1||url.searchParams.getAll('code').length!==1||url.searchParams.has('error')))return json(400,{error:'Invalid OAuth callback'});
  if(path==='/api/auth/login'&&url.search)return json(400,{error:'Unexpected login parameters'});
  let stage='request';
  try{
    if((path==='/api/auth/login'||path==='/api/auth/callback')&&method==='GET'){
      stage='oauth-rate-limit';
      // Cloudflare supplies this header at its edge. No raw address is stored.
      const ip=(request.headers.get('CF-Connecting-IP')??'unknown').slice(0,80);
      const key=await rateKey(env.HF_CLIENT_SECRET,'oauth:'+ip);
      if(!await consumeRateLimit(db,key,now,12,600))return json(429,{error:'Too many sign-in attempts; retry later'},{'Retry-After':'600'});
    }
    if(path==='/api/auth/login'&&method==='GET'){
      stage='oauth-login';
      const state=randomToken(),verifier=randomToken();
      await db.prepare('DELETE FROM anime_rate_limits WHERE expires_at <= ?').bind(now).run();
      await db.prepare('DELETE FROM anime_oauth_attempts WHERE expires_at <= ?').bind(now).run();
      await db.prepare('DELETE FROM anime_sessions WHERE expires_at <= ?').bind(now).run();
      const saved=await db.prepare('INSERT INTO anime_oauth_attempts (state_hash, verifier, expires_at) VALUES (?, ?, ?)').bind(await hash(state),verifier,now+FLOW_SECONDS).run();
      if(!saved.success||saved.meta.changes!==1)throw new Error('OAuth attempt failed');
      const target=new URL('https://huggingface.co/oauth/authorize');
      target.search=new URLSearchParams({response_type:'code',client_id:env.HF_CLIENT_ID,redirect_uri:callback,scope:'openid profile',state,code_challenge:await hash(verifier),code_challenge_method:'S256'}).toString();
      return redirect(target.toString(),[cookie(FLOW,state,FLOW_SECONDS)]);
    }
    if(path==='/api/auth/callback'&&method==='GET'){
      // Type narrowing only; state and code were validated before rate limiting.
      if(!state||!code)return json(400,{error:'Invalid OAuth callback'});
      stage='oauth-consume-attempt';
      const attempt=await db.prepare('DELETE FROM anime_oauth_attempts WHERE state_hash = ? AND expires_at > ? RETURNING verifier').bind(await hash(state),now).first<{verifier:string}>();
      if(!attempt||!tokenPattern.test(attempt.verifier))return json(400,{error:'Expired or reused sign-in attempt'});
      // Workers does not implement redirect:error; manual plus non-2xx rejection never forwards credentials.
      stage='oauth-token-exchange';
      const tokenResponse=await providerFetch('https://huggingface.co/oauth/token',{method:'POST',redirect:'manual',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/x-www-form-urlencoded',Authorization:'Basic '+btoa(env.HF_CLIENT_ID+':'+env.HF_CLIENT_SECRET)},body:new URLSearchParams({grant_type:'authorization_code',client_id:env.HF_CLIENT_ID,code,redirect_uri:callback,code_verifier:attempt.verifier})});
      if(!tokenResponse.ok)return json(401,{error:'Identity verification failed'});
      stage='oauth-token-decode';
      const tokens=JSON.parse(await readBoundedBody(tokenResponse,65536)) as {access_token?:unknown;token_type?:unknown};
      if(typeof tokens.access_token!=='string'||!tokens.access_token||String(tokens.token_type).toLowerCase()!=='bearer')return json(401,{error:'Identity verification failed'});
      // Verify identity via the fixed provider userinfo endpoint. Do not trust or retain unverified ID tokens.
      stage='oauth-userinfo';
      const userResponse=await providerFetch('https://huggingface.co/oauth/userinfo',{redirect:'manual',signal:AbortSignal.timeout(15000),headers:{Authorization:'Bearer '+tokens.access_token}});
      if(!userResponse.ok)return json(401,{error:'Identity verification failed'});
      stage='oauth-userinfo-decode';
      const user=JSON.parse(await readBoundedBody(userResponse,65536)) as {sub?:unknown};
      if(user.sub!==env.HF_OWNER_SUBJECT)return json(403,{error:'Owner access only'});
      stage='oauth-session';
      const previous=readCookie(request,SESSION);
      if(previous)await db.prepare('DELETE FROM anime_sessions WHERE token_hash = ?').bind(await hash(previous)).run();
      const token=randomToken();
      const saved=await db.prepare('INSERT INTO anime_sessions (token_hash, owner_subject, expires_at) VALUES (?, ?, ?)').bind(await hash(token),env.HF_OWNER_SUBJECT,now+SESSION_SECONDS).run();
      if(!saved.success||saved.meta.changes!==1)throw new Error('Session creation failed');
      return redirect(env.ANIME_APP_ORIGIN+'/?auth=complete',[cookie(FLOW,'',0),cookie(SESSION,token,SESSION_SECONDS)]);
    }
    if(path==='/api/auth/logout-all'&&method==='POST'){
      const owner=await sessionOwner(request,env,now);
      if(!owner)return json(401,{error:'Sign-in required'});
      stage='revoke-all-sessions';
      const result=await db.prepare('DELETE FROM anime_sessions WHERE owner_subject = ?').bind(owner).run();
      if(!result.success)throw new Error('Session revocation failed');
      const h=new Headers(headers);h.append('Set-Cookie',cookie(SESSION,'',0));h.append('Set-Cookie',cookie(FLOW,'',0));
      return new Response(null,{status:204,headers:h});
    }
    if(path==='/api/auth/logout'&&method==='POST'){
      const token=readCookie(request,SESSION);
      if(token){const result=await db.prepare('DELETE FROM anime_sessions WHERE token_hash = ?').bind(await hash(token)).run();if(!result.success)throw new Error('Session revocation failed');}
      const h=new Headers(headers);h.append('Set-Cookie',cookie(SESSION,'',0));h.append('Set-Cookie',cookie(FLOW,'',0));
      return new Response(null,{status:204,headers:h});
    }
    if((path==='/api/metadata/search'||path==='/api/metadata/detail')&&method==='POST'){
      const owner=await sessionOwner(request,env,now);
      if(!owner)return json(401,{error:'Sign-in required'});
      if(!isJson(request))return json(400,{error:'Invalid query'});
      let body:{query?:unknown;externalId?:unknown};
      try{body=JSON.parse(await readBoundedBody(request,4096));}catch{return json(400,{error:'Invalid query'});}
      if(!body||typeof body!=='object'||Array.isArray(body))return json(400,{error:'Invalid query'});
      const detail=path.endsWith('/detail'),query=body.query,id=body.externalId;
      if(detail?typeof id!=='number'||!Number.isSafeInteger(id)||id<1:typeof query!=='string'||!query.trim()||query.length>200)return json(400,{error:'Invalid query'});
      if(!await consumeRateLimit(db,await rateKey(env.HF_CLIENT_SECRET,'metadata:'+owner),now,12,60))return json(429,{error:'Metadata rate limit; retry later'},{'Retry-After':'60'});
      stage='metadata-provider';
      const target=new URL(detail?'https://api.tvmaze.com/shows/'+String(id):'https://api.tvmaze.com/search/shows');
      if(detail)target.searchParams.set('embed','episodes');else target.searchParams.set('q',String(query).trim());
      const response=await providerFetch(target,{redirect:'manual',signal:AbortSignal.timeout(10000),headers:{Accept:'application/json','User-Agent':'Taiyous-Anime-Library/1.0'}});
      if(response.status===429)return json(429,{error:'Metadata provider rate limit; retry later'},{'Retry-After':response.headers.get('Retry-After')??'60'});
      if(!response.ok)return json(503,{error:'Metadata unavailable'});
      const raw=await readBoundedBody(response,detail?1500000:500000);
      return json(200,detail?{result:normaliseTvmazeDetail(JSON.parse(raw),Number(id))}:{results:normaliseTvmazeResults(JSON.parse(raw))});
    }
    if(path==='/api/library'&&(method==='GET'||method==='PUT')){
      const owner=await sessionOwner(request,env,now);
      if(!owner)return json(401,{error:'Sign-in required'});
      const repo=new D1LibraryRepository(db,owner);
      if(method==='GET')return new Response(exportLibrary(await repo.load()),{headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
      if(!isJson(request)||Number(request.headers.get('Content-Length')??0)>MAX_IMPORT_BYTES)return json(400,{error:'Invalid library snapshot'});
      if(!await consumeRateLimit(db,await rateKey(env.HF_CLIENT_SECRET,'save:'+owner),now,30,60))return json(429,{error:'Save rate limit; retry later'},{'Retry-After':'60'});
      let next;
      try{next=importLibrary(await consumeBody(request));}catch{return json(400,{error:'Invalid library snapshot'});}
      const updated=await repo.save(next.revision,next);
      return new Response(exportLibrary(updated),{headers:{...headers,'Content-Type':'application/json; charset=utf-8'}});
    }
    return json(404,{error:'Unknown endpoint'});
  }catch(e){
    if(e instanceof RevisionConflict)return json(409,{error:'Revision conflict'});
    // Fixed stage labels only: never log request URLs, credentials, codes, tokens or exceptions.
    console.error('Anime Library request failed',stage);
    return json(503,{error:'Private service unavailable',stage});
  }
}
