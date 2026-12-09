import React from 'react';

import { cdn } from '../utils/cdn';

/*
  Photo sizes:
    profile-sm
    profile-lg
    post-md
    place-lg
    max-lg
    max-xl
*/

interface Props {
  id?: string | string[] | null;
  className?: string;
  size?: string;
  title?: string;
  cover?: boolean;
  rounded?: boolean;
  photoUrl?: string;
}

const Photo = ({
  id,
  className = '',
  size = 'sm',
  title,
  cover = true,
  rounded,
  photoUrl,
}: Props) => {
  const placeholder = '/images/profile-placeholder.png';
  const url = photoUrl
    ? photoUrl
    : id
      ? `${cdn}${id}-profile-${size}.jpg`
      : placeholder;

  return (
    <span
      className={`${className} inline-flex justify-center items-center text-center ${
        rounded ? 'rounded-full overflow-hidden' : ''
      }`}
      title={title}
    >
      {url && (
        <img
          className={cover ? 'relative z-10 object-contain w-full h-full' : ''}
          src={url}
          alt={title}
          title={title}
        />
      )}
    </span>
  );
};

export default Photo;
