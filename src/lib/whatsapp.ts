/**
 * WhatsApp click-to-chat links (FR-17.3, FR-18.2).
 * Numbers should be stored with their country code. A number that starts with a
 * single 0 is treated as a Sri Lankan local number (+94).
 */

export function normaliseWhatsAppNumber(phone: string): string {
  let digits = phone.replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  else if (digits.startsWith("0")) digits = `94${digits.slice(1)}`;
  return digits;
}

export function whatsappLink(phone: string, message?: string): string {
  const base = `https://wa.me/${normaliseWhatsAppNumber(phone)}`;
  return message ? `${base}?text=${encodeURIComponent(message)}` : base;
}
