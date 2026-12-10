import importlib.util
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("guard", Path(__file__).with_name("guard.py"))
g = importlib.util.module_from_spec(spec)
spec.loader.exec_module(g)
BASE = (ROOT / "G_REGISTRY.md").read_bytes()
def candidate(scope):
    s = BASE.decode()
    import re
    s = re.sub(r"(?m)^Версия регламента: (\d+)\.(\d+)",lambda m: "Версия регламента: "+m[1]+"."+str(int(m[2])+1),s,count=1)
    if scope == "rules":
        s = s.replace("1. **Крупные блоки.**", "1. **Крупные блоки.** Тестовое уточнение.",1)
    else:
        s = s.replace("## 2. ","## 2. Тестовое уточнение. ",1)
    return s.encode()

class Primary(unittest.TestCase):
    def test_rules(self):
        self.assertEqual(g.validate(BASE,candidate("rules"),"rules")["scope"],"rules")
    def test_buttons(self):
        self.assertEqual(g.validate(BASE,candidate("buttons"),"buttons")["scope"],"buttons")
    def test_sha(self):
        self.assertEqual(g.validate(BASE,candidate("rules"),"rules")["base_sha256"],g.sha(BASE))
    def test_noop(self):
        with self.assertRaises(g.Rejected): g.validate(BASE,BASE,"rules")
    def test_unknown_scope(self):
        with self.assertRaises(g.Rejected): g.validate(BASE,candidate("rules"),"admin")

    def test_next_date(self):
        import re
        from datetime import timedelta
        _, original, _ = g.parse(BASE)
        new = original + timedelta(days=1)
        c = re.sub(r"(?m)(^Версия регламента: \d+\.\d+ · )[^\n]+",lambda m: m[1]+f"{new.day} {g.MONTHS[new.month-1]} {new.year} г.",candidate("rules").decode(),count=1)
        self.assertEqual(g.validate(BASE,c.encode(),"rules")["scope"],"rules")
    def test_bad_date(self):
        import re
        c = re.sub(r"(?m)(^Версия регламента: \d+\.\d+ · )[^\n]+",r"\g<1>31 февраля 2026 г.",candidate("rules").decode(),count=1)
        with self.assertRaises(g.Rejected): g.validate(BASE,c.encode(),"rules")

class Independent(unittest.TestCase):
    def test_buttons_cannot_change_rules(self):
        with self.assertRaises(g.Rejected): g.validate(BASE,candidate("rules"),"buttons")
    def test_rules_cannot_change_buttons(self):
        with self.assertRaises(g.Rejected): g.validate(BASE,candidate("buttons"),"rules")
    def test_combined_changes(self):
        c = candidate("rules").replace(b"## 2. ",b"## 2. test ",1)
        for scope in g.SCOPES:
            with self.assertRaises(g.Rejected): g.validate(BASE,c,scope)
    def test_duplicate_heading(self):
        c = candidate("buttons")+b"\n## 2. Fake\n"
        with self.assertRaises(g.Rejected): g.validate(BASE,c,"buttons")
    def test_indented_heading(self):
        c = candidate("buttons")+b"\n  ## disguised section\n"
        with self.assertRaises(g.Rejected): g.validate(BASE,c,"buttons")
    def test_stale_base(self):
        with self.assertRaises(g.Rejected): g.verify(BASE,candidate("rules"),"rules",b"",b"",Path("none"),"0"*64)
    def test_preamble(self):
        c = candidate("rules").replace(b"# G ",b"# X ",1)
        with self.assertRaises(g.Rejected): g.validate(BASE,c,"rules")

class Stress(unittest.TestCase):
    def test_size(self):
        with self.assertRaises(g.Rejected): g.parse(b"x"*(g.MAX_BYTES+1))
    def test_invalid_encoding(self):
        with self.assertRaises(g.Rejected): g.parse(b"\xff")
    def test_bidi(self):
        with self.assertRaises(g.Rejected): g.parse(BASE+"\u202e".encode())
    def test_invisible_format(self):
        with self.assertRaises(g.Rejected): g.parse(BASE+"\u200b".encode())
    def test_approval_binding_and_signature(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)
            key, pub, other = p/"key",p/"pub",p/"other"
            for cmd in (["openssl","genpkey","-algorithm","ED25519","-out",str(key)],
                        ["openssl","pkey","-in",str(key),"-pubout","-out",str(pub)],
                        ["openssl","genpkey","-algorithm","ED25519","-out",str(other)],
                        ["openssl","pkey","-in",str(other),"-pubout","-out",str(p/"other.pub")]):
                subprocess.run(cmd,check=True,capture_output=True)
            c=candidate("rules")
            m=g.manifest_bytes(g.validate(BASE,c,"rules"))
            (p/"m").write_bytes(m)
            subprocess.run(["openssl","pkeyutl","-sign","-inkey",str(key),"-rawin","-in",str(p/"m"),"-out",str(p/"sig")],check=True,capture_output=True)
            sig=(p/"sig").read_bytes()
            self.assertEqual(g.verify(BASE,c,"rules",m,sig,pub,g.sha(BASE)),m)
            for bad_sig,bad_key in ((bytes([sig[0]^1])+sig[1:],pub),(sig,p/"other.pub"),(b"",pub)):
                with self.assertRaises(g.Rejected): g.verify(BASE,c,"rules",m,bad_sig,bad_key,g.sha(BASE))
            with self.assertRaises(g.Rejected): g.verify(BASE,c+b"\n","rules",m,sig,pub,g.sha(BASE))
            with self.assertRaises(g.Rejected): g.verify(BASE,c,"rules",m,sig,pub,"0"*64)
if __name__ == "__main__":
    unittest.main()
