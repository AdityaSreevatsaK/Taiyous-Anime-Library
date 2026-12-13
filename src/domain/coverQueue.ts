/** A small cancellable admission queue for native image requests. No fetch,
 * provider API calls or persistent copy of the private catalogue is involved.
 */
export function createCoverQueue(limit=4){
  if(!Number.isSafeInteger(limit)||limit<1)throw new Error('Invalid cover limit');
  type Job={start:()=>void;active:boolean;cancelled:boolean};
  let active=0;
  const waiting:Job[]=[];
  function drain(){
    while(active<limit&&waiting.length){
      const job=waiting.shift()!;
      if(job.cancelled)continue;
      job.active=true;active++;job.start();
    }
  }
  return (start:()=>void,priority=false)=>{
    const job:Job={start,active:false,cancelled:false};
    if(priority)waiting.unshift(job);else waiting.push(job);
    drain();
    return ()=>{
      if(job.cancelled)return;
      job.cancelled=true;
      if(job.active){job.active=false;active--;}
      else {const index=waiting.indexOf(job);if(index>=0)waiting.splice(index,1);}
      drain();
    };
  };
}
