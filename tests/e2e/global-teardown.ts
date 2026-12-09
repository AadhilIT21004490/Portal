import { archiveCourseByCode, liveTestCourseCodes } from "./helpers";

/**
 * Each test archives its own course, but a run that is stopped part-way leaves
 * them on the dashboard. This archives every live "E2E ..." course after a run.
 */
export default async function globalTeardown() {
  const codes = await liveTestCourseCodes();
  for (const code of codes) await archiveCourseByCode(code);
  if (codes.length) console.log(`Archived ${codes.length} leftover test course(s).`);
}
