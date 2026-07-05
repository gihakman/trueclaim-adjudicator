# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }

# TrueClaim - ClaimAdjudicator
#
# Decentralized AI adjudication of corporate sustainability claims, with an
# attestor-managed brand registry that authorizes who may submit claims for a
# brand.
#
# Trust model
# -----------
# 1. Authorization (deterministic, on-chain): a claim about a brand can only be
#    submitted by a wallet the brand has authorized. Brands are registered and
#    wallets authorized by "attestors" (the owner, plus any attestor the owner
#    adds). The real-world identity proof (DNS TXT, signed domain challenge, KYB)
#    happens off-chain; the attestor records its result here. This stops
#    impersonation and squatting.
# 2. Adjudication (subjective, consensus): the verdict itself comes from an LLM
#    reading the evidence and validators agreeing on the verdict BIN, never from
#    who submitted it. Authorization decides WHO may make a claim; evidence
#    decides WHETHER it is true.
# 3. Appeals stay open: anyone may challenge a verdict with new evidence, because
#    adversarial verification is the point. Re-adjudication only ADDS evidence to
#    the original set; it cannot delete the original evidence.
#
# Verdict bins:
#   0 FALSE (0-20) | 1 MISLEADING (21-40) | 2 UNVERIFIABLE (41-60)
#   3 MOSTLY_TRUE (61-80) | 4 TRUE (81-100). Verified when bin >= 3.

from genlayer import *

import json
import typing
from dataclasses import dataclass

# --- Error classification (compared by validators on failure paths) ----------
ERROR_EXPECTED = "[EXPECTED]"    # business logic, deterministic, must match
ERROR_EXTERNAL = "[EXTERNAL]"    # gateway 4xx, deterministic, must match
ERROR_TRANSIENT = "[TRANSIENT]"  # gateway 5xx / network, agree if both transient
ERROR_LLM = "[LLM_ERROR]"        # malformed LLM output, disagree -> rotate leader

# --- Verdict bins -------------------------------------------------------------
BIN_LABELS = ["FALSE", "MISLEADING", "UNVERIFIABLE", "MOSTLY_TRUE", "TRUE"]
VERIFIED_MIN_BIN = 3

# --- Limits -------------------------------------------------------------------
MAX_EVIDENCE = 12            # max CIDs considered per adjudication
MAX_DOC_CHARS = 4000         # per-document text budget fed to the LLM
MAX_CLAIM_CHARS = 1000       # claim text budget


def _score_to_bin(score: int) -> int:
    """Map a 0-100 credibility score to a verdict bin (0-4)."""
    s = max(0, min(100, int(score)))
    if s <= 20:
        return 0
    if s <= 40:
        return 1
    if s <= 60:
        return 2
    if s <= 80:
        return 3
    return 4


def _parse_llm_score(analysis: dict) -> int:
    """Extract an integer 0-100 score from an LLM JSON object, defensively."""
    if not isinstance(analysis, dict):
        raise gl.vm.UserError(f"{ERROR_LLM} Non-dict LLM response: {type(analysis)}")
    raw = analysis.get("score")
    if raw is None:
        for alt in ("rating", "credibility", "points", "value", "result"):
            if alt in analysis:
                raw = analysis[alt]
                break
    if raw is None:
        raise gl.vm.UserError(
            f"{ERROR_LLM} Missing 'score'. Keys: {list(analysis.keys())}"
        )
    try:
        val = int(round(float(str(raw).strip())))
    except (ValueError, TypeError):
        raise gl.vm.UserError(f"{ERROR_LLM} Non-numeric score: {raw}")
    return max(0, min(100, val))


@allow_storage
@dataclass
class Claim:
    claimant: Address
    brand_id: str
    claim_text: str
    evidence_json: str     # JSON array of evidence CID strings
    status: str            # "ADJUDICATED"
    verdict_bin: u8        # 0-4
    score: u8              # 0-100 (leader's agreed score)
    verified: bool         # bin >= VERIFIED_MIN_BIN
    rationale: str         # LLM rationale for the verdict
    created_at: str        # ISO datetime
    updated_at: str        # ISO datetime
    appeals: u32           # number of times re-adjudicated


@allow_storage
@dataclass
class Brand:
    brand_id: str          # normalized (lowercased) identifier
    name: str              # display name
    domain: str            # brand domain used for off-chain identity proof
    authorized_json: str   # JSON array of lowercase hex wallet addresses
    registered_by: Address
    created_at: str
    active: bool


class ClaimAdjudicator(gl.Contract):
    # --- storage (class-level annotations only) ---
    owner: Address
    ipfs_gateway: str
    next_id: u256
    claims: TreeMap[u256, Claim]
    claimant_index: TreeMap[str, DynArray[u256]]
    brands: TreeMap[str, Brand]
    brand_ids: DynArray[str]
    attestors: TreeMap[str, bool]  # lowercase hex -> authorized

    def __init__(self, ipfs_gateway: str):
        self.owner = gl.message.sender_address
        gw = ipfs_gateway.strip()
        if gw == "":
            gw = "https://ipfs.io/ipfs/"
        if not gw.endswith("/"):
            gw = gw + "/"
        self.ipfs_gateway = gw
        self.next_id = u256(0)

    # ============================================================ roles
    def _sender_hex(self) -> str:
        return gl.message.sender_address.as_hex.lower()

    def _require_owner(self) -> None:
        if self._sender_hex() != self.owner.as_hex.lower():
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Owner role required")

    def _is_attestor(self, addr_hex_lower: str) -> bool:
        if addr_hex_lower == self.owner.as_hex.lower():
            return True
        return bool(self.attestors.get(addr_hex_lower, False))

    def _require_attestor(self) -> None:
        if not self._is_attestor(self._sender_hex()):
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Attestor role required")

    def _norm_addr(self, wallet: str) -> str:
        try:
            return Address(wallet).as_hex.lower()
        except Exception:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Invalid address: {wallet}")

    @gl.public.write
    def add_attestor(self, attestor: str) -> None:
        self._require_owner()
        self.attestors[self._norm_addr(attestor)] = True

    @gl.public.write
    def remove_attestor(self, attestor: str) -> None:
        self._require_owner()
        self.attestors[self._norm_addr(attestor)] = False

    # ============================================================ brands
    def _norm_brand(self, brand_id: str) -> str:
        return brand_id.strip().lower()

    @gl.public.write
    def register_brand(self, brand_id: str, name: str, domain: str) -> None:
        self._require_attestor()
        bid = self._norm_brand(brand_id)
        if bid == "":
            raise gl.vm.UserError(f"{ERROR_EXPECTED} brand_id is required")
        if bid in self.brands:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Brand already registered")
        brand = Brand(
            brand_id=bid,
            name=name.strip(),
            domain=domain.strip().lower(),
            authorized_json="[]",
            registered_by=gl.message.sender_address,
            created_at=gl.message_raw["datetime"],
            active=True,
        )
        self.brands[bid] = brand
        self.brand_ids.append(bid)

    @gl.public.write
    def set_brand_active(self, brand_id: str, active: bool) -> None:
        self._require_attestor()
        bid = self._norm_brand(brand_id)
        if bid not in self.brands:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Unknown brand")
        self.brands[bid].active = active

    @gl.public.write
    def authorize_wallet(self, brand_id: str, wallet: str) -> None:
        self._require_attestor()
        bid = self._norm_brand(brand_id)
        if bid not in self.brands:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Unknown brand")
        w = self._norm_addr(wallet)
        brand = self.brands[bid]
        auth = list(json.loads(brand.authorized_json))
        if w not in auth:
            auth.append(w)
            brand.authorized_json = json.dumps(auth)

    @gl.public.write
    def revoke_wallet(self, brand_id: str, wallet: str) -> None:
        self._require_attestor()
        bid = self._norm_brand(brand_id)
        if bid not in self.brands:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Unknown brand")
        w = self._norm_addr(wallet)
        brand = self.brands[bid]
        auth = [a for a in json.loads(brand.authorized_json) if a != w]
        brand.authorized_json = json.dumps(auth)

    @gl.public.write
    def set_gateway(self, gateway: str) -> None:
        self._require_owner()
        gw = gateway.strip()
        if gw == "":
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Gateway is required")
        if not gw.endswith("/"):
            gw = gw + "/"
        self.ipfs_gateway = gw

    # ============================================================ claims
    @gl.public.write
    def submit_claim(
        self, brand_id: str, claim_text: str, evidence_cids: list[str]
    ) -> None:
        """Register and adjudicate a claim. Sender must be authorized for the brand."""
        bid = self._norm_brand(brand_id)
        if bid not in self.brands:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Brand is not registered")
        brand = self.brands[bid]
        if not brand.active:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Brand is inactive")
        if self._sender_hex() not in json.loads(brand.authorized_json):
            raise gl.vm.UserError(
                f"{ERROR_EXPECTED} Sender is not authorized to submit claims for this brand"
            )

        text = claim_text.strip()
        if text == "":
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Claim text is required")
        cids = self._clean_cids(evidence_cids)
        if len(cids) == 0:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} At least one evidence CID is required")

        verdict = self._adjudicate(text, cids)

        # ---- all side effects happen AFTER consensus (deterministic) ----
        now = gl.message_raw["datetime"]
        claim_id = self.next_id
        self.next_id = u256(int(self.next_id) + 1)

        bin_ = int(verdict["bin"])
        score = int(verdict["score"])

        claim = Claim(
            claimant=gl.message.sender_address,
            brand_id=bid,
            claim_text=text,
            evidence_json=json.dumps(cids),
            status="ADJUDICATED",
            verdict_bin=u8(bin_),
            score=u8(score),
            verified=(bin_ >= VERIFIED_MIN_BIN),
            rationale=str(verdict["rationale"]),
            created_at=now,
            updated_at=now,
            appeals=u32(0),
        )
        self.claims[claim_id] = claim
        self.claimant_index.get_or_insert_default(self._sender_hex()).append(claim_id)

    @gl.public.write
    def challenge_claim(self, claim_id: u256, extra_cids: list[str]) -> None:
        """Appeal a verdict by adding new evidence and re-adjudicating. Open to anyone."""
        if claim_id not in self.claims:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Unknown claim id")
        claim = self.claims[claim_id]

        combined: list[str] = list(json.loads(claim.evidence_json))
        for c in self._clean_cids(extra_cids):
            if c not in combined:
                combined.append(c)
        combined = combined[:MAX_EVIDENCE]

        verdict = self._adjudicate(claim.claim_text, combined)

        bin_ = int(verdict["bin"])
        score = int(verdict["score"])
        claim.evidence_json = json.dumps(combined)
        claim.verdict_bin = u8(bin_)
        claim.score = u8(score)
        claim.verified = bin_ >= VERIFIED_MIN_BIN
        claim.rationale = str(verdict["rationale"])
        claim.updated_at = gl.message_raw["datetime"]
        claim.appeals = u32(int(claim.appeals) + 1)

    # ============================================================ adjudication
    def _adjudicate(self, claim_text: str, cids: list[str]) -> dict:
        """Leader/validator consensus on the verdict bin for a claim."""
        gateway = self.ipfs_gateway
        claim_snippet = claim_text[:MAX_CLAIM_CHARS]

        def leader_fn() -> dict:
            evidence_text = _fetch_evidence(gateway, cids)
            prompt = _build_prompt(claim_snippet, evidence_text)
            analysis = gl.nondet.exec_prompt(prompt, response_format="json")
            if not isinstance(analysis, dict):
                raise gl.vm.UserError(f"{ERROR_LLM} LLM did not return an object")
            score = _parse_llm_score(analysis)
            rationale = str(analysis.get("rationale", analysis.get("reasoning", "")))
            rationale = rationale.strip()[:1200]
            return {"score": score, "bin": _score_to_bin(score), "rationale": rationale}

        def validator_fn(leaders_res: gl.vm.Result) -> bool:
            if not isinstance(leaders_res, gl.vm.Return):
                return _handle_leader_error(leaders_res, leader_fn)
            mine = leader_fn()
            leader_bin = int(leaders_res.calldata["bin"])
            return int(mine["bin"]) == leader_bin

        return gl.vm.run_nondet_unsafe(leader_fn, validator_fn)

    def _clean_cids(self, cids: list[str]) -> list[str]:
        out: list[str] = []
        for c in cids:
            v = c.strip()
            if v.startswith("ipfs://"):
                v = v[len("ipfs://"):]
            v = v.strip("/")
            if v != "" and v not in out:
                out.append(v)
            if len(out) >= MAX_EVIDENCE:
                break
        return out

    # ============================================================ views
    @gl.public.view
    def get_config(self) -> dict:
        return {
            "owner": self.owner.as_hex,
            "ipfs_gateway": self.ipfs_gateway,
            "total_claims": int(self.next_id),
            "total_brands": len(self.brand_ids),
            "bin_labels": BIN_LABELS,
            "verified_min_bin": VERIFIED_MIN_BIN,
        }

    @gl.public.view
    def total_claims(self) -> int:
        return int(self.next_id)

    @gl.public.view
    def total_brands(self) -> int:
        return len(self.brand_ids)

    @gl.public.view
    def whoami(self) -> str:
        """Return the caller's address as the contract canonicalizes it."""
        return gl.message.sender_address.as_hex

    @gl.public.view
    def is_attestor(self, addr: str) -> bool:
        return self._is_attestor(self._norm_addr(addr))

    @gl.public.view
    def is_authorized(self, brand_id: str, wallet: str) -> bool:
        bid = self._norm_brand(brand_id)
        if bid not in self.brands:
            return False
        return self._norm_addr(wallet) in json.loads(self.brands[bid].authorized_json)

    @gl.public.view
    def get_brand(self, brand_id: str) -> dict:
        bid = self._norm_brand(brand_id)
        if bid not in self.brands:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Unknown brand")
        return self._brand_to_dict(self.brands[bid])

    @gl.public.view
    def get_brands(self, offset: u256, limit: u256) -> list:
        total = len(self.brand_ids)
        off = int(offset)
        lim = int(limit)
        if lim <= 0 or lim > 200:
            lim = 200
        out: list = []
        i = off
        while i < total and len(out) < lim:
            bid = self.brand_ids[i]
            if bid in self.brands:
                out.append(self._brand_to_dict(self.brands[bid]))
            i += 1
        return out

    @gl.public.view
    def get_claim(self, claim_id: u256) -> dict:
        if claim_id not in self.claims:
            raise gl.vm.UserError(f"{ERROR_EXPECTED} Unknown claim id")
        return self._claim_to_dict(int(claim_id), self.claims[claim_id])

    @gl.public.view
    def get_claims(self, offset: u256, limit: u256) -> list:
        total = int(self.next_id)
        off = int(offset)
        lim = int(limit)
        if lim <= 0 or lim > 100:
            lim = 100
        out: list = []
        idx = total - 1 - off
        while idx >= 0 and len(out) < lim:
            cid = u256(idx)
            if cid in self.claims:
                out.append(self._claim_to_dict(idx, self.claims[cid]))
            idx -= 1
        return out

    @gl.public.view
    def get_claims_by(self, claimant: str) -> list:
        out: list = []
        key = self._norm_addr(claimant)
        if key in self.claimant_index:
            for cid in self.claimant_index[key]:
                if cid in self.claims:
                    out.append(self._claim_to_dict(int(cid), self.claims[cid]))
        return out

    def _brand_to_dict(self, brand: Brand) -> dict:
        return {
            "brand_id": brand.brand_id,
            "name": brand.name,
            "domain": brand.domain,
            "authorized": list(json.loads(brand.authorized_json)),
            "registered_by": brand.registered_by.as_hex,
            "created_at": brand.created_at,
            "active": bool(brand.active),
        }

    def _claim_to_dict(self, claim_id: int, claim: Claim) -> dict:
        bin_ = int(claim.verdict_bin)
        brand_name = ""
        if claim.brand_id in self.brands:
            brand_name = self.brands[claim.brand_id].name
        return {
            "id": claim_id,
            "claimant": claim.claimant.as_hex,
            "brand_id": claim.brand_id,
            "brand_name": brand_name,
            "claim_text": claim.claim_text,
            "evidence_cids": list(json.loads(claim.evidence_json)),
            "status": claim.status,
            "verdict_bin": bin_,
            "verdict_label": BIN_LABELS[bin_] if 0 <= bin_ < len(BIN_LABELS) else "UNKNOWN",
            "score": int(claim.score),
            "verified": bool(claim.verified),
            "rationale": claim.rationale,
            "created_at": claim.created_at,
            "updated_at": claim.updated_at,
            "appeals": int(claim.appeals),
        }


# --- module-level helpers (usable inside nondet blocks) ----------------------
def _fetch_evidence(gateway: str, cids: list[str]) -> str:
    parts: list[str] = []
    for i, cid in enumerate(cids):
        url = gateway + cid
        res = gl.nondet.web.get(url)
        status = getattr(res, "status", 200)
        if status >= 500:
            raise gl.vm.UserError(f"{ERROR_TRANSIENT} Gateway {status} for {cid}")
        if status >= 400:
            parts.append(f"[EVIDENCE {i + 1} CID {cid}] UNAVAILABLE (HTTP {status})")
            continue
        body = res.body.decode("utf-8", errors="replace") if res.body else ""
        body = body.strip()[:MAX_DOC_CHARS]
        parts.append(f"[EVIDENCE {i + 1} CID {cid}]\n{body}")
    return "\n\n".join(parts)


def _build_prompt(claim_text: str, evidence_text: str) -> str:
    return (
        "You are an impartial sustainability-claim auditor. Assess how well the "
        "supplied evidence supports the corporate sustainability CLAIM.\n\n"
        "Scoring guidance (0-100):\n"
        "  0-20   FALSE: evidence contradicts the claim or is absent/irrelevant.\n"
        "  21-40  MISLEADING: evidence is cherry-picked, vague, or greenwashing.\n"
        "  41-60  UNVERIFIABLE: evidence is insufficient to confirm or deny.\n"
        "  61-80  MOSTLY_TRUE: credible evidence largely supports the claim.\n"
        "  81-100 TRUE: strong, independent, verifiable evidence fully supports it.\n\n"
        "Weight independent third-party audits and certifications more heavily "
        "than self-issued or internal documents. Penalize vague or unsubstantiated "
        "marketing language.\n\n"
        f"CLAIM:\n{claim_text}\n\n"
        f"EVIDENCE:\n{evidence_text}\n\n"
        'Respond ONLY as JSON: {"score": <int 0-100>, "rationale": "<one or two '
        'sentences citing the decisive evidence>"}'
    )


def _handle_leader_error(leaders_res: gl.vm.Result, leader_fn) -> bool:
    leader_msg = getattr(leaders_res, "message", "") or ""
    try:
        leader_fn()
        return False
    except gl.vm.UserError as e:
        validator_msg = getattr(e, "message", "") or str(e)
        if validator_msg.startswith(ERROR_EXPECTED) or validator_msg.startswith(ERROR_EXTERNAL):
            return validator_msg == leader_msg
        if validator_msg.startswith(ERROR_TRANSIENT) and leader_msg.startswith(ERROR_TRANSIENT):
            return True
        return False
    except Exception:
        return False
