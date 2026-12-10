import { useDisconnect } from '@reown/appkit/react';

import { useAuth } from '../contexts/auth';
import { unlinkWallet } from '../utils/user';
import WalletDisplay from './display/walletDisplay';

const ConnectedWallet = () => {
  const { user, refetchUser } = useAuth();
  const isAdmin = user?.roles.includes('admin');
  const { disconnect: disconnectWallet } = useDisconnect();

  const disconnect = async (email: string) => {
    try {
      await unlinkWallet({ email });
      await refetchUser();
    } catch (e) {
      console.error('error on unlinking the wallet', e);
    }
    try {
      await disconnectWallet();
    } catch (e) {
      console.error('error on disconnecting the wallet', e);
    }
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <h3 className="font-medium text-sm text-gray-700">Connected wallet</h3>
        {user && isAdmin && (
          <button
            className="text-xs text-gray-500 hover:text-gray-700 underline"
            onClick={() => disconnect(user.email)}
          >
            Disconnect
          </button>
        )}
      </div>
      <WalletDisplay address={user?.walletAddress || ''} />
    </div>
  );
};

export default ConnectedWallet;
