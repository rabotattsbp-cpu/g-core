# G Registry Guard v0.1 — candidate validator

Status: prototype, not enabled on main; no access settings changed. The central registry remains authoritative. This tool cannot authenticate a ChatGPT conversation or stop direct pushes. A caller-supplied key or scope alone is not authorization. A trusted deployment must pin owner-controlled public keys outside candidate-controlled code, obtain the current base from main, verify approval and perform an atomic compare-and-swap publication; it must enforce separate authorization for rules/buttons and reject all other writers. No private keys or credentials belong in this repository. A SHA is integrity evidence, not identity.

Scope: buttons can change section 2 plus version digits; rules can change sections 1, 3, 4 plus version digits. Mixed changes are rejected; prepare separate proposals. Section boundaries are deliberately strict for the existing registry format; future structural migrations need separately reviewed validator changes. No text is automatically published.

Prepare an unsigned proposal:
    python3 tools/registry_guard/guard.py prepare --base base.md --candidate candidate.md --scope rules

The output is canonical JSON containing the scope, base SHA-256, candidate SHA-256 and version. The owner signs the exact bytes separately with Ed25519. The future trusted publisher must supply the independently obtained expected current base digest and pinned public key, then invoke verify with --manifest, --signature, --public-key and --expected-base-sha256. The CLI only validates; it does not write or merge anything. Never accept keys, trusted digests or verifier code from a proposed change.

Tests: python3 tools/registry_guard/test_guard.py -v . The three classes Primary, Independent and Stress can run separately. Tests use disposable generated keys; production key enrollment, revocation, replay protection across rollback and atomic write enforcement are not implemented. Existing app release tests and actual iPhone checks are not replaced.

Next: owner agreement on branch protection, no bypass for automation, independent approval identity and protected verifier configuration, then integration and hostile end-to-end testing against a disposable repository. Do not enable a required check until verified to avoid locking out legitimate changes. A workflow edited by a PR cannot be its own sole authorization authority. GitHub has no reliable native distinction between chats sharing a connection.
