/**
 * Course tile and hero colours (FR-2.1, NFR-4.2): shades of #0F3590 and #F5925A only.
 * Stored on the course as the key (courses.colour), so ACL picks from this list.
 */
export const COURSE_TONES = {
  navy: {
    bg: "bg-primary-700",
    text: "text-white",
    sub: "text-primary-100",
    ring: "ring-primary-700",
  },
  midnight: {
    bg: "bg-primary-900",
    text: "text-white",
    sub: "text-primary-200",
    ring: "ring-primary-900",
  },
  royal: {
    bg: "bg-primary-500",
    text: "text-white",
    sub: "text-primary-100",
    ring: "ring-primary-500",
  },
  coral: {
    bg: "bg-accent-400",
    text: "text-primary-950",
    sub: "text-primary-900",
    ring: "ring-accent-400",
  },
  ember: {
    bg: "bg-accent-700",
    text: "text-white",
    // accent-100 is 4.43:1 here; accent-50 passes WCAG AA (4.91:1).
    sub: "text-accent-50",
    ring: "ring-accent-700",
  },
} as const;

export type CourseTone = keyof typeof COURSE_TONES;
