import { createContext, useContext } from 'react';

export const FirstStepsReadOnlyContext = createContext(false);

export const useFirstStepsReadOnly = () =>
  useContext(FirstStepsReadOnlyContext);
