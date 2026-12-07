/**
 * ACL contact details for the footer (FR-14.2, FR-15.11).
 * From Phase 1 these come from the settings table (FR-14.1); these values are the defaults.
 * Social URLs are empty until ACL supplies them; an empty URL renders as plain text.
 */
export const ACL_CONTACT = {
  whatsapp: "+94 76 313 6718",
  email: "admin@aclacademysl.com",
  website: "https://aclacademysl.com",
  websiteLabel: "aclacademysl.com",
  facebook: "",
  linkedin: "",
  instagram: "",
} as const;
