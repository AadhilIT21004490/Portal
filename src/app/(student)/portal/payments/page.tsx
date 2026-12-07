import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const metadata = { title: "My payments" };

export default function Page() {
  return <PagePlaceholder title="My payments" phase={6} requirements="FR-15.3, FR-15.4, FR-15.5" />;
}
