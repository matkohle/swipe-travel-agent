/*
 * Partner links, switched off. While PARTNERS is empty every link stays as it is
 * and no disclosure is shown. Do not add a partner while Drift runs on the Vercel
 * Hobby plan, which is for non-commercial use, or before the partner's terms are met.
 * Partners never influence which trips are shown, their order or their prices.
 */
export interface Partner {
  name: string;
  /** Exact host names, e.g. "www.example-stays.com". */
  hosts: string[];
  /** What the partner wants added to a link, from their documentation. */
  params: Record<string, string>;
}

export const PARTNERS: Partner[] = [];

export interface OutgoingLink {
  url: string;
  /** Set when Drift may earn something, which has to be said next to the link. */
  partner?: string;
}

export function outgoingLink(url: string, partners = PARTNERS): OutgoingLink {
  if (partners.length === 0) return { url };
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { url };
  }
  const partner =
    parsed.protocol === "https:"
      ? partners.find(({ hosts }) => hosts.includes(parsed.hostname))
      : undefined;
  if (!partner) return { url };
  for (const [key, value] of Object.entries(partner.params)) parsed.searchParams.set(key, value);
  return { url: parsed.toString(), partner: partner.name };
}
