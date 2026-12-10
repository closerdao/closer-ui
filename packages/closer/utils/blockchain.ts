import {
  BigNumber,
  type BigNumberish,
  Contract,
  type ContractInterface,
  type providers,
  utils,
} from 'ethers';
import { formatUnits, isAddress } from 'ethers/lib/utils.js';

import { blockchainConfig } from '../config_blockchain';

const { BLOCKCHAIN_DAO_TOKEN, BLOCKCHAIN_DAO_TOKEN_ABI } = blockchainConfig;

type Library = providers.Web3Provider | null | undefined;
type FetcherArgs = [string, string, ...unknown[]];

export const fetcher =
  (library: Library, abi: ContractInterface) =>
  (...args: FetcherArgs): unknown => {
    if (!library) {
      throw new Error('Library not available');
    }
    const [arg1, arg2, ...params] = args;
    //contract call
    if (isAddress(arg1)) {
      const address = arg1;
      const method = arg2;
      const contract = new Contract(address, abi, library.getSigner());
      const res = contract[method](...params);
      return res;
    }
    //eth call
    const method = arg1;
    return (
      library as unknown as Record<string, (...callArgs: unknown[]) => unknown>
    )[method](arg2, ...params);
  };

export function formatBigNumberForDisplay(
  bigNumber: unknown,
  tokenDecimals: number,
  displayDecimals = 0,
): number | null {
  if (displayDecimals > 5 || displayDecimals > tokenDecimals) {
    //Prevent overflow errors
    throw new Error('Too many decimals');
  }
  if (BigNumber.isBigNumber(bigNumber)) {
    return Number(formatUnits(bigNumber, tokenDecimals));
  } else return null;
}

//Expects BigNumber for amount
export async function sendDAOToken(
  library: Library,
  toAddress: string,
  amount: BigNumberish,
) {
  if (!library || !toAddress) {
    return;
  }

  const DAOTokenContract = new Contract(
    BLOCKCHAIN_DAO_TOKEN.address,
    BLOCKCHAIN_DAO_TOKEN_ABI,
    library.getSigner(),
  );

  const txData = DAOTokenContract.interface.encodeFunctionData('transfer', [
    utils.getAddress(toAddress),
    amount,
  ]);
  const tx = await DAOTokenContract.signer.sendTransaction({
    to: DAOTokenContract.address,
    data: txData,
  });

  await tx.wait();
  return tx;
}
