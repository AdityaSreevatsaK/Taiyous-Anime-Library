/** Connection and operation state are independent: a valid session is not a save receipt. */
export type CloudPresentationInput = {
  online: boolean;
  needsLogin: boolean;
  busy: boolean;
  enriching: boolean;
  dirty: boolean;
  saveConflict: boolean;
  error: string;
};

export function cloudPresentation(state: CloudPresentationInput) {
  // The private shell is rendered only after an authenticated snapshot has loaded.
  // This is session/network availability, not a new health probe or write guarantee.
  const connected = state.online && !state.needsLogin;
  const operation = state.needsLogin ? 'Sign-in required'
    : state.saveConflict ? 'Unsaved changes need conflict recovery'
    : state.error ? 'Needs attention; see the error message'
    : state.enriching ? 'Metadata maintenance in progress'
    : state.busy ? 'Saving or refreshing library…'
    : state.dirty ? 'Unsaved changes'
    : 'No pending changes';
  return { connected, operation };
}
