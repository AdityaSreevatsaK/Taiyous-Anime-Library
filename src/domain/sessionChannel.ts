const CHANNEL='taiyou-anime-session';
const SIGNED_OUT='signed-out';

/** Tell other same-origin tabs that the session ended. The fixed signal carries no account or journal data. */
export function openSessionChannel(onSignedOut:()=>void) {
  let channel:BroadcastChannel|undefined;
  try {
    channel=new BroadcastChannel(CHANNEL);
    channel.onmessage=event=>{if(event.data===SIGNED_OUT)onSignedOut();};
  } catch { /* unavailable: other tabs still find out at their next library request */ }
  return {
    announceSignOut(){channel?.postMessage(SIGNED_OUT);},
    close(){channel?.close();},
  };
}
