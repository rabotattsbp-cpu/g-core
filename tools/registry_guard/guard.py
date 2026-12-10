#!/usr/bin/env python3
"""Candidate validator; not a write service or authentication provider."""
import argparse
import hashlib
import json
import re
import subprocess
import tempfile
from datetime import date
import unicodedata
from pathlib import Path

MAX_BYTES = 512 * 1024
DOMAIN = "g-registry-approval-v1"
SCOPES = {"rules", "buttons"}
MONTHS = "января февраля марта апреля мая июня июля августа сентября октября ноября декабря".split()
ED25519_SPKI = bytes.fromhex("302a300506032b6570032100")

class Rejected(ValueError):
    pass

def require(condition, reason):
    if not condition:
        raise Rejected(reason)

def sha(data):
    return hashlib.sha256(data).hexdigest()

def parse(data):
    require(0 < len(data) <= MAX_BYTES, "invalid document size")
    try:
        s = data.decode("utf-8", errors="strict")
    except UnicodeError as exc:
        raise Rejected("invalid UTF-8") from exc
    require(not any(ord(c) < 32 and c not in "\n\t" for c in s), "control characters")
    require(not any(unicodedata.category(c) in {"Cf", "Zl", "Zp"} for c in s),
            "invisible formatting or line controls")
    require(s.endswith("\n"), "missing final newline")
    versions = list(re.finditer(r"(?m)^Версия регламента: ([0-9]{1,6})\.([0-9]{1,6}) · ([0-9]{1,2}) ([а-я]+) ([0-9]{4}) г\.$", s))
    require(len(versions) == 1, "expected exactly one version")
    v = versions[0]
    try:
        version_date = date(int(v.group(5)), MONTHS.index(v.group(4))+1, int(v.group(3)))
    except ValueError as exc:
        raise Rejected("invalid version date") from exc
    headings = list(re.finditer(r"(?m)^##[ \t]+([1-4])\.[ \t]+[^\n]+$", s))
    all_h2 = list(re.finditer(r"(?m)^ {0,3}##(?:[ \t]+|$)", s))
    require([m.group(1) for m in headings] == ["1","2","3","4"] and
            len(all_h2) == 4, "ambiguous top-level sections")
    require(v.end() < headings[0].start(), "version outside preamble")
    parts = [s[:headings[0].start()]]
    for i, h in enumerate(headings):
        parts.append(s[h.start():headings[i+1].start() if i+1 < len(headings) else len(s)])
    # Only the complete validated version/date line may vary.
    parts[0] = parts[0][:v.start()] + "<VERSION>" + parts[0][v.end():]
    return (int(v.group(1)), int(v.group(2))), version_date, parts

def validate(base, candidate, scope):
    require(scope in SCOPES, "invalid scope")
    vb, db, b = parse(base)
    vc, dc, c = parse(candidate)
    require(vc > vb, "version must increase")
    require(dc >= db, "version date must not decrease")
    require(b[0] == c[0], "preamble changed outside version line")
    if scope == "buttons":
        require(all(b[i] == c[i] for i in (1,3,4)), "buttons scope changed protected sections")
        require(b[2] != c[2], "no button change")
    else:
        require(b[2] == c[2], "rules scope changed button section")
        require(any(b[i] != c[i] for i in (1,3,4)), "no rules change")
    return {"domain":DOMAIN, "scope":scope, "base_sha256":sha(base),
            "candidate_sha256":sha(candidate), "version":"%d.%d" % vc}

def manifest_bytes(manifest):
    return (json.dumps(manifest, sort_keys=True, separators=(",", ":"), ensure_ascii=True) + "\n").encode("ascii")

def verify(base, candidate, scope, manifest, signature, public_key, expected_base_sha256):
    require(re.fullmatch(r"[a-f0-9]{64}", expected_base_sha256) is not None, "invalid trusted base digest")
    require(sha(base) == expected_base_sha256, "stale or substituted base")
    expected = manifest_bytes(validate(base, candidate, scope))
    require(manifest == expected, "approval does not match candidate, base or scope")
    require(len(signature) == 64, "invalid Ed25519 signature length")
    # The caller MUST supply a trusted, externally pinned public key and current base.
    # This program cannot establish caller identity, trust in the key, or atomic publication.
    with tempfile.TemporaryDirectory() as d:
        p = Path(d)
        (p/"approval").write_bytes(expected)
        (p/"signature").write_bytes(signature)
        try:
            pub = subprocess.run(["openssl", "pkey", "-pubin", "-in", str(public_key),
                "-outform", "DER"], capture_output=True, timeout=10)
            require(pub.returncode == 0 and len(pub.stdout) == 44 and
                    pub.stdout.startswith(ED25519_SPKI), "expected Ed25519 public key")
            (p/"public.der").write_bytes(pub.stdout)
            result = subprocess.run(["openssl", "pkeyutl", "-verify", "-pubin",
                "-inkey", str(p/"public.der"), "-keyform", "DER", "-rawin", "-in", str(p/"approval"),
                "-sigfile", str(p/"signature")], capture_output=True, timeout=10)
        except (OSError, subprocess.TimeoutExpired) as exc:
            raise Rejected("signature verifier unavailable") from exc
        require(result.returncode == 0, "approval signature rejected")
    return expected

def read_document(path):
    with open(path, "rb") as f:
        data = f.read(MAX_BYTES + 1)
    require(len(data) <= MAX_BYTES, "document exceeds limit")
    return data

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("mode", choices=["prepare", "verify"])
    p.add_argument("--base", required=True, type=Path)
    p.add_argument("--candidate", required=True, type=Path)
    p.add_argument("--scope", required=True, choices=sorted(SCOPES))
    p.add_argument("--manifest", type=Path)
    p.add_argument("--signature", type=Path)
    p.add_argument("--public-key", type=Path)
    p.add_argument("--expected-base-sha256")
    a = p.parse_args()
    try:
        base, candidate = read_document(a.base), read_document(a.candidate)
        if a.mode == "prepare":
            # Never describes an unsigned candidate as authorized.
            print(manifest_bytes(validate(base, candidate, a.scope)).decode("ascii"), end="")
        else:
            require(all((a.manifest,a.signature,a.public_key,a.expected_base_sha256)), "missing approval inputs")
            verify(base,candidate,a.scope,read_document(a.manifest),read_document(a.signature),
                   a.public_key,a.expected_base_sha256)
            print("Signature and candidate verified; no publication performed.")
    except (Rejected, OSError) as exc:
        p.exit(1, "REJECTED: " + str(exc) + "\n")
if __name__ == "__main__":
    main()
