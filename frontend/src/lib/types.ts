// Domain types mirroring the ClaimAdjudicator contract's view payloads.

export interface Claim {
  id: number;
  claimant: string;
  brand_id: string;
  brand_name: string;
  claim_text: string;
  evidence_cids: string[];
  status: string;
  verdict_bin: number; // 0-4
  verdict_label: string;
  score: number; // 0-100
  verified: boolean;
  rationale: string;
  created_at: string;
  updated_at: string;
  appeals: number;
}

export interface Brand {
  brand_id: string;
  name: string;
  domain: string;
  authorized: string[];
  registered_by: string;
  created_at: string;
  active: boolean;
}

export interface Config {
  owner: string;
  ipfs_gateway: string;
  total_claims: number;
  total_brands: number;
  bin_labels: string[];
  verified_min_bin: number;
}

// The five verdict bins (the credibility spectrum), ordered false -> true.
export interface BinMeta {
  code: number;
  label: string;
  short: string;
  color: string;
  blurb: string;
}

export const BINS: BinMeta[] = [
  {
    code: 0,
    label: "FALSE",
    short: "0–20",
    color: "#E0432B",
    blurb: "Evidence contradicts the claim or is absent.",
  },
  {
    code: 1,
    label: "MISLEADING",
    short: "21–40",
    color: "#E86F2B",
    blurb: "Evidence is cherry-picked, vague, or greenwashing.",
  },
  {
    code: 2,
    label: "UNVERIFIABLE",
    short: "41–60",
    color: "#E0A32B",
    blurb: "Evidence is insufficient to confirm or deny.",
  },
  {
    code: 3,
    label: "MOSTLY TRUE",
    short: "61–80",
    color: "#8CC63F",
    blurb: "Credible evidence largely supports the claim.",
  },
  {
    code: 4,
    label: "TRUE",
    short: "81–100",
    color: "#2BE08B",
    blurb: "Strong, independent evidence fully supports it.",
  },
];

export function binMeta(bin: number): BinMeta {
  return BINS[Math.max(0, Math.min(4, bin))];
}
