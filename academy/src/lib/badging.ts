import { config } from "./config";

export type CatalogEntry = { id: string; name: string; metal?: string };

const FALLBACK_ROLES: CatalogEntry[] = [
  { id: "AE", name: "Account Executive" },
  { id: "SE", name: "Sales Engineer" },
  { id: "SA", name: "Solutions Architect" },
  { id: "SWE", name: "Software Engineer" },
  { id: "AIOM", name: "AI Outcomes Manager" },
  { id: "AISM", name: "AI Success Manager" },
];
const FALLBACK_TIERS: CatalogEntry[] = [
  { id: "foundations", name: "Foundations", metal: "Bronze" },
  { id: "practitioner", name: "Practitioner", metal: "Silver" },
  { id: "professional", name: "Professional", metal: "Gold" },
  { id: "expert", name: "Expert", metal: "Platinum" },
];

export async function getBadgeCatalog(): Promise<{
  roles: CatalogEntry[];
  tiers: CatalogEntry[];
  online: boolean;
}> {
  try {
    const res = await fetch(`${config.badgeSvc}/api/catalog`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) throw new Error();
    const cat = await res.json();
    return {
      roles: cat.ROLES ?? cat.roles ?? FALLBACK_ROLES,
      tiers: cat.TIERS ?? cat.tiers ?? FALLBACK_TIERS,
      online: true,
    };
  } catch {
    return { roles: FALLBACK_ROLES, tiers: FALLBACK_TIERS, online: false };
  }
}

export const badgeEmbedUrl = (params: {
  role: string; tier: string; recipient?: string | null; title?: string | null;
  /** rest tilted up-and-left with the foil shine visible (gallery tiles) */
  pose?: boolean;
}) => {
  const q = new URLSearchParams({ role: params.role, tier: params.tier });
  if (params.recipient) q.set("recipient", params.recipient);
  if (params.title) q.set("title", params.title);
  if (params.pose) q.set("pose", "1");
  return `${config.badgeSvc}/embed?${q}`;
};

export const certImageUrl = (params: {
  role: string; tier: string; recipient: string; credentialId: string; pathName?: string | null;
}) => {
  const q = new URLSearchParams({
    role: params.role, tier: params.tier,
    recipient: params.recipient, credentialId: params.credentialId,
  });
  if (params.pathName) q.set("pathName", params.pathName);
  return `${config.badgeSvc}/cert.svg?${q}`;
};
