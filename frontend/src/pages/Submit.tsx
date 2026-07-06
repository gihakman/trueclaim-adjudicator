import { useEffect, useState } from "react";
import type { Brand } from "../lib/types";
import {
  connectWallet,
  fetchBrands,
  isAuthorized,
  submitClaim,
  isConfigured,
  type Wallet,
} from "../lib/genlayer";
import { NotConfigured } from "../components/NotConfigured";

interface Props {
  go: (hash: string) => void;
}

export function Submit({ go }: Props) {
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [brandId, setBrandId] = useState("");
  const [authorized, setAuthorized] = useState<boolean | null>(null);
  const [claimText, setClaimText] = useState("");
  const [cidText, setCidText] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [tx, setTx] = useState("");

  useEffect(() => {
    if (isConfigured()) fetchBrands(0, 200).then(setBrands).catch(() => {});
  }, []);

  useEffect(() => {
    setAuthorized(null);
    if (wallet && brandId) {
      isAuthorized(brandId, wallet.address).then(setAuthorized).catch(() => {});
    }
  }, [wallet, brandId]);

  if (!isConfigured()) return <NotConfigured />;

  async function onConnect() {
    setStatus("");
    try {
      setWallet(await connectWallet());
    } catch (e: any) {
      setStatus("Error: " + String(e?.message ?? e));
    }
  }

  async function onSubmit() {
    setStatus("");
    setTx("");
    if (!brandId) return setStatus("Select the brand this claim is about.");
    const text = claimText.trim();
    const cids = cidText.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
    if (!text) return setStatus("Enter the sustainability claim.");
    if (cids.length === 0)
      return setStatus("Add at least one evidence CID (pinned to IPFS).");

    setBusy(true);
    try {
      let w = wallet;
      if (!w) {
        w = await connectWallet();
        setWallet(w);
      }
      setStatus(
        "Submitting. Validators are fetching the evidence and adjudicating the claim. This takes a moment.",
      );
      const hash = await submitClaim(w, brandId, text, cids);
      setTx(hash);
      setStatus("Claim adjudicated and recorded on-chain.");
      setClaimText("");
      setCidText("");
    } catch (e: any) {
      setStatus("Error: " + String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <div className="eyebrow">For authorized brand accounts</div>
      <h1>Submit a claim for verification</h1>
      <p className="lede">
        Select your brand, state the claim exactly as it appears on your product
        or site, and list the evidence that backs it. Only wallets a brand has
        authorized can submit for that brand. Register a brand and authorize a
        wallet on the{" "}
        <a
          href="#/brands"
          onClick={(e) => {
            e.preventDefault();
            go("#/brands");
          }}
        >
          Brands
        </a>{" "}
        page first.
      </p>

      <div className="panel" style={{ marginTop: 24 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
          <div className="eyebrow" style={{ margin: 0 }}>
            Wallet
          </div>
          {wallet ? (
            <span className="pill-addr">
              connected {wallet.address.slice(0, 6)}…{wallet.address.slice(-4)}
            </span>
          ) : (
            <button className="btn ghost" onClick={onConnect}>
              Connect wallet
            </button>
          )}
        </div>

        <label htmlFor="brand">Brand</label>
        {brands.length === 0 ? (
          <p className="faint" style={{ fontSize: 13, margin: 0 }}>
            No brands registered yet. Register one on the Brands page.
          </p>
        ) : (
          <select
            id="brand"
            value={brandId}
            onChange={(e) => setBrandId(e.target.value)}
            style={{
              width: "100%",
              background: "var(--ink)",
              border: "1px solid var(--line-strong)",
              borderRadius: "var(--radius)",
              color: "var(--fg)",
              fontFamily: "var(--mono)",
              fontSize: 14,
              padding: "10px 12px",
            }}
          >
            <option value="">Select a brand…</option>
            {brands.map((b) => (
              <option key={b.brand_id} value={b.brand_id}>
                {b.name} ({b.brand_id}){b.active ? "" : " (inactive)"}
              </option>
            ))}
          </select>
        )}

        {wallet && brandId && authorized === false && (
          <div className="notice error" style={{ marginTop: 12 }}>
            This wallet is not authorized to submit for {brandId}. Ask an attestor
            to authorize it on the Brands page.
          </div>
        )}
        {wallet && brandId && authorized === true && (
          <div className="notice ok" style={{ marginTop: 12 }}>
            Authorized to submit for {brandId}.
          </div>
        )}

        <label htmlFor="claim">Sustainability claim</label>
        <textarea
          id="claim"
          rows={2}
          placeholder="Our packaging is made from 100% post-consumer recycled plastic."
          value={claimText}
          onChange={(e) => setClaimText(e.target.value)}
        />

        <label htmlFor="cids">Evidence CIDs (IPFS)</label>
        <textarea
          id="cids"
          rows={4}
          placeholder="QmAuditReport2024...  QmSupplierInvoice...  QmLabResult..."
          value={cidText}
          onChange={(e) => setCidText(e.target.value)}
        />
        <p className="faint" style={{ fontSize: 13, marginTop: 6 }}>
          Separate CIDs with spaces, commas, or new lines. Bare CIDs and ipfs://…
          URIs both work.
        </p>

        <div style={{ marginTop: 16 }}>
          <button
            className="btn"
            onClick={onSubmit}
            disabled={busy || authorized === false}
          >
            {busy ? "Adjudicating…" : "Submit for adjudication"}
          </button>
        </div>

        {status && (
          <div
            className={
              "notice " +
              (status.startsWith("Error")
                ? "error"
                : status.startsWith("Claim adjudicated")
                  ? "ok"
                  : "")
            }
            style={{ marginTop: 16 }}
          >
            {status}
            {tx && (
              <div className="mono" style={{ marginTop: 8, fontSize: 12, wordBreak: "break-all" }}>
                tx: {tx}
              </div>
            )}
            {status.startsWith("Claim adjudicated") && (
              <div style={{ marginTop: 10 }}>
                <a
                  href="#/registry"
                  onClick={(e) => {
                    e.preventDefault();
                    go("#/registry");
                  }}
                >
                  View it in the registry →
                </a>
              </div>
            )}
          </div>
        )}
      </div>

      <div className="notice" style={{ marginTop: 20 }}>
        Submitting is a transaction. The verdict comes from validator consensus on
        the evidence, so the call returns once the network has adjudicated it.
      </div>
    </section>
  );
}
