import { FC } from 'react';

import { useConfig } from '../hooks/useConfig';
import LogoView from './LogoView';

const Logo: FC = () => {
  const config = useConfig() || {};
  if (config?._configLoaded === false) return <div />;
  return <LogoView config={config} />;
};

export default Logo;
