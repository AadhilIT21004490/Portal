import { notFound } from "next/navigation";
import { findOpenSession } from "@/server/services/registrations";
import { registrationFormProps } from "../../form-props";
import { RegistrationForm } from "../../registration-form";

export async function generateMetadata({ params }: { params: Promise<{ session: string }> }) {
  const s = await findOpenSession((await params).session);
  return { title: s ? `Register: ${s.course.name} ${s.code}` : "Register" };
}

/** Mock Interview registration: session, package 1/2/3, CV and case studies (FR-12.3). */
export default async function RegisterMockPage({
  params,
}: {
  params: Promise<{ session: string }>;
}) {
  const s = await findOpenSession((await params).session);
  if (!s) notFound();
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold text-primary">Register for the {s.course.name}</h1>
      <p className="mb-6 text-sm text-muted">
        {s.code}. Have your ID, CV and payment receipt ready.
      </p>
      <RegistrationForm {...await registrationFormProps(s)} />
    </>
  );
}
