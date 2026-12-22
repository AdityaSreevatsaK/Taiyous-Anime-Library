import {afterEach,describe,expect,it,vi} from 'vitest';
import {openSessionChannel} from './sessionChannel';

class FakeChannel {
  static open:FakeChannel[]=[];
  static sent:unknown[]=[];
  onmessage:((event:{data:unknown})=>void)|null=null;
  constructor(readonly name:string){FakeChannel.open.push(this);}
  postMessage(data:unknown){
    FakeChannel.sent.push(data);
    for(const other of FakeChannel.open)if(other!==this&&other.name===this.name)other.onmessage?.({data});
  }
  close(){FakeChannel.open=FakeChannel.open.filter(other=>other!==this);}
}
describe('sign-out signal',()=>{
  afterEach(()=>{vi.unstubAllGlobals();FakeChannel.open=[];FakeChannel.sent=[];});
  it('reaches other open tabs only and carries no private data',()=>{
    vi.stubGlobal('BroadcastChannel',FakeChannel);
    const own=vi.fn(),other=vi.fn(),closed=vi.fn();
    const sender=openSessionChannel(own);
    openSessionChannel(other);
    openSessionChannel(closed).close();
    sender.announceSignOut();
    expect(other).toHaveBeenCalledTimes(1);
    expect(own).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
    expect(FakeChannel.sent).toEqual(['signed-out']);
  });
  it('ignores unknown messages',()=>{
    vi.stubGlobal('BroadcastChannel',FakeChannel);
    const other=vi.fn();
    openSessionChannel(other);
    new FakeChannel('taiyou-anime-session').postMessage('unexpected');
    expect(other).not.toHaveBeenCalled();
  });
  it('does nothing where the browser has no support',()=>{
    vi.stubGlobal('BroadcastChannel',undefined);
    const channel=openSessionChannel(vi.fn());
    expect(()=>{channel.announceSignOut();channel.close();}).not.toThrow();
  });
});
