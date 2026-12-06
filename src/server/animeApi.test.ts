import { describe,expect,it,vi } from 'vitest';
import { handleAnimeApi,type AnimeEnv } from './animeApi';
import type { D1Binding,D1Statement } from './d1LibraryRepository';
const origin='https://anime.example.test';
const attempts=new Map<string,{verifier:string;expires_at:number}>();
const sessions=new Map<string,{owner_subject:string;expires_at:number}>();
const limits=new Map<string,{count:number;expires_at:number}>();
let databaseCalls=0;
function database():D1Binding{
  attempts.clear();sessions.clear();limits.clear();databaseCalls=0;
  return {prepare(sql:string){
    databaseCalls++;
    let v:(string|number)[]=[];
    const s:D1Statement={bind(...args){v=args;return s;},
      async first<T>(){
        if(sql.includes('DELETE FROM anime_oauth_attempts')){const row=attempts.get(String(v[0]));if(row&&row.expires_at>Number(v[1])){attempts.delete(String(v[0]));return row as T;}return null;}
        if(sql.includes('FROM anime_sessions')){const row=sessions.get(String(v[0]));return row&&row.expires_at>Number(v[1])?row as T:null;}
        return null;
      },
      async run(){
        if(sql.startsWith('INSERT INTO anime_rate_limits')){
          const [key,expiry,now,limit]=v;const old=limits.get(String(key));
          if(old&&old.expires_at>Number(now)&&old.count>=Number(limit))return {success:true,meta:{changes:0}};
          limits.set(String(key),old&&old.expires_at>Number(now)?{...old,count:old.count+1}:{count:1,expires_at:Number(expiry)});
          return {success:true,meta:{changes:1}};
        }
        if(sql.startsWith('INSERT INTO anime_oauth_attempts'))attempts.set(String(v[0]),{verifier:String(v[1]),expires_at:Number(v[2])});
        if(sql.startsWith('INSERT INTO anime_sessions'))sessions.set(String(v[0]),{owner_subject:String(v[1]),expires_at:Number(v[2])});
        if(sql.includes('DELETE FROM anime_sessions WHERE token_hash'))sessions.delete(String(v[0]));
        if(sql.includes('DELETE FROM anime_sessions WHERE owner_subject'))for(const [key,row] of sessions)if(row.owner_subject===v[0])sessions.delete(key);
        return {success:true,meta:{changes:1}};
      }};
    return s;
  }};
}
const env=():AnimeEnv=>({ANIME_DB:database(),ANIME_APP_ORIGIN:origin,HF_CLIENT_ID:'example-client',HF_CLIENT_SECRET:'example-secret',HF_OWNER_SUBJECT:'owner'});
const req=(path:string,init?:RequestInit)=>new Request(origin+path,init);
describe('private API security',()=>{
  it('fails closed without complete configuration or on unexpected host',async()=>{
    expect((await handleAnimeApi(req('/api/library'),{})).status).toBe(503);
    expect((await handleAnimeApi(new Request('https://preview.example.test/api/library'),env())).status).toBe(503);
  });
  it('rejects unauthenticated reads and cross-origin mutation',async()=>{
    const e=env();
    const r=await handleAnimeApi(req('/api/library'),e);
    expect(r.status).toBe(401);expect(r.headers.get('Cache-Control')).toContain('no-store');
    expect((await handleAnimeApi(req('/api/library',{method:'PUT',headers:{Origin:'https://other.test'}}),e)).status).toBe(403);
    expect((await handleAnimeApi(req('/api/auth/logout',{method:'POST'}),e)).status).toBe(403);
  });
  it('binds OAuth state, consumes attempts, authorises only owner and revokes session',async()=>{
    const e=env(),provider=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({access_token:'fake-token',token_type:'Bearer'})).mockResolvedValueOnce(Response.json({sub:'owner'}));
    const login=await handleAnimeApi(req('/api/auth/login'),e,provider);
    expect(login.status).toBe(303);
    const location=new URL(login.headers.get('Location')!);
    expect(location.hostname).toBe('huggingface.co');expect(location.searchParams.get('scope')).toBe('openid profile');
    const state=location.searchParams.get('state')!;
    const flow=login.headers.get('Set-Cookie')!.split(';')[0]!;
    expect(login.headers.get('Set-Cookie')).toContain('HttpOnly');
    expect((await handleAnimeApi(req('/api/auth/callback?code=example&state=wrong',{headers:{Cookie:flow}}),e,provider)).status).toBe(400);
    const callback=await handleAnimeApi(req('/api/auth/callback?code=example&state='+state,{headers:{Cookie:flow}}),e,provider);
    expect(provider.mock.calls).toHaveLength(2);
    for(const [,init] of provider.mock.calls)expect(init?.redirect).toBe('manual');
    expect(callback.status).toBe(303);expect(callback.headers.get('Location')).toBe(origin+'/?auth=complete');
    const cookie=callback.headers.getSetCookie().find(c=>c.startsWith('__Host-taiyou-anime-session='))!.split(';')[0]!;
    expect((await handleAnimeApi(req('/api/library',{headers:{Cookie:cookie}}),e,provider)).status).toBe(200);
    expect((await handleAnimeApi(req('/api/auth/callback?code=example&state='+state,{headers:{Cookie:flow}}),e,provider)).status).toBe(400);
    expect((await handleAnimeApi(req('/api/auth/logout',{method:'POST',headers:{Cookie:cookie,Origin:origin}}),e,provider)).status).toBe(204);
    expect((await handleAnimeApi(req('/api/library',{headers:{Cookie:cookie}}),e,provider)).status).toBe(401);
  });
  it('refuses another provider identity',async()=>{
    const e=env(),provider=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({access_token:'fake-token',token_type:'Bearer'})).mockResolvedValueOnce(Response.json({sub:'other'}));
    const login=await handleAnimeApi(req('/api/auth/login'),e,provider);
    const state=new URL(login.headers.get('Location')!).searchParams.get('state')!;
    const flow=login.headers.get('Set-Cookie')!.split(';')[0]!;
    const r=await handleAnimeApi(req('/api/auth/callback?code=example&state='+state,{headers:{Cookie:flow}}),e,provider);
    expect(r.status).toBe(403);expect(sessions.size).toBe(0);
  });
});

it('limits excessive OAuth requests before allocating another attempt',async()=>{
  const e=env();
  for(let i=0;i<12;i++)expect((await handleAnimeApi(req('/api/auth/login'),e)).status).toBe(303);
  const blocked=await handleAnimeApi(req('/api/auth/login'),e);
  expect(blocked.status).toBe(429);expect(blocked.headers.get('Retry-After')).toBe('600');
  expect(attempts.size).toBe(12);
});

it('does not follow token endpoint redirects or create a session',async()=>{
  const e=env(),provider=vi.fn<typeof fetch>().mockResolvedValueOnce(new Response(null,{status:302,headers:{Location:'https://unexpected.example/token'}}));
  const login=await handleAnimeApi(req('/api/auth/login'),e,provider);
  const state=new URL(login.headers.get('Location')!).searchParams.get('state')!;
  const flow=login.headers.get('Set-Cookie')!.split(';')[0]!;
  const result=await handleAnimeApi(req('/api/auth/callback?code=example&state='+state,{headers:{Cookie:flow}}),e,provider);
  expect(result.status).toBe(401);expect(provider).toHaveBeenCalledTimes(1);expect(provider.mock.calls[0]![1]?.redirect).toBe('manual');expect(sessions.size).toBe(0);
});
it('reports a fixed safe failure stage without disclosing the upstream exception',async()=>{
  const e=env(),provider=vi.fn<typeof fetch>().mockRejectedValueOnce(new Error('synthetic sensitive exception'));
  const login=await handleAnimeApi(req('/api/auth/login'),e,provider);
  const state=new URL(login.headers.get('Location')!).searchParams.get('state')!;
  const flow=login.headers.get('Set-Cookie')!.split(';')[0]!;
  const result=await handleAnimeApi(req('/api/auth/callback?code=example&state='+state,{headers:{Cookie:flow}}),e,provider);
  expect(result.status).toBe(503);expect(await result.json()).toEqual({error:'Private service unavailable',stage:'oauth-token-exchange'});
  expect(sessions.size).toBe(0);
});

it('rejects invalid callbacks, cross-site requests and unsupported routes without touching D1',async()=>{
  const e=env(),provider=vi.fn<typeof fetch>();
  for(const path of ['/api/auth/callback','/api/auth/callback?state=invalid&code=example','/api/auth/callback?error=access_denied','/api/auth/login?redirect=other']){
    expect((await handleAnimeApi(req(path),e,provider)).status).toBe(400);
  }
  for(const site of ['cross-site','same-site']){
    expect((await handleAnimeApi(req('/api/auth/login',{headers:{'Sec-Fetch-Site':site}}),e,provider)).status).toBe(403);
    expect((await handleAnimeApi(req('/api/library',{headers:{'Sec-Fetch-Site':site}}),e,provider)).status).toBe(403);
  }
  expect((await handleAnimeApi(req('/api/library',{method:'POST',headers:{Origin:origin}}),e,provider)).status).toBe(405);
  expect((await handleAnimeApi(req('/api/unknown'),e,provider)).status).toBe(404);
  expect((await handleAnimeApi(req('/api/library',{headers:{Cookie:'__Host-taiyou-anime-session=invalid'}}),e,provider)).status).toBe(401);
  expect((await handleAnimeApi(req('/api/auth/logout-all',{method:'POST',headers:{Origin:origin}}),e,provider)).status).toBe(401);
  expect(databaseCalls).toBe(0);expect(provider).not.toHaveBeenCalled();
});
it('permits legitimate cross-site OAuth callback but refuses duplicate state/code before D1',async()=>{
  const e=env(),provider=vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({access_token:'fake-token',token_type:'Bearer'})).mockResolvedValueOnce(Response.json({sub:'owner'}));
  const login=await handleAnimeApi(req('/api/auth/login',{headers:{'Sec-Fetch-Site':'same-origin'}}),e,provider);
  const state=new URL(login.headers.get('Location')!).searchParams.get('state')!;
  const flow=login.headers.get('Set-Cookie')!.split(';')[0]!;
  const headers={Cookie:flow,'Sec-Fetch-Site':'cross-site'};
  const before=databaseCalls;
  expect((await handleAnimeApi(req('/api/auth/callback?state='+state+'&state='+state+'&code=example',{headers}),e,provider)).status).toBe(400);
  expect(databaseCalls).toBe(before);
  const response=await handleAnimeApi(req('/api/auth/callback?state='+state+'&code=example',{headers}),e,provider);
  expect(response.status).toBe(303);expect(response.headers.get('Strict-Transport-Security')).toContain('max-age=');expect(response.headers.get('Cross-Origin-Resource-Policy')).toBe('same-origin');
});
it('revokes every owner session only on explicit authenticated same-origin request',async()=>{
  const e=env(),provider=vi.fn<typeof fetch>().mockImplementation(async input=>String(input).endsWith('/token')?Response.json({access_token:'fake-token',token_type:'Bearer'}):Response.json({sub:'owner'}));
  async function login(){
    const start=await handleAnimeApi(req('/api/auth/login'),e,provider);
    const state=new URL(start.headers.get('Location')!).searchParams.get('state')!;
    const done=await handleAnimeApi(req('/api/auth/callback?code=example&state='+state,{headers:{Cookie:start.headers.get('Set-Cookie')!.split(';')[0]!}}),e,provider);
    return done.headers.getSetCookie().find(c=>c.startsWith('__Host-taiyou-anime-session='))!.split(';')[0]!;
  }
  const first=await login(),second=await login();
  expect(sessions.size).toBe(2);
  expect((await handleAnimeApi(req('/api/auth/logout-all',{method:'POST',headers:{Cookie:first,Origin:'https://other.test'}}),e,provider)).status).toBe(403);
  expect(sessions.size).toBe(2);
  const done=await handleAnimeApi(req('/api/auth/logout-all',{method:'POST',headers:{Cookie:first,Origin:origin}}),e,provider);
  expect(done.status).toBe(204);expect(sessions.size).toBe(0);
  for(const Cookie of [first,second])expect((await handleAnimeApi(req('/api/library',{headers:{Cookie}}),e,provider)).status).toBe(401);
});
it('rejects expired and wrong-owner sessions, including valid-format tokens',async()=>{
  const e=env();
  const token='a'.repeat(43);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token));
  const key=btoa(String.fromCharCode(...new Uint8Array(digest))).replace(/\\+/g,'-').replace(/\\//g,'_').replace(/=+$/,'');
  const headers={Cookie:'__Host-taiyou-anime-session='+token};
  sessions.set(key,{owner_subject:'owner',expires_at:0});
  expect((await handleAnimeApi(req('/api/library',{headers}),e)).status).toBe(401);
  sessions.set(key,{owner_subject:'other',expires_at:Math.floor(Date.now()/1000)+1000});
  expect((await handleAnimeApi(req('/api/library',{headers}),e)).status).toBe(401);
});
