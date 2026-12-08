/** Finance constants shared by forms and the server (FR-8.1). */

/** The fixed list of 12 expense categories (FR-8.1). Stored as written here. */
export const EXPENSE_CATEGORIES = [
  "Facebook & Instagram ads",
  "Google & other online ads",
  "Other marketing",
  "Rent",
  "Utilities",
  "Internet & phone",
  "Software & subscriptions",
  "Furniture & equipment",
  "Lecturer & interviewer fees",
  "Staff salaries",
  "Bank charges",
  "Other",
] as const;
export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number];

export const EXPENSE_METHODS = [
  "Bank transfer",
  "Card",
  "Cash",
  "Online banking",
  "Cheque",
] as const;
