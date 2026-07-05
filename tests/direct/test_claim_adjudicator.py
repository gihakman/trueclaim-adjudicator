"""Direct-mode tests for the TrueClaim ClaimAdjudicator contract.

Run: uv run pytest tests/direct/ -v (Python 3.12 toolchain in .venv)
Direct mode runs the leader function only; validator agreement is covered by
integration tests. Web (IPFS) and LLM calls are mocked.
"""

import json

CONTRACT = "contracts/claim_adjudicator.py"
GATEWAY = "https://ipfs.io/ipfs/"
BRAND = "acme-eco"

IPFS_RE = r".*ipfs.*"
PROMPT_RE = r".*sustainability-claim auditor.*"


def _mock_evidence(direct_vm, body="Third-party audit confirms 100% recycled content."):
    direct_vm.mock_web(IPFS_RE, {"status": 200, "body": body})


def _mock_llm(direct_vm, score, rationale="Independent audit supports the claim."):
    direct_vm.mock_llm(PROMPT_RE, json.dumps({"score": score, "rationale": rationale}))


def test_authorized_submit_true_claim(direct_vm, direct_deploy, direct_owner):
    # Owner is implicitly usable, but authorization is by wallet. Authorize the
    # owner's own address by discovering its hex from get_config().
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    owner_hex = contract.get_config()["owner"]
    contract.register_brand(BRAND, "Acme Eco", "acme-eco.example")
    contract.authorize_wallet(BRAND, owner_hex)
    assert contract.is_authorized(BRAND, owner_hex) is True

    _mock_evidence(direct_vm)
    _mock_llm(direct_vm, 88)
    contract.submit_claim(BRAND, "Packaging is 100% recycled plastic", ["QmEvidence1"])

    assert contract.total_claims() == 1
    claim = contract.get_claim(0)
    assert claim["verdict_bin"] == 4
    assert claim["verified"] is True
    assert claim["brand_id"] == BRAND
    assert claim["brand_name"] == "Acme Eco"
    assert claim["evidence_cids"] == ["QmEvidence1"]


def test_unauthorized_wallet_rejected(direct_vm, direct_deploy, direct_owner, direct_bob):
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    contract.register_brand(BRAND, "Acme Eco", "acme-eco.example")
    # bob is NOT authorized
    _mock_evidence(direct_vm)
    _mock_llm(direct_vm, 90)
    direct_vm.sender = direct_bob
    with direct_vm.expect_revert("not authorized"):
        contract.submit_claim(BRAND, "Any claim", ["QmX"])


def test_unregistered_brand_rejected(direct_vm, direct_deploy, direct_owner):
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    with direct_vm.expect_revert("not registered"):
        contract.submit_claim("ghost-brand", "Any claim", ["QmX"])


def test_inactive_brand_rejected(direct_vm, direct_deploy, direct_owner):
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    owner_hex = contract.get_config()["owner"]
    contract.register_brand(BRAND, "Acme Eco", "acme-eco.example")
    contract.authorize_wallet(BRAND, owner_hex)
    contract.set_brand_active(BRAND, False)
    _mock_evidence(direct_vm)
    _mock_llm(direct_vm, 90)
    with direct_vm.expect_revert("inactive"):
        contract.submit_claim(BRAND, "A claim", ["QmX"])


def test_register_brand_requires_attestor(direct_vm, direct_deploy, direct_owner, direct_bob):
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    direct_vm.sender = direct_bob
    with direct_vm.expect_revert("Attestor role required"):
        contract.register_brand("bobco", "Bob Co", "bob.example")


def test_owner_can_add_attestor_who_registers(direct_vm, direct_deploy, direct_owner, direct_bob):
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    bob_hex = _probe_hex(direct_vm, contract, direct_bob)
    contract.add_attestor(bob_hex)
    assert contract.is_attestor(bob_hex) is True
    # bob can now register a brand
    direct_vm.sender = direct_bob
    contract.register_brand("bobco", "Bob Co", "bob.example")
    assert contract.total_brands() == 1


def test_add_attestor_owner_only(direct_vm, direct_deploy, direct_owner, direct_bob):
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    bob_hex = _probe_hex(direct_vm, contract, direct_bob)
    direct_vm.sender = direct_bob
    with direct_vm.expect_revert("Owner role required"):
        contract.add_attestor(bob_hex)


def test_revoke_wallet_blocks_submit(direct_vm, direct_deploy, direct_owner):
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    owner_hex = contract.get_config()["owner"]
    contract.register_brand(BRAND, "Acme Eco", "acme-eco.example")
    contract.authorize_wallet(BRAND, owner_hex)
    contract.revoke_wallet(BRAND, owner_hex)
    assert contract.is_authorized(BRAND, owner_hex) is False
    _mock_evidence(direct_vm)
    _mock_llm(direct_vm, 90)
    with direct_vm.expect_revert("not authorized"):
        contract.submit_claim(BRAND, "A claim", ["QmX"])


def test_score_bin_boundaries(direct_vm, direct_deploy, direct_owner):
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    owner_hex = contract.get_config()["owner"]
    contract.register_brand(BRAND, "Acme Eco", "acme-eco.example")
    contract.authorize_wallet(BRAND, owner_hex)

    cases = [(10, 0, "FALSE"), (35, 1, "MISLEADING"), (55, 2, "UNVERIFIABLE"),
             (75, 3, "MOSTLY_TRUE"), (95, 4, "TRUE")]
    for i, (score, want_bin, want_label) in enumerate(cases):
        direct_vm.clear_mocks()
        _mock_evidence(direct_vm)
        direct_vm.mock_llm(PROMPT_RE, json.dumps({"score": score, "rationale": "x"}))
        contract.submit_claim(BRAND, f"claim {i}", ["QmX"])
        claim = contract.get_claim(i)
        assert claim["verdict_bin"] == want_bin, f"score {score}"
        assert claim["verdict_label"] == want_label


def test_challenge_reappraises_and_counts_appeal(direct_vm, direct_deploy, direct_owner):
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    owner_hex = contract.get_config()["owner"]
    contract.register_brand(BRAND, "Acme Eco", "acme-eco.example")
    contract.authorize_wallet(BRAND, owner_hex)
    _mock_evidence(direct_vm)
    _mock_llm(direct_vm, 30)
    contract.submit_claim(BRAND, "claim", ["QmOrig"])
    assert contract.get_claim(0)["verdict_bin"] == 1

    direct_vm.clear_mocks()
    _mock_evidence(direct_vm, body="New independent lab report substantiates the claim.")
    _mock_llm(direct_vm, 85, "Lab report substantiates the claim.")
    contract.challenge_claim(0, ["QmNew"])

    claim = contract.get_claim(0)
    assert claim["verdict_bin"] == 4
    assert claim["appeals"] == 1
    assert set(claim["evidence_cids"]) == {"QmOrig", "QmNew"}


def test_empty_and_missing_inputs(direct_vm, direct_deploy, direct_owner):
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    owner_hex = contract.get_config()["owner"]
    contract.register_brand(BRAND, "Acme Eco", "acme-eco.example")
    contract.authorize_wallet(BRAND, owner_hex)
    with direct_vm.expect_revert("Claim text is required"):
        contract.submit_claim(BRAND, "   ", ["QmX"])
    with direct_vm.expect_revert("evidence CID is required"):
        contract.submit_claim(BRAND, "A claim", [])
    with direct_vm.expect_revert("Unknown claim id"):
        contract.get_claim(999)


def test_get_brands_and_config(direct_vm, direct_deploy, direct_owner):
    direct_vm.sender = direct_owner
    contract = direct_deploy(CONTRACT, GATEWAY)
    contract.register_brand("acme-eco", "Acme Eco", "acme-eco.example")
    contract.register_brand("nimbus", "Nimbus", "nimbus.example")
    cfg = contract.get_config()
    assert cfg["total_brands"] == 2
    brands = contract.get_brands(0, 50)
    assert {b["brand_id"] for b in brands} == {"acme-eco", "nimbus"}
    assert all(b["active"] for b in brands)


def _probe_hex(direct_vm, contract, addr):
    """Discover a fixture address's canonical hex via the whoami() view."""
    prev = direct_vm.sender
    direct_vm.sender = addr
    h = contract.whoami()
    direct_vm.sender = prev
    return h
