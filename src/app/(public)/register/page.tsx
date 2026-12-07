import { PagePlaceholder } from "@/components/layout/page-placeholder";

export const metadata = { title: "Register" };

/**
 * Each batch gets its own link, /register/[course]/[batch], built in Phase 3.
 * This index page only proves the public layout.
 */
export default function RegisterIndex() {
  return (
    <PagePlaceholder
      title="Register for an ACL course"
      phase={3}
      requirements="FR-16.1 to FR-16.9, FR-12.3"
      description="Use the registration link ACL shared for your batch."
    />
  );
}
