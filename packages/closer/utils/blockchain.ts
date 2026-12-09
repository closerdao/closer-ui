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
type BookedDate = [unknown, number, number, BigNumber, BigNumber];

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

export const multiFetcher =
  (library: Library, abi: ContractInterface) => (argsArray: FetcherArgs[]) => {
    if (!library) {
      throw new Error('Library not available');
    }
    const f = fetcher(library, abi);
    return Promise.all(argsArray.map((args) => f(...args)));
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

export const estimateNeededStakeForNewBooking = ({
  bookedDates,
  bookingYear,
  totalBookingTokenCost,
}: {
  bookedDates: BookedDate[];
  bookingYear: number;
  totalBookingTokenCost: number;
}) => {
  // given the bookedDates is an array of arrays, where
  // bookedDates[i] = [status, year, dayOfYear, price (BigNumber), timestamp(BigNumber)]
  // 1. we construct a Map - stakedByYear, where keys are years and values are the total price of bookings for that year in BigNumber
  // 2. we find how much tokens user spent already in the current year - currentYearStake
  // 3. we find the max stake among all years - maxStake
  // 4. we calculate how much tokens user needs to stake for the new booking
  // 5. we return either 0 if user already spent more than the max stake in the current year,
  // or the difference between bookingCost, maxStake and currentYearStake

  if (!bookedDates || !bookingYear || !totalBookingTokenCost) {
    console.error('Missing parameters in estimateNeededStakeForNewBooking');
    return null;
  }

  const stakedByYear = bookedDates.reduce((acc, curr) => {
    const year = curr[1];
    const price = curr[3];
    const yearStake = acc.get(year);
    if (yearStake) {
      acc.set(year, yearStake.add(price));
    } else {
      acc.set(year, price);
    }
    return acc;
  }, new Map<number, BigNumber>());

  const currentYearStake = formatBigNumberForDisplay(
    stakedByYear.get(bookingYear),
    18,
  );

  const maxStakeBigNum = [...stakedByYear.values()].reduce((acc, curr) => {
    return acc.gt(curr) ? acc : curr;
  }, BigNumber.from(0));
  const maxStake = formatBigNumberForDisplay(maxStakeBigNum, 18);

  const tokensToStake = Math.max(
    totalBookingTokenCost - Math.max(maxStake ?? 0, currentYearStake ?? 0),
    0,
  );

  return tokensToStake;
};
