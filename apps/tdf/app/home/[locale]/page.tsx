import { FooterView } from '@/components/Footer/FooterView';

import { createHomeRoute } from 'closer/appRouter/HomePage';

const home = createHomeRoute({ locales: ['en', 'pt'], Footer: FooterView });

// Must be literals for Next; keep equal to REVALIDATE_SECONDS in closer/appRouter/server.
export const revalidate = 300;
export const dynamicParams = false;
export const generateStaticParams = home.generateStaticParams;
export const generateMetadata = home.generateMetadata;
export default home.Page;
