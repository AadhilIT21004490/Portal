/**
 * Shared Sentry options (NFR-6.5). Personal data stays out of Sentry (NFR-1.7):
 * no request bodies (registration forms carry ID numbers), cookies, headers,
 * query strings or user info.
 */
export function sentryOptions(dsn: string) {
  return {
    dsn,
    environment: process.env.NEXT_PUBLIC_APP_ENV ?? "dev",
    tracesSampleRate: 0.1,
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
    },
  };
}
