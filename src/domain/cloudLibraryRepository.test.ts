import {afterEach,describe,expect,it,vi} from 'vitest';
import {CloudLibraryRepository,SignInRequired,TransientFailure} from './cloudLibraryRepository';
import {emptyLibrary} from './library';
import {RevisionConflict} from './libraryRepository';

const failedSave=async(reply:()=>Promise<Response>):Promise<unknown>=>{
  vi.stubGlobal('fetch',vi.fn(reply));
  return new CloudLibraryRepository().save(0,emptyLibrary()).then(()=>undefined,(error:unknown)=>error);
};
const status=(code:number,body='{}',headers:Record<string,string>={})=>failedSave(async()=>new Response(body,{status:code,headers}));

describe('cloud save failures',()=>{
  afterEach(()=>vi.unstubAllGlobals());
  it('distinguishes a temporary outage from missing configuration',async()=>{
    const outage=await status(503,'{"error":"Private service unavailable","stage":"request"}');
    expect(outage).toBeInstanceOf(TransientFailure);
    expect((outage as Error).message).toContain('temporarily unavailable');
    const missing=await status(503,'{"error":"Private cloud not configured for this origin"}');
    expect(missing).not.toBeInstanceOf(TransientFailure);
    expect((missing as Error).message).toBe('Private cloud is not configured.');
  });
  it('treats dropped connections, gateway errors and rate limits as temporary',async()=>{
    expect(await failedSave(()=>Promise.reject(new TypeError('Failed to fetch')))).toBeInstanceOf(TransientFailure);
    expect(await status(502)).toBeInstanceOf(TransientFailure);
    expect(await status(429)).toMatchObject({retryAfterSeconds:60});
    expect(await status(429,'{}',{'Retry-After':'90'})).toMatchObject({retryAfterSeconds:90});
  });
  it('never marks sign-in, conflict or rejected saves as temporary',async()=>{
    expect(await status(401)).toBeInstanceOf(SignInRequired);
    expect(await status(409)).toBeInstanceOf(RevisionConflict);
    const rejected=await status(400);
    expect(rejected).toBeInstanceOf(Error);
    expect(rejected).not.toBeInstanceOf(TransientFailure);
  });
});
