import React from 'react';

import dayjs, { type ConfigType } from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';

dayjs.extend(relativeTime);

interface Props {
  time: ConfigType;
}

const TimeSince = ({ time }: Props) => {
  return <span className="time-from-now">{dayjs(time).fromNow()}</span>;
};

export default TimeSince;
