import { Spectrum } from "../components/Spectrum";
import { BINS } from "../lib/types";
import {
  CONTRACT_ADDRESS,
  EXPLORER,
  REPO_URL,
  explorerAddress,
  isConfigured,
} from "../lib/genlayer";

interface Props {
  go: (hash: string) => void;
}

export function Docs({ go }: Props) {
  return (
    <>
      <section>
        <div className="eyebrow">On-chain sustainability-claim adjudication</div>
        <h1>
          A sustainability claim is only worth
          <br />
          the evidence behind it.
        </h1>
        <p className="lede">
          TrueClaim reads a brand's evidence, scores how well it supports the
          claim, and records a verdict on GenLayer. The verdict comes from a
          network of independent AI validators that must agree, not from one
          auditor you have to trust. Anyone can read it. Anyone can challenge it.
        </p>
        <div className="hero-spectrum panel">
          <div className="eyebrow" style={{ marginBottom: 10 }}>
            The credibility spectrum
          </div>
          <Spectrum score={82} />
          <p className="muted" style={{ marginBottom: 0, marginTop: 14 }}>
            Every claim resolves to one of five bins. Validators reach consensus
            on the bin, not the exact number, so independent AI runs can differ
            slightly and still agree on the verdict.
          </p>
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 24, flexWrap: "wrap" }}>
          <button className="btn" onClick={() => go("#/registry")}>
            Browse the registry
          </button>
          <button className="btn ghost" onClick={() => go("#/submit")}>
            Submit a claim
          </button>
        </div>
      </section>

      <section>
        <div className="eyebrow">What you are looking at</div>
        <h2>How to read a verdict</h2>
        <div className="grid cols-3" style={{ marginTop: 20 }}>
          {BINS.map((b) => (
            <div className="panel" key={b.code}>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span
                  className="dot"
                  style={{
                    width: 12,
                    height: 12,
                    borderRadius: "50%",
                    background: b.color,
                    display: "inline-block",
                  }}
                />
                <span
                  className="mono"
                  style={{ color: b.color, fontWeight: 600, letterSpacing: "0.06em" }}
                >
                  {b.label}
                </span>
                <span className="mono faint" style={{ marginLeft: "auto" }}>
                  {b.short}
                </span>
              </div>
              <p className="muted" style={{ margin: "10px 0 0", fontSize: 14 }}>
                {b.blurb}
              </p>
            </div>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 18 }}>
          A claim carries the "TrueClaim Verified" seal when its bin is MOSTLY
          TRUE or TRUE. Everything below that is published too, so a weak claim
          stays on the record instead of disappearing.
        </p>
      </section>

      <section>
        <div className="eyebrow">The mechanism</div>
        <h2>What happens when a claim is submitted</h2>
        <div className="stepper" style={{ marginTop: 12 }}>
          <div className="step">
            <span className="n" />
            <div>
              <h3>Evidence is pinned to IPFS</h3>
              <p className="muted">
                The brand submits the claim text and a list of IPFS content
                identifiers: certificates, invoices, lab reports, audits. Each
                CID is a fixed address for a specific document.
              </p>
            </div>
          </div>
          <div className="step">
            <span className="n" />
            <div>
              <h3>The contract fetches and reads the evidence</h3>
              <p className="muted">
                The intelligent contract pulls each document through a public
                IPFS gateway and asks a language model how well the evidence
                supports the claim, weighting independent third-party audits
                above self-issued documents.
              </p>
            </div>
          </div>
          <div className="step">
            <span className="n" />
            <div>
              <h3>Validators agree on the bin</h3>
              <p className="muted">
                Each validator re-runs the assessment and votes. Consensus is on
                the verdict bin, so small differences between AI runs do not
                break agreement. A disagreement rotates the work to a new leader.
              </p>
            </div>
          </div>
          <div className="step">
            <span className="n" />
            <div>
              <h3>The verdict is written on-chain</h3>
              <p className="muted">
                The bin, score, and a short rationale are stored on GenLayer with
                the evidence CIDs. The record is public and does not depend on
                any single server staying online.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section>
        <div className="eyebrow">Who can make a claim</div>
        <h2>Authorization is separate from adjudication</h2>
        <p className="muted" style={{ maxWidth: "66ch" }}>
          Two different questions, answered by two different mechanisms. WHO may
          submit a claim for a brand is a deterministic on-chain check. WHETHER
          the claim is true is decided by validator consensus on the evidence.
        </p>
        <div className="grid cols-2" style={{ marginTop: 16 }}>
          <div className="panel">
            <div className="eyebrow" style={{ marginBottom: 10 }}>
              Authorization (deterministic)
            </div>
            <p className="muted" style={{ margin: 0 }}>
              Attestors register a brand and authorize specific wallets after
              verifying identity off-chain (domain proof, signed challenge, or
              KYB). Only an authorized wallet can submit a claim for that brand,
              which stops impersonation and squatting. The owner manages
              attestors; attestors manage brands and wallets.
            </p>
          </div>
          <div className="panel">
            <div className="eyebrow" style={{ marginBottom: 10 }}>
              Adjudication (consensus)
            </div>
            <p className="muted" style={{ margin: 0 }}>
              The verdict never depends on who submitted it. Validators
              independently read the evidence and agree on the bin. Appeals stay
              open to anyone, because adversarial verification with new evidence
              is how a wrong verdict gets corrected.
            </p>
          </div>
        </div>
      </section>

      <section>
        <div className="eyebrow">Disagree with a verdict?</div>
        <h2>The appeal is part of the protocol</h2>
        <p className="muted" style={{ maxWidth: "64ch" }}>
          Anyone can challenge a claim by submitting new evidence. The contract
          re-runs the assessment over the original plus the new documents and
          updates the verdict. Every appeal is counted on the claim, so the
          history of a contested claim is visible, not hidden.
        </p>
      </section>

      <section>
        <div className="eyebrow">For developers</div>
        <h2>Contract reference</h2>
        <div className="grid cols-2" style={{ marginTop: 16 }}>
          <div className="panel">
            <dl className="kv">
              <dt>Network</dt>
              <dd className="mono">GenLayer Testnet Bradbury</dd>
              <dt>Chain ID</dt>
              <dd className="mono">4221</dd>
              <dt>Contract</dt>
              <dd className="mono">
                {isConfigured() ? (
                  <a
                    href={explorerAddress(CONTRACT_ADDRESS)}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {CONTRACT_ADDRESS}
                  </a>
                ) : (
                  <span className="faint">not deployed yet</span>
                )}
              </dd>
              <dt>Explorer</dt>
              <dd className="mono">
                <a href={EXPLORER} target="_blank" rel="noreferrer">
                  explorer-bradbury.genlayer.com
                </a>
              </dd>
              <dt>Source</dt>
              <dd className="mono">
                <a href={REPO_URL} target="_blank" rel="noreferrer">
                  github.com/gihakman/trueclaim-adjudicator
                </a>
              </dd>
            </dl>
          </div>
          <div className="panel">
            <div className="eyebrow" style={{ marginBottom: 10 }}>
              Methods
            </div>
            <div className="code">{METHODS}</div>
          </div>
        </div>
        <p className="muted" style={{ marginTop: 16 }}>
          Reads are free and need no wallet. Writes ({" "}
          <span className="mono">submit_claim</span>,{" "}
          <span className="mono">challenge_claim</span>) are transactions signed
          by your account. The verdict is produced by validator consensus, so a
          write returns once the network has adjudicated it.
        </p>
      </section>
    </>
  );
}

const METHODS = `# brand registry (attestor / owner)
register_brand(brand_id, name, domain)   # attestor
authorize_wallet(brand_id, wallet)       # attestor
revoke_wallet(brand_id, wallet)          # attestor
set_brand_active(brand_id, active)       # attestor
add_attestor(addr) / remove_attestor(addr)   # owner
set_gateway(gateway)                     # owner

# claims
submit_claim(brand_id, claim_text, cids[])   # authorized wallet only
challenge_claim(claim_id, extra_cids[])       # open to anyone

# views (free)
get_config() -> Config
get_brand(brand_id) / get_brands(offset, limit)
is_attestor(addr) / is_authorized(brand_id, wallet) / whoami()
get_claim(id) / get_claims(offset, limit) / get_claims_by(wallet)`;
