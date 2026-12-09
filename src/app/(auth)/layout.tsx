import { Logo } from "@/components/layout/logo";
import { SiteFooter } from "@/components/layout/site-footer";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <main
        id="main"
        className="flex flex-1 items-start justify-center px-4 py-10 tab:items-center"
      >
        <div className="w-full max-w-sm">
          <Logo size="lg" className="mb-6 justify-center" />
          <div className="rounded-2xl border border-line bg-white p-6 shadow-sm">{children}</div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
