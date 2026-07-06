import { useEffect, useState } from "react";
import type { Brand } from "../lib/types";
import {
  addAttestor,
  authorizeWallet,
  connectWallet,
  fetchBrands,
  isAttestor,
  registerBrand,
  revokeWallet,
  setBrandActive,
  isConfigured,
  type Wallet,
} from "../lib/genlayer";
import { NotConfigured } from "../components/NotConfigured";

interface Props {
  go: (hash: string) => void;
}

export function Brands({ go }: Props) {
  const [brands, setBrands] = useState<Brand[] | null>(null);
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [attestor, setAttestor] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  // register form
  const [bId, setBId] = useState("");
  const [bName, setBName] = useState("");
  const [bDomain, setBDomain] = useState("");

  async function load() {
    try {
      setBrands(await fetchBrands(0, 200));
    } catch (e: any) {
      setStatus("Error loading brands: " + String(e?.message ?? e));
    }
  }

  useEffect(() => {
    if (isConfigured()) load();
  }, []);

  if (!isConfigured()) return <NotConfigured />;

  async function onConnect() {
    setStatus("");
    try {
      const w = await connectWallet();
      setWallet(w);
      setAttestor(await isAttestor(w.address));
    } catch (e: any) {
      setStatus("Error: " + String(e?.message ?? e));
    }
  }

  async function run(label: string, fn: (w: Wallet) => Promise<string>) {
    setStatus("");
    setBusy(true);
    try {
      let w = wallet;
      if (!w) {
        w = await connectWallet();
        setWallet(w);
        setAttestor(await isAttestor(w.address));
      }
      setStatus(label + ": submitting transaction.");
      await fn(w);
      setStatus(label + ": done.");
      await load();
    } catch (e: any) {
      setStatus("Error: " + String(e?.message ?? e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <div className="eyebrow">Registered brands</div>
      <h1>Brands and authorization</h1>
      <p className="lede">
        A claim can only be submitted for a registered brand by a wallet the
        brand has authorized. Attestors register brands and authorize wallets
        after verifying identity off-chain (domain proof, signed challenge, or
        KYB). This is what stops anyone from filing claims under a brand they do
        not control.
      </p>

      <div style={{ marginTop: 16 }}>
        {wallet ? (
          <span className="pill-addr">
            {attestor ? "attestor" : "connected"} {wallet.address.slice(0, 6)}…
            {wallet.address.slice(-4)}
          </span>
        ) : (
          <button className="btn ghost" onClick={onConnect}>
            Connect wallet
          </button>
        )}
      </div>

      {attestor && (
        <div className="panel" style={{ marginTop: 20 }}>
          <div className="eyebrow" style={{ marginBottom: 12 }}>
            Attestor · register a brand
          </div>
          <div className="grid cols-3">
            <div>
              <label>Brand id</label>
              <input
                placeholder="acme-eco"
                value={bId}
                onChange={(e) => setBId(e.target.value)}
              />
            </div>
            <div>
              <label>Display name</label>
              <input
                placeholder="Acme Eco"
                value={bName}
                onChange={(e) => setBName(e.target.value)}
              />
            </div>
            <div>
              <label>Domain</label>
              <input
                placeholder="acme-eco.example"
                value={bDomain}
                onChange={(e) => setBDomain(e.target.value)}
              />
            </div>
          </div>
          <div style={{ marginTop: 14 }}>
            <button
              className="btn"
              disabled={busy || !bId.trim()}
              onClick={() =>
                run("Register brand", (w) =>
                  registerBrand(w, bId.trim(), bName.trim(), bDomain.trim()),
                ).then(() => {
                  setBId("");
                  setBName("");
                  setBDomain("");
                })
              }
            >
              Register brand
            </button>
          </div>
        </div>
      )}

      {status && (
        <div
          className={
            "notice " +
            (status.startsWith("Error") ? "error" : status.endsWith("done.") ? "ok" : "")
          }
          style={{ marginTop: 16 }}
        >
          {status}
        </div>
      )}

      {!brands && <p className="loading" style={{ marginTop: 24 }}>Reading brands</p>}
      {brands && brands.length === 0 && (
        <div className="notice" style={{ marginTop: 20 }}>
          No brands registered yet.
        </div>
      )}

      <div className="grid" style={{ marginTop: 24 }}>
        {brands?.map((b) => (
          <BrandCard
            key={b.brand_id}
            brand={b}
            attestor={attestor}
            busy={busy}
            onAuthorize={(addr) =>
              run("Authorize wallet", (w) => authorizeWallet(w, b.brand_id, addr))
            }
            onRevoke={(addr) =>
              run("Revoke wallet", (w) => revokeWallet(w, b.brand_id, addr))
            }
            onToggle={() =>
              run(b.active ? "Deactivate brand" : "Activate brand", (w) =>
                setBrandActive(w, b.brand_id, !b.active),
              )
            }
          />
        ))}
      </div>

      {attestor && (
        <div className="panel" style={{ marginTop: 24 }}>
          <div className="eyebrow" style={{ marginBottom: 12 }}>
            Owner · add attestor
          </div>
          <AddAttestor busy={busy} onAdd={(addr) => run("Add attestor", (w) => addAttestor(w, addr))} />
        </div>
      )}

      <p className="muted" style={{ marginTop: 24 }}>
        Authorized to submit for a brand?{" "}
        <a
          href="#/submit"
          onClick={(e) => {
            e.preventDefault();
            go("#/submit");
          }}
        >
          File a claim →
        </a>
      </p>
    </section>
  );
}

function BrandCard(props: {
  brand: Brand;
  attestor: boolean;
  busy: boolean;
  onAuthorize: (addr: string) => void;
  onRevoke: (addr: string) => void;
  onToggle: () => void;
}) {
  const { brand, attestor, busy, onAuthorize, onRevoke, onToggle } = props;
  const [addr, setAddr] = useState("");
  return (
    <div className="panel">
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
        <div>
          <h3 style={{ margin: 0 }}>{brand.name || brand.brand_id}</h3>
          <div className="mono faint" style={{ fontSize: 12 }}>
            {brand.brand_id} · {brand.domain || "no domain"}
          </div>
        </div>
        <span className={"seal" + (brand.active ? "" : " unverified")}>
          {brand.active ? "active" : "inactive"}
        </span>
      </div>

      <div style={{ marginTop: 12 }}>
        <div className="eyebrow" style={{ marginBottom: 8 }}>
          Authorized wallets ({brand.authorized.length})
        </div>
        {brand.authorized.length === 0 && (
          <p className="faint" style={{ margin: 0, fontSize: 13 }}>
            None yet.
          </p>
        )}
        {brand.authorized.map((a) => (
          <div
            key={a}
            style={{ display: "flex", justifyContent: "space-between", gap: 8, padding: "4px 0" }}
          >
            <span className="mono" style={{ fontSize: 12, wordBreak: "break-all" }}>
              {a}
            </span>
            {attestor && (
              <button className="tag" disabled={busy} onClick={() => onRevoke(a)}>
                revoke
              </button>
            )}
          </div>
        ))}
      </div>

      {attestor && (
        <div style={{ marginTop: 12 }}>
          <label>Authorize a wallet</label>
          <div style={{ display: "flex", gap: 8 }}>
            <input
              placeholder="0x..."
              value={addr}
              onChange={(e) => setAddr(e.target.value)}
            />
            <button
              className="btn ghost"
              disabled={busy || !addr.trim()}
              onClick={() => {
                onAuthorize(addr.trim());
                setAddr("");
              }}
            >
              Authorize
            </button>
          </div>
          <div style={{ marginTop: 10 }}>
            <button className="btn ghost" disabled={busy} onClick={onToggle}>
              {brand.active ? "Deactivate" : "Activate"} brand
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function AddAttestor(props: { busy: boolean; onAdd: (addr: string) => void }) {
  const [addr, setAddr] = useState("");
  return (
    <div style={{ display: "flex", gap: 8 }}>
      <input placeholder="0x..." value={addr} onChange={(e) => setAddr(e.target.value)} />
      <button
        className="btn ghost"
        disabled={props.busy || !addr.trim()}
        onClick={() => {
          props.onAdd(addr.trim());
          setAddr("");
        }}
      >
        Add attestor
      </button>
    </div>
  );
}
