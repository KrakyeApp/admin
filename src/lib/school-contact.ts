import type { SchoolContact } from '@/lib/api-client';

/**
 * How a school is reached, for the letterhead of the report card and every downloaded document:
 * the address on one line, then phone, WhatsApp (when it isn't the same number) and email.
 * Only what the school has filled in (Settings → School Details).
 */
export function schoolContactLines(contact: SchoolContact | null | undefined): string[] {
  if (!contact) return [];
  const phone = contact.phone?.trim();
  const whatsapp = contact.whatsapp?.trim();
  const sameNumber = Boolean(phone && whatsapp && phone.replace(/\D/g, '') === whatsapp.replace(/\D/g, ''));
  const reach = [
    phone ? `${sameNumber ? 'Tel & WhatsApp' : 'Tel'}: ${phone}` : null,
    whatsapp && !sameNumber ? `WhatsApp: ${whatsapp}` : null,
    contact.email?.trim() ? `Email: ${contact.email.trim()}` : null,
  ].filter(Boolean);
  return [contact.address?.trim() || null, reach.length ? reach.join('  ·  ') : null].filter(
    (line): line is string => Boolean(line),
  );
}
