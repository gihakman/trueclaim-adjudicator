# TrueClaim

Evidence-based verification of corporate sustainability claims, adjudicated by a
decentralized network of AI validators on [GenLayer](https://genlayer.com).

A brand submits a sustainability claim and the evidence behind it (pinned to
IPFS). A GenLayer Intelligent Contract fetches each document, has an LLM score
how well the evidence supports the claim, and validators reach consensus on a
verdict. The result is written on-chain: a portable, tamper-proof trust signal
that anyone can read and anyone can challenge.

## Live on GenLayer Testnet Bradbury

| | |
|---|---|
| Contract | [`0x4F3E4E7e564Bd11238E2070Ea05D61187141c0dC`](https://explorer-bradbury.genlayer.com/address/0x4F3E4E7e564Bd11238E2070Ea05D61187141c0dC) |
| Network | GenLayer Testnet Bradbury (chain id 4221) |
| Explorer | [explorer-bradbury.genlayer.com](https://explorer-bradbury.genlayer.com) |

Verified on-chain transactions:

- [Deploy `ClaimAdjudicator`](https://explorer-bradbury.genlayer.com/tx/0x345ffa50cbddc6df053ef4ea5792819386c020b097ccffadfc1571a7fe780166)
- [`register_brand`](https://explorer-bradbury.genlayer.com/tx/0x07e5a12a431fec0d29f8add49374deb67ed39d2c03bc855b812bc54ff1618ea4)
- [`authorize_wallet`](https://explorer-bradbury.genlayer.com/tx/0x56cfebda8926e66f937909ca4399c83848c60092545a720c676d17eeb9907f60)
- [`submit_claim` (claim #0)](https://explorer-bradbury.genlayer.com/tx/0x733c0d23fe587e009b38fa2de770d532cb8055c4d4ce249a724c8546f731bcf0)

## How it works

TrueClaim separates two questions that other systems conflate.

**Who may make a claim (deterministic).** A claim for a brand can only be
submitted by a wallet the brand has authorized. Attestors register a brand and
authorize wallets after verifying identity off-chain (domain proof, signed
challenge, or KYB) and recording the result on-chain. This stops impersonation
and squatting.

**Whether the claim is true (consensus).** The verdict never depends on who
submitted it. The contract retrieves the evidence from IPFS, an LLM scores it
0-100, and validators independently re-derive the result and agree on the
verdict bin under GenLayer's Optimistic Democracy. Consensus is on the bin, not
the raw number, so small differences between AI runs still converge.

Every claim resolves to one of five bins:

| Score | Bin | Meaning |
|---|---|---|
| 0-20 | FALSE | Evidence contradicts the claim or is absent |
| 21-40 | MISLEADING | Evidence is cherry-picked, vague, or greenwashing |
| 41-60 | UNVERIFIABLE | Evidence is insufficient to confirm or deny |
| 61-80 | MOSTLY TRUE | Credible evidence largely supports the claim |
| 81-100 | TRUE | Strong, independent evidence fully supports it |

A claim earns the "Verified" seal at MOSTLY TRUE or above. Appeals stay open:
anyone can challenge a verdict by submitting new evidence, which triggers a fresh
adjudication over the original plus the new documents.

## Tech stack

**Intelligent Contract**
- Python, deployed to the GenLayer Virtual Machine (GenVM) with a pinned runner
- Optimistic Democracy consensus with a custom leader/validator equivalence
  principle that agrees on the verdict bin
- On-chain state: brand registry, attestor roles, claims, and per-brand wallet
  authorization
- IPFS evidence retrieval and LLM scoring inside non-deterministic blocks

**Frontend**
- React, TypeScript, Vite
- [`genlayer-js`](https://www.npmjs.com/package/genlayer-js) for contract reads
  (no wallet) and wallet-signed writes
- Reads run against the public Bradbury RPC; brand and claim actions are signed
  by the visitor's wallet

**Tooling**
- `genvm-lint` for contract validation and direct-mode tests for contract logic
- `genlayer-js` deploy script targeting Bradbury

## Repository layout

```
contracts/claim_adjudicator.py   Intelligent Contract
tests/direct/                    Direct-mode contract tests
deploy/deployScript.ts           genlayer-js deploy routine
scripts/deploy.ts                Deploy runner (reads ACCOUNT_PRIVATE_KEY)
frontend/                        React + Vite web app
vercel.json                      Vercel build configuration
```

## Contract interface

```
# brand registry
register_brand(brand_id, name, domain)     # attestor
authorize_wallet(brand_id, wallet)         # attestor
revoke_wallet(brand_id, wallet)            # attestor
set_brand_active(brand_id, active)         # attestor
add_attestor(addr) / remove_attestor(addr) # owner
set_gateway(gateway)                       # owner

# claims
submit_claim(brand_id, claim_text, cids[]) # authorized wallet only
challenge_claim(claim_id, extra_cids[])    # open to anyone

# views (free, no wallet)
get_config()  get_brand(id)  get_brands(offset, limit)
get_claim(id)  get_claims(offset, limit)  get_claims_by(wallet)
is_attestor(addr)  is_authorized(brand_id, wallet)  whoami()
```

## Develop

Requirements: Node.js 18+, Python 3.12+.

```bash
# contract: validate and test
pip install genvm-linter genlayer-test
genvm-lint check contracts/claim_adjudicator.py
pytest tests/direct/ -q

# deploy to Bradbury (fund the account first, then set the key)
cp .env.example .env          # set ACCOUNT_PRIVATE_KEY
npm install
npm run deploy

# frontend
cd frontend
npm install
cp .env.example .env.local    # set VITE_CONTRACT_ADDRESS
npm run build
```

Fund a Bradbury account at the
[GenLayer faucet](https://testnet-faucet.genlayer.foundation).

## Deploy the web app (Vercel)

`vercel.json` builds the frontend from the repository root. Set these project
environment variables in Vercel:

- `VITE_CONTRACT_ADDRESS` = `0x4F3E4E7e564Bd11238E2070Ea05D61187141c0dC`
- `VITE_IPFS_GATEWAY` = `https://ipfs.io/ipfs/`

## Notes

Authorization is attestor-based: it is only as strong as the attestor set. The
natural next step is self-serve identity proof (DNS TXT or a signed domain
challenge) so brands can bind their own wallets without an attestor. Appeals are
open and unmetered on testnet; a challenge bond would gate them in production.
