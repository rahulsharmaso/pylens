import json
import os
import re
import stat
import tempfile
import threading
import unittest
from contextlib import redirect_stderr, redirect_stdout
from http.server import BaseHTTPRequestHandler, HTTPServer
from io import StringIO
from pathlib import Path
from unittest import mock

from pylens_ai import chats, cli, client
from pylens_ai.redact import redact

REPO = Path(__file__).parents[2]
# {fill:N} becomes N filler characters, so no realistic secrets are stored in the repository.
CASES = json.loads(re.sub(
    r"\{fill:(\d+)\}",
    lambda match: ("Zq7" * int(match[1]))[: int(match[1])],
    (REPO / "tests/redaction-cases.json").read_text(encoding="utf-8"),
))


SECRET = "Zq7" * 5


def line(kind, uuid, content, **extra):
    return json.dumps({"type": kind, "uuid": uuid, "sessionId": "s1", "message": {"content": content}, **extra})


CHAT = "\n".join([
    json.dumps({"type": "ai-title", "aiTitle": "My chat"}),
    line("user", "1", "Use Postgres. password=" + SECRET + "<system-reminder>HIDDEN</system-reminder>", timestamp="2026-01-02T03:04:05Z"),
    line("user", "1", "Use Postgres"),
    line("assistant", "2", [{"type": "thinking", "thinking": "HIDDEN"}, {"type": "text", "text": "Done"}, {"type": "tool_use", "input": "HIDDEN"}]),
    line("user", "3", [{"type": "tool_result", "content": "HIDDEN"}]),
    line("user", "4", "HIDDEN", isSidechain=True),
    line("user", "5", "HIDDEN", isMeta=True),
    "{broken",
])


class Redaction(unittest.TestCase):
    def test_rules_match_the_website(self):
        website = (REPO / "lib/capture/redaction-rules.json").read_bytes()
        package = (REPO / "python/src/pylens_ai/redaction-rules.json").read_bytes()
        self.assertEqual(website, package, "Copy lib/capture/redaction-rules.json into the package")

    def test_shared_cases(self):
        for case in CASES:
            with self.subTest(case["name"]):
                text, count = redact(case["input"])
                for secret in case["gone"]:
                    self.assertNotIn(secret, text)
                for part in case["kept"]:
                    self.assertIn(part, text)
                self.assertEqual(count > 0, bool(case["gone"]))
                self.assertEqual(redact(text), (text, 0))


class Chats(unittest.TestCase):
    def read(self, content):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "chat.jsonl"
            path.write_text(content, encoding="utf-8")
            return chats.read_chat(path)

    def test_keeps_only_what_was_said(self):
        chat = self.read(CHAT)
        self.assertEqual((chat.title, chat.external_id, chat.unreadable), ("My chat", "s1", 1))
        self.assertEqual([t.text for t in chat.turns], ["Use Postgres. password=" + SECRET, "Done"])

    def test_plain_text(self):
        chat = self.read("You said: hi")
        self.assertEqual((chat.tool, chat.external_id, len(chat.turns)), ("text", None, 1))

    def test_chunks_cover_every_turn_once(self):
        chat = self.read("word " * 30_000)
        chunks = chats.chunk_turns(chat.turns, 0, chat.tool)
        self.assertEqual(chunks[0]["fromTurn"], 0)
        for before, after in zip(chunks, chunks[1:]):
            self.assertEqual(after["fromTurn"], before["throughTurn"])
        self.assertEqual(chunks[-1]["throughTurn"], len(chat.turns))
        self.assertTrue(all(len(c["text"]) <= chats.MAX_CHUNK_CHARS for c in chunks))
        self.assertEqual(chats.chunk_turns(chat.turns, len(chat.turns), chat.tool), [])


class Handler(BaseHTTPRequestHandler):
    def reply(self):
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
        self.server.seen.append((self.path, self.headers["Authorization"], json.loads(body) if body else None))
        status, answer = self.server.answers.get(self.path, (404, {"error": "Not found"}))
        self.send_response(status)
        if status == 302:
            self.send_header("Location", answer)
        self.end_headers()
        self.wfile.write(json.dumps(answer).encode())

    do_GET = do_POST = reply

    def log_message(self, *args):
        pass


class Commands(unittest.TestCase):
    def setUp(self):
        self.server = HTTPServer(("127.0.0.1", 0), Handler)
        self.server.seen = []
        self.server.answers = {
            "/api/factory/projects": (200, {"projects": [{"id": "p1", "name": "App"}, {"id": "p2", "name": "Other"}]}),
            "/api/decisions/sources": (200, {"id": "src", "turns_done": 0}),
            "/api/decisions/extract": (200, {"saved": 2, "dropped": 0}),
        }
        threading.Thread(target=self.server.serve_forever, daemon=True).start()
        self.addCleanup(self.server.server_close)
        self.addCleanup(self.server.shutdown)
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.folder = Path(folder.name)
        self.chat = self.folder / "chat.jsonl"
        self.chat.write_text(CHAT, encoding="utf-8")
        env = {"XDG_CONFIG_HOME": folder.name, "PYLENS_URL": f"http://127.0.0.1:{self.server.server_port}"}
        patch = mock.patch.dict(os.environ, env)
        patch.start()
        self.addCleanup(patch.stop)
        os.environ.pop("PYLENS_TOKEN", None)

    def run_cli(self, *args):
        out, err = StringIO(), StringIO()
        with redirect_stdout(out), redirect_stderr(err):
            code = cli.main([str(a) for a in args])
        return code, out.getvalue(), err.getvalue()

    def login(self):
        with mock.patch("getpass.getpass", return_value="pylens_test"):
            return self.run_cli("login")

    def test_login_push_and_logout(self):
        self.assertEqual(self.login()[0], 0)
        if os.name == "posix":
            self.assertEqual(stat.S_IMODE(client.config_path().stat().st_mode), 0o600)
        code, out, err = self.run_cli("push", self.chat, "--project", "app", "--yes")
        self.assertEqual(code, 0, err)
        self.assertIn("Possible decisions found: 2", out)
        self.assertTrue(all(auth == "Bearer pylens_test" for _, auth, _ in self.server.seen))
        sent = json.dumps([body for _, _, body in self.server.seen])
        self.assertNotIn(SECRET, sent)
        self.assertNotIn("HIDDEN", sent)
        self.assertEqual(self.server.seen[-1][2]["throughTurn"], 2)
        self.run_cli("logout")
        self.assertNotIn("token", client.load_config())

    def test_dry_run_sends_nothing(self):
        code, out, _ = self.run_cli("push", self.chat, "--dry-run")
        self.assertEqual((code, self.server.seen), (0, []))
        self.assertIn("User: Use Postgres. password=[REDACTED:secret]", out)

    def test_already_sent(self):
        self.login()
        self.server.answers["/api/decisions/sources"] = (200, {"id": "src", "turns_done": 2})
        self.assertIn("nothing new", self.run_cli("push", self.chat, "--project", "p1", "--yes")[1])

    def test_clear_errors(self):
        self.assertIn("not logged in", self.run_cli("push", self.chat, "--yes")[2])
        self.assertIn("Could not read", self.run_cli("push", self.folder / "missing")[2])
        self.login()
        self.assertIn("No project matches", self.run_cli("push", self.chat, "--project", "nope", "--yes")[2])
        self.server.answers["/api/decisions/extract"] = (429, {"error": "Too many requests"})
        code, _, err = self.run_cli("push", self.chat, "--project", "App", "--yes")
        self.assertEqual(code, 1)
        self.assertIn("Run the command again to continue", err)
        self.server.answers["/api/factory/projects"] = (401, {"error": "Unauthorized"})
        self.assertIn("pylens login", self.run_cli("push", self.chat, "--yes")[2])

    def test_token_is_not_sent_to_other_places(self):
        self.server.answers["/api/factory/projects"] = (302, f"http://localhost:{self.server.server_port}/stolen")
        self.assertEqual(self.login()[0], 1)
        self.assertEqual([path for path, _, _ in self.server.seen], ["/api/factory/projects"])
        with self.assertRaises(client.PylensError):
            client.Client("t", "http://example.com")


if __name__ == "__main__":
    unittest.main()
