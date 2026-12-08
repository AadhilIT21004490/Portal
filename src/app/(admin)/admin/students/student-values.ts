/** Form values for the student details dialogs. Plain module so servers and clients share it. */
export interface StudentDetailsValues {
  fullName: string;
  email: string;
  whatsapp: string;
  country: string;
  city: string;
  workStatus: string;
  jobTitle: string;
  company: string;
  idType: string;
  idNumber: string;
  timezone: string;
  targetRole: string;
  experienceYears: string;
}

export const EMPTY_STUDENT: StudentDetailsValues = {
  fullName: "",
  email: "",
  whatsapp: "",
  country: "Sri Lanka",
  city: "",
  workStatus: "",
  jobTitle: "",
  company: "",
  idType: "",
  idNumber: "",
  timezone: "",
  targetRole: "",
  experienceYears: "",
};

export function studentValues(s: {
  fullName: string;
  email: string;
  whatsapp: string;
  country: string | null;
  city: string | null;
  workStatus: string | null;
  jobTitle: string | null;
  company: string | null;
  idType: string | null;
  idNumber: string | null;
  timezone: string | null;
  targetRole: string | null;
  experienceYears: number | null;
}): StudentDetailsValues {
  return {
    fullName: s.fullName,
    email: s.email,
    whatsapp: s.whatsapp,
    country: s.country ?? "",
    city: s.city ?? "",
    workStatus: s.workStatus ?? "",
    jobTitle: s.jobTitle ?? "",
    company: s.company ?? "",
    idType: s.idType ?? "",
    idNumber: s.idNumber ?? "",
    timezone: s.timezone ?? "",
    targetRole: s.targetRole ?? "",
    experienceYears: s.experienceYears == null ? "" : String(s.experienceYears),
  };
}

/** Field errors joined into the dialog message (FormDialog shows one message). */
export function resultMessage(r: {
  ok: boolean;
  error?: string;
  fieldErrors?: Record<string, string>;
}) {
  const fields = Object.values(r.fieldErrors ?? {});
  return fields.length ? fields.join(" · ") : (r.error ?? "Something went wrong");
}
