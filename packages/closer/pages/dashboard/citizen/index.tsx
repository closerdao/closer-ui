import { useRouter } from 'next/router';

import { useEffect } from 'react';

const CitizenSingularRedirect = () => {
  const router = useRouter();

  const tab = router.query.tab;

  useEffect(() => {
    if (!router.isReady) return;
    if (typeof tab === 'string' && tab) {
      router.replace(`/dashboard/citizens/${tab}`);
      return;
    }
    router.replace('/dashboard/citizens/applications');
  }, [router.isReady, tab]);

  return null;
};

export default CitizenSingularRedirect;
