import { HeaderMenu } from './HeaderMenu';

interface Props {
  connected: boolean;
  operation: string;
  canSave: boolean;
  canSignOut: boolean;
  onSave: () => void;
  onSignOut: (allDevices: boolean) => void;
}

/** Match the Novel Library's fixed cloud control without importing its storage client. */
export function CloudConnection({ connected, operation, canSave, canSignOut, onSave, onSignOut }: Props) {
  const connection = connected ? 'Connected' : 'Disconnected';
  return (
    <HeaderMenu className="cloud-menu" label={'Cloud settings, ' + connection.toLowerCase()}
      trigger={<span className="cloud-symbol" aria-hidden="true">
        {/* Lucide Cloud, v0.577.0; see THIRD_PARTY_NOTICES.md. */}
        <svg width="27" height="27" viewBox="0 0 24 24" fill="none" stroke="currentColor"
          strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
          <path d="M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z" />
        </svg>
        <span className={'cloud-indicator ' + (connected ? 'connected' : 'disconnected')} />
      </span>}>
      {close => <>
        <h2>Cloud library settings</h2>
        <p className="cloud-settings-state">Connection: <strong>{connection}</strong></p>
        <p role="status">{operation}</p>
        <div className="header-menu-actions">
          <button type="button" disabled={!canSave} onClick={onSave}>Save library</button>
          <button type="button" disabled={!canSignOut} onClick={() => { close(); onSignOut(false); }}>Sign out</button>
          <button type="button" disabled={!canSignOut} onClick={() => { close(); onSignOut(true); }}>Sign out all devices</button>
        </div>
      </>}
    </HeaderMenu>
  );
}
