/** Thin banner on dev and staging so test data is never mistaken for production. */
export function EnvBanner() {
  const env = process.env.NEXT_PUBLIC_APP_ENV ?? "dev";
  if (env === "production") return null;
  return (
    <div
      data-env-banner
      className="bg-accent-400 px-4 py-1 text-center text-xs font-semibold tracking-wide text-primary-950 uppercase"
    >
      {env} environment · test data only
    </div>
  );
}
