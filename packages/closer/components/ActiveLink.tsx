import Link, { type LinkProps } from 'next/link';
import { useRouter } from 'next/router';

import React, { type ReactElement } from 'react';

interface Props {
  as?: string;
  href: LinkProps['href'];
  children: ReactElement<{ className?: string }>;
}

const ActiveLink = ({ as, href, children }: Props) => {
  const router = useRouter();

  let className = children.props.className || '';
  if (router.asPath === as) {
    className = `${className} active`;
  }

  return (
    <Link href={href} as={as} legacyBehavior>
      {React.cloneElement(children, { className })}
    </Link>
  );
};

export default ActiveLink;
