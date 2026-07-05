import { BINS } from "../lib/types";

interface Props {
  score: number; // 0-100
  mini?: boolean;
}

// The credibility spectrum: the product's signature element. A measured
// red -> amber -> green scale with a needle at the claim's score.
export function Spectrum({ score, mini }: Props) {
  const clamped = Math.max(0, Math.min(100, score));
  return (
    <div
      className={"spectrum" + (mini ? " mini" : "")}
      style={{ ["--marker" as any]: `${clamped}%` }}
      role="img"
      aria-label={`Credibility score ${clamped} of 100`}
    >
      <div className="bar">
        {BINS.map((b) => (
          <i key={b.code} style={{ background: b.color }} />
        ))}
        <span className="needle" />
      </div>
      {!mini && (
        <div className="scale">
          {BINS.map((b) => (
            <span key={b.code}>{b.label}</span>
          ))}
        </div>
      )}
    </div>
  );
}
