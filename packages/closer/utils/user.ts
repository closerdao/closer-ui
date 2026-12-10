import type { User } from '../contexts/auth/types';
import type { WalletSignature } from './auth';
import { throwApiError, trpc } from './trpc';

type UnlinkWalletInput = Parameters<typeof trpc.user.unlinkWallet.mutate>[0];
type KycInput = Parameters<typeof trpc.user.submitKyc.mutate>[0];

export const touchActivity = async (): Promise<void> => {
  await trpc.user.touchActivity.mutate().catch(throwApiError);
};

// Links the wallet that signed the caller's walletNonce.
export const linkWallet = async (input: WalletSignature): Promise<User> => {
  const user = await trpc.user.linkWallet.mutate(input).catch(throwApiError);
  return user as unknown as User;
};

// An admin removes the wallet of the user with `email`.
export const unlinkWallet = async (
  input?: UnlinkWalletInput,
): Promise<User> => {
  const user = await trpc.user.unlinkWallet
    .mutate(input ?? {})
    .catch(throwApiError);
  return user as unknown as User;
};

export const submitKyc = async (input: KycInput): Promise<User> => {
  const user = await trpc.user.submitKyc.mutate(input).catch(throwApiError);
  return user as unknown as User;
};

// Mails a verify link to the new address.
export const updateEmail = async (email: string): Promise<void> => {
  await trpc.user.updateEmail.mutate({ email }).catch(throwApiError);
};

// Mails a new verify link that brings the person back to `back` once confirmed.
export const resendEmailVerification = async (back: string): Promise<void> => {
  await trpc.user.resendEmailVerification.mutate({ back }).catch(throwApiError);
};

// Texts a verify link to the new number.
export const updatePhone = async (phone: string): Promise<void> => {
  await trpc.user.updatePhone.mutate({ phone }).catch(throwApiError);
};

// Deletes the caller's user and everything they created.
export const deleteAccount = async (): Promise<{ message: string }> => {
  return trpc.user.deleteAccount.mutate().catch(throwApiError);
};
