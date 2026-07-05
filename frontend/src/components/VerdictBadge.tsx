import { binMeta } from "../lib/types";

interface Props {
  bin: number;
  score: number;
  verified: boolean;
  big?: boolean;
}

export function VerdictBadge({ bin, score, verified, big }: Props) {
  const meta = binMeta(bin);
  return (
    <span style={{ display: "inline-flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
      <span className={"verdict" + (big ? " big" : "")}>
        <span className="dot" style={{ background: meta.color }} />
        <span className="label" style={{ color: meta.color }}>
          {meta.label}
        </span>
        <span className="score">{score}/100</span>
      </span>
      <span className={"seal" + (verified ? "" : " unverified")}>
        {verified ? "TrueClaim Verified" : "Not Verified"}
      </span>
    </span>
  );
}
