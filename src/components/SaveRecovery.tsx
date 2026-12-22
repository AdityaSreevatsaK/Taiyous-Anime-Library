import type {SaveFailure} from '../domain/saveRecovery';

interface Props {
  problem:'sign-in'|'conflict'|'failed';
  failure:SaveFailure|null;
  saving:boolean;
  disabled:boolean;
  onRetry:()=>void;
  onExport:()=>void;
  onReload:()=>void;
}
/** Stays near the top of the viewport until the draft is saved or deliberately replaced. */
export function SaveRecovery({problem,failure,saving,disabled,onRetry,onExport,onReload}:Props){
  const heading=problem==='sign-in'?'Sign in to save your changes':problem==='conflict'?'Recover unsaved changes':'Changes not saved';
  return <section className="save-recovery" aria-label="Save status">
    <div role="alert">
      <h2>{heading}</h2>
      {problem==='sign-in'?<p>Your session has ended. Unsaved changes are still in this tab. Sign in again in a new tab, then return here and retry the save.{failure&&' '+failure.message}</p>
        :problem==='conflict'?<p>Your draft has not been discarded. Overlapping changes or repeated concurrent saves need your review. Export it before reloading.</p>
        :<p>{failure?.message} {failure?.retryAt==null?'Automatic retries have stopped until your next edit.':'Your changes are still in this tab and will be retried automatically.'}</p>}
    </div>
    <div className="journal-toolbar">
      {problem==='sign-in'&&<a className="primary-action" href="/api/auth/login" target="_blank" rel="noopener noreferrer">Sign in again (new tab)</a>}
      {problem!=='conflict'&&<button type="button" disabled={disabled} onClick={onRetry}>{saving?'Saving…':'Retry save'}</button>}
      <button type="button" onClick={onExport}>Export unsaved draft</button>
      {problem==='conflict'&&<button type="button" disabled={disabled} onClick={onReload}>Reload saved library</button>}
    </div>
  </section>;
}
