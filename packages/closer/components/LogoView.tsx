import Image from 'next/image';
import Link from 'next/link';

import { FC } from 'react';

type LogoConfig = {
  APP_NAME?: string;
  LOGO_HEADER?: string;
  PLATFORM_NAME?: string;
};

/** Context-free, so the App Router header can render it on the server. */
const LogoView: FC<{ config: LogoConfig }> = ({ config }) => {
  const APP_NAME = config.APP_NAME ?? '';
  const LOGO_HEADER = config.LOGO_HEADER ?? '';
  const PLATFORM_NAME = config.PLATFORM_NAME ?? '';

  // The logo's aspect ratio is unknown, so the height is fixed and `sizes` caps the fetched width.
  const headerImage = (
    <Image
      src={LOGO_HEADER}
      alt={PLATFORM_NAME}
      width={0}
      height={0}
      sizes="240px"
      loading="eager"
      className="h-12 w-auto object-cover object-left"
    />
  );

  return PLATFORM_NAME !== '[object Object]' ? (
    <Link href="/" className="block ">
      {LOGO_HEADER ? (
        <>
          {APP_NAME === 'closer' && (
            <div className="w-[240px] sm:w-full flex items-center ">
              {/* The source is square; sized to fit the h-20 nav bar with its p-4. */}
              <Image
                src={LOGO_HEADER}
                alt={PLATFORM_NAME}
                width={64}
                height={64}
                className="h-12 w-12 shrink-0 object-contain"
              />
              <div className="tracking-tight text-2xl font-medium leading-none">
                {PLATFORM_NAME}
              </div>
            </div>
          )}
          {APP_NAME === 'lios' && (
            <div className="overflow-hidden w-[60px] sm:w-full">
              {headerImage}
            </div>
          )}
          {APP_NAME !== 'lios' && APP_NAME !== 'closer' && headerImage}
        </>
      ) : (
        <div className="font-normal text-4xl tracking-wider">
          {PLATFORM_NAME}
        </div>
      )}
    </Link>
  ) : (
    <div></div>
  );
};

export default LogoView;
