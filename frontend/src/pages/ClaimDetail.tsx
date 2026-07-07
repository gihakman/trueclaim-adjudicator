import { useEffect, useState } from "react";
import { Spectrum } from "../components/Spectrum";
import { VerdictBadge } from "../components/VerdictBadge";
import type { Claim } from "../lib/types";
import {
  challengeClaim,
  fetchClaim,
  IPFS_GATEWAY,
  isConfigured,
} from "../lib/genlayer";
import { useWallet } from "../lib/wallet";
import { NotConfigured } from "../components/NotConfigured";

interface Props {
  claimId: number;
}

export function ClaimDetail({ claimId }: Props) {
  const { wallet, connect } = useWallet();
  const [claim, setClaim] = useState<Claim | null>(null);
  const [error, setError] = useState("");
  const [extra, setExtra] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");

  async function load() {
    setError("");
    try {
      setClaim(await fetchClaim(claimId));
    } catch (e: any) {
      setError(String(e?.message ?? e));
    }
  }

  useEffect(() => {
    if (isConfigured()) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [claimId]);

  if (!isConfigured()) return <NotConfigured />;

  async function onChallenge() {
    setStatus("");
    const cids = extra
      .split(/[\s,]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    if (cids.length === 0) {
      setStatus("Add at least one new evidence CID to appeal.");
      return;
    }
    setBusy(true);
    try {
      const w = wallet ?? (await connect());
      if (!w) {
        setStatus("Connect a wallet to appeal.");
        return;
      }
      setStatus("Submitting appeal. Validators are re-adjudicating the claim.");
      await challengeClaim(w, claimId, cids);
      setStatus("Appeal accepted. Reloading the updated verdict.");
      setExtra("");
      await load();
    } catch (e: any) {
      setStatus("Error: " + String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  if (error)
    return (
      <section>
        <div className="notice error">Could not load claim #{claimId}: {error}</div>
      </section>
    );

  if (!claim)
    return (
      <section>
        <p className="loading">Reading claim #{claimId}</p>
      </section>
    );

  return (
    <section>
      <div className="eyebrow">Claim #{claim.id}</div>
      <h1 style={{ fontSize: "1.9rem" }}>{claim.claim_text}</h1>

      <div style={{ marginTop: 16 }}>
        <VerdictBadge
          bin={claim.verdict_bin}
          score={claim.score}
          verified={claim.verified}
          big
        />
      </div>

      <div className="panel" style={{ marginTop: 24 }}>
        <Spectrum score={claim.score} />
      </div>

      <div className="grid cols-2" style={{ marginTop: 24 }}>
        <div className="panel">
          <div className="eyebrow" style={{ marginBottom: 12 }}>
            Rationale
          </div>
          <p style={{ margin: 0 }}>
            {claim.rationale || <span className="faint">No rationale recorded.</span>}
          </p>
        </div>
        <div className="panel">
          <div className="eyebrow" style={{ marginBottom: 12 }}>
            Record
          </div>
          <dl className="kv">
            <dt>Brand</dt>
            <dd>
              {claim.brand_name || claim.brand_id || "n/a"}
              {claim.brand_id ? (
                <span className="mono faint" style={{ fontSize: 12 }}>
                  {" "}
                  ({claim.brand_id})
                </span>
              ) : null}
            </dd>
            <dt>Claimant</dt>
            <dd className="mono">{claim.claimant}</dd>
            <dt>Status</dt>
            <dd className="mono">{claim.status}</dd>
            <dt>Appeals</dt>
            <dd className="tabular">{claim.appeals}</dd>
            <dt>Submitted</dt>
            <dd className="mono">{claim.created_at}</dd>
            <dt>Updated</dt>
            <dd className="mono">{claim.updated_at}</dd>
          </dl>
        </div>
      </div>

      <div className="panel" style={{ marginTop: 24 }}>
        <div className="eyebrow" style={{ marginBottom: 12 }}>
          Evidence ({claim.evidence_cids.length})
        </div>
        {claim.evidence_cids.length === 0 && (
          <p className="faint" style={{ margin: 0 }}>
            No evidence CIDs recorded.
          </p>
        )}
        <div className="grid">
          {claim.evidence_cids.map((cid) => (
            <div
              key={cid}
              style={{
                display: "flex",
                justifyContent: "space-between",
                gap: 12,
                borderBottom: "1px solid var(--line)",
                paddingBottom: 8,
              }}
            >
              <span className="mono" style={{ wordBreak: "break-all", fontSize: 13 }}>
                {cid}
              </span>
              <a
                href={IPFS_GATEWAY + cid}
                target="_blank"
                rel="noreferrer"
                className="tag"
              >
                open ↗
              </a>
            </div>
          ))}
        </div>
      </div>

      <div className="panel" style={{ marginTop: 24 }}>
        <div className="eyebrow" style={{ marginBottom: 12 }}>
          Challenge this verdict
        </div>
        <p className="muted" style={{ marginTop: 0 }}>
          Submit new evidence CIDs. The contract re-adjudicates over the original
          plus the new documents and updates the verdict on-chain.
        </p>
        <label htmlFor="extra">New evidence CIDs</label>
        <textarea
          id="extra"
          rows={3}
          placeholder="QmNewLabReport...  QmWhistleblowerDoc..."
          value={extra}
          onChange={(e) => setExtra(e.target.value)}
        />
        <div style={{ marginTop: 14, display: "flex", gap: 12, alignItems: "center" }}>
          <button className="btn" onClick={onChallenge} disabled={busy}>
            {busy ? "Adjudicating…" : "Submit appeal"}
          </button>
          {wallet && (
            <span className="pill-addr">
              {wallet.address.slice(0, 6)}…{wallet.address.slice(-4)}
            </span>
          )}
        </div>
        {status && (
          <div
            className={
              "notice " +
              (status.startsWith("Error")
                ? "error"
                : status.startsWith("Appeal accepted")
                  ? "ok"
                  : "")
            }
            style={{ marginTop: 14 }}
          >
            {status}
          </div>
        )}
      </div>
    </section>
  );
}
