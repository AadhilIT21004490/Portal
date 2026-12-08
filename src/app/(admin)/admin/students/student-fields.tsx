import { Field } from "@/components/ui/field";
import { SelectField } from "@/components/ui/select-field";
import { COUNTRIES, ID_TYPES, TIME_ZONES, WORK_STATUSES } from "@/lib/registration";
import type { StudentDetailsValues } from "./student-values";

const blank = { value: "", label: "Not given" };

/**
 * Student details ACL can edit (FR-4.2). Used inside the add and edit dialogs.
 * No hooks, so client dialogs can render it.
 */
export function StudentFields({
  values,
  mock,
}: {
  values: StudentDetailsValues;
  /** Show the Mock Interview fields (target role, experience, time zone). */
  mock: boolean;
}) {
  return (
    <>
      <div className="grid gap-4 tab:grid-cols-2">
        <Field label="Full name" name="fullName" defaultValue={values.fullName} required />
        <Field
          label="Email"
          name="email"
          type="email"
          defaultValue={values.email}
          required
          hint="Also the sign-in username"
        />
        <Field
          label="WhatsApp number"
          name="whatsapp"
          type="tel"
          defaultValue={values.whatsapp}
          required
          placeholder="+94 77 123 4567"
          hint="With the country code"
        />
        <SelectField
          label="Country"
          name="country"
          defaultValue={values.country}
          options={[blank, ...COUNTRIES.map((c) => ({ value: c, label: c }))]}
        />
        <Field label="City" name="city" defaultValue={values.city} />
        <SelectField
          label="Working or studying"
          name="workStatus"
          defaultValue={values.workStatus}
          options={[blank, ...WORK_STATUSES]}
        />
        <Field label="Job title" name="jobTitle" defaultValue={values.jobTitle} />
        <Field label="Company" name="company" defaultValue={values.company} />
        <SelectField
          label="ID type"
          name="idType"
          defaultValue={values.idType}
          options={[blank, ...ID_TYPES.map((t) => ({ value: t.value, label: t.label }))]}
        />
        <Field label="ID number" name="idNumber" defaultValue={values.idNumber} />
      </div>
      {mock && (
        <div className="grid gap-4 tab:grid-cols-3">
          <Field label="Target role" name="targetRole" defaultValue={values.targetRole} />
          <Field
            label="Years of experience"
            name="experienceYears"
            inputMode="numeric"
            defaultValue={values.experienceYears}
          />
          <SelectField
            label="Time zone"
            name="timezone"
            defaultValue={values.timezone}
            options={[blank, ...TIME_ZONES]}
          />
        </div>
      )}
    </>
  );
}
