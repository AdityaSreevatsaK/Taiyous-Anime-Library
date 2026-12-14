import { describe, expect, it } from 'vitest';
import { cloudPresentation, type CloudPresentationInput } from './cloudPresentation';

const base: CloudPresentationInput = {
  online: true, needsLogin: false, busy: false, enriching: false,
  dirty: false, saveConflict: false, error: '',
};

describe('cloud presentation', () => {
  it('separates pending work from session connectivity', () => {
    expect(cloudPresentation(base)).toEqual({ connected: true, operation: 'No pending changes' });
    expect(cloudPresentation({ ...base, dirty: true })).toEqual({ connected: true, operation: 'Unsaved changes' });
    expect(cloudPresentation({ ...base, busy: true, dirty: true }).connected).toBe(true);
    expect(cloudPresentation({ ...base, enriching: true }).connected).toBe(true);
  });

  it('keeps offline drafts and session expiry distinct from completed saves', () => {
    expect(cloudPresentation({ ...base, online: false, dirty: true })).toEqual({ connected: false, operation: 'Unsaved changes' });
    expect(cloudPresentation({ ...base, needsLogin: true, dirty: true })).toEqual({ connected: false, operation: 'Sign-in required' });
  });

  it('does not label a write conflict or validation error as a lost session', () => {
    expect(cloudPresentation({ ...base, saveConflict: true, error: 'Conflict', dirty: true })).toEqual({ connected: true, operation: 'Unsaved changes need conflict recovery' });
    expect(cloudPresentation({ ...base, error: 'Invalid edit' })).toEqual({ connected: true, operation: 'Needs attention; see the error message' });
  });
});
