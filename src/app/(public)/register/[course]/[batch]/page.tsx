import { notFound } from "next/navigation";
import { findOpenBatch } from "@/server/services/registrations";
import { registrationFormProps } from "../../form-props";
import { RegistrationForm } from "../../registration-form";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ course: string; batch: string }>;
}) {
  const { course, batch } = await params;
  const b = await findOpenBatch(course, batch);
  return { title: b ? `Register: ${b.course.name} ${b.code}` : "Register" };
}

/** Public registration for one batch (FR-16.1 to FR-16.8). The link carries the course and batch. */
export default async function RegisterBatchPage({
  params,
}: {
  params: Promise<{ course: string; batch: string }>;
}) {
  const { course, batch } = await params;
  const b = await findOpenBatch(course, batch);
  if (!b) notFound();
  return (
    <>
      <h1 className="mb-1 text-2xl font-semibold text-primary">Register for {b.course.name}</h1>
      <p className="mb-6 text-sm text-muted">
        It takes about 5 minutes. Have your ID and payment receipt ready.
      </p>
      <RegistrationForm {...await registrationFormProps(b)} />
    </>
  );
}
