import { FC } from 'react';

import { useConfig } from 'closer/hooks/useConfig';

import { FooterView } from './FooterView';

export const Footer: FC = () => <FooterView config={useConfig() || {}} />;
