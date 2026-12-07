import { Logo } from "@/components/layout/logo";
import { SiteFooter } from "@/components/layout/site-footer";

/** Public pages: registration forms (FR-16.x). No sign-in needed (FR-16.1). */
export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-3xl items-center px-4">
          <Logo href="https://aclacademysl.com" />
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-3xl flex-1 px-4 py-8">
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}
