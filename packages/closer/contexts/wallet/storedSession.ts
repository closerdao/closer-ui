// AppKit's own localStorage keys for a live session, read without loading AppKit.
const CONNECTOR_KEY = '@appkit/eip155:connected_connector_id';
const STATUS_KEY = '@appkit/connection_status';

export const hasStoredWalletSession = (): boolean => {
  try {
    return (
      Boolean(localStorage.getItem(CONNECTOR_KEY)) ||
      localStorage.getItem(STATUS_KEY) === 'connected'
    );
  } catch {
    return false;
  }
};
