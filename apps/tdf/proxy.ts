export { appRouterHomeMiddleware as proxy } from 'closer/next/appRouterHomeMiddleware';

export const config = {
  // Keep identical to APP_ROUTER_HOME_MATCHER in closer/next/appRouterHomeMiddleware:
  // Next needs static literals here, so it cannot be imported.
  matcher: ['/', '/ingest/:path*', '/((?!_next/|ingest/).*/)'],
};
