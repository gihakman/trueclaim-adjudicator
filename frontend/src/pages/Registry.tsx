import { useEffect, useState } from "react";
import { Spectrum } from "../components/Spectrum";
import { binMeta, type Claim } from "../lib/types";
import { fetchClaims, isConfigured } from "../lib/genlayer";
import { NotConfigured } from "../components/NotConfigured";

interface Props {
  go: (hash: string) => void;
}

export function Registry({ go }: Props) {
  const [claims, setClaims] = useState<Claim[] | null>(null);
  const [error, setError] = useState<string>("");

  useEffect(() => {
    if (!isConfigured()) return;
    fetchClaims(0, 100)
      .then(setClaims)
      .catch((e) => setError(String(e?.message ?? e)));
  }, []);

  if (!isConfigured()) return <NotConfigured />;

  return (
    <section>
      <div className="eyebrow">Public record</div>
      <h1>Claim registry</h1>
      <p className="lede">
        Every adjudicated sustainability claim, newest first. Select one to see
        the evidence and the full audit trail.
      </p>

      {error && (
        <div className="notice error" style={{ marginTop: 20 }}>
          Could not load claims: {error}
        </div>
      )}

      {!claims && !error && (
        <p className="loading" style={{ marginTop: 24 }}>
          Reading contract state
        </p>
      )}

      {claims && claims.length === 0 && (
        <div className="notice" style={{ marginTop: 20 }}>
          No claims yet. Be the first to{" "}
          <a
            href="#/submit"
            onClick={(e) => {
              e.preventDefault();
              go("#/submit");
            }}
          >
            submit one
          </a>
          .
        </div>
      )}

      <div className="grid" style={{ marginTop: 24 }}>
        {claims?.map((c) => {
          const meta = binMeta(c.verdict_bin);
          return (
            <div
              key={c.id}
              className="claim-row"
              onClick={() => go(`#/claim/${c.id}`)}
            >
              <div>
                <div className="cid">CLAIM</div>
                <div className="tabular" style={{ fontSize: 20 }}>
                  #{c.id}
                </div>
              </div>
              <div>
                <div className="txt">{c.claim_text}</div>
                <div className="meta" style={{ marginTop: 6 }}>
                  {c.brand_name ? <span className="tag">{c.brand_name}</span> : null}
                  {c.brand_name ? " " : ""}
                  <span style={{ color: meta.color }}>{meta.label}</span>
                  {" · "}
                  {c.score}/100
                  {" · "}
                  {c.evidence_cids.length} evidence
                  {c.appeals > 0 ? ` · ${c.appeals} appeal(s)` : ""}
                </div>
              </div>
              <div style={{ width: 160 }}>
                <Spectrum score={c.score} mini />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
