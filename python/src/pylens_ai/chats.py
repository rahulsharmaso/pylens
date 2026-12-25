"""Finds and reads chats. Follows lib/capture/parse.ts and chunk.ts on the website."""

import hashlib
import json
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import List, Optional

MAX_TURN_CHARS = 20_000
MAX_CHUNK_CHARS = 24_000

_NOISE = re.compile(
    r"<(system-reminder|browser_instruction|ide_selection|ide_opened_file|local-command-stdout"
    r"|local-command-caveat|command-name|command-message|command-args|task-notification)>[\s\S]*?</\1>"
)


@dataclass
class Turn:
    role: str
    text: str
    at: Optional[str] = None


@dataclass
class Chat:
    title: str
    tool: str = "text"
    external_id: Optional[str] = None
    turns: List[Turn] = field(default_factory=list)
    unreadable: int = 0

    def identity(self):
        """Stable per chat, so sending a longer version continues where it stopped."""
        joined = "\n".join(turn.text for turn in self.turns)
        return self.external_id or hashlib.sha256(joined.encode("utf-8", "replace")).hexdigest()


def claude_chats(folder: Optional[Path]) -> List[Path]:
    """Claude Code chats for one project folder, or for every folder. Newest first."""
    root = Path.home() / ".claude" / "projects"
    if folder is None:
        files = root.glob("*/*.jsonl")
    else:
        files = (root / re.sub(r"[^A-Za-z0-9]", "-", str(folder))).glob("*.jsonl")
    return sorted(files, key=lambda path: path.stat().st_mtime, reverse=True)


def read_chat(path: Path) -> Chat:
    raw = path.read_text(encoding="utf-8", errors="replace")
    return _parse_claude_code(raw, path.name) or _parse_text(raw, path.name)


def _parse_claude_code(raw: str, fallback_title: str) -> Optional[Chat]:
    lines = [line for line in raw.split("\n") if line.strip()]
    if not lines or not lines[0].lstrip().startswith("{"):
        return None
    chat = Chat(title=fallback_title, tool="claude-code")
    seen = set()
    recognized = False
    for line in lines:
        try:
            record = json.loads(line)
        except ValueError:
            chat.unreadable += 1
            continue
        if not isinstance(record, dict):
            continue
        kind = record.get("type")
        if kind == "ai-title" and isinstance(record.get("aiTitle"), str):
            chat.title = record["aiTitle"]
        if kind not in ("user", "assistant") or not isinstance(record.get("message"), dict):
            continue
        recognized = True
        if chat.external_id is None and isinstance(record.get("sessionId"), str):
            chat.external_id = record["sessionId"]
        # Sub-agent traffic and injected context are not part of the conversation.
        if record.get("isSidechain") or record.get("isMeta"):
            continue
        uuid = record.get("uuid")
        if uuid:
            if uuid in seen:
                continue
            seen.add(uuid)
        text = _message_text(record["message"].get("content"))
        if text:
            _push_turn(chat.turns, Turn(kind, text, record.get("timestamp")))
    return chat if recognized else None


def _message_text(content) -> str:
    """Keeps spoken text only: no tool calls, tool output, files or reasoning."""
    if isinstance(content, str):
        parts = [content]
    elif isinstance(content, list):
        parts = [
            part["text"]
            for part in content
            if isinstance(part, dict) and part.get("type") == "text" and isinstance(part.get("text"), str)
        ]
    else:
        parts = []
    return _NOISE.sub("", "\n".join(parts)).strip()


def _parse_text(raw: str, fallback_title: str) -> Chat:
    chat = Chat(title=fallback_title)
    if raw.strip():
        _push_turn(chat.turns, Turn("user", raw.strip()))
    return chat


def _push_turn(turns: List[Turn], turn: Turn) -> None:
    """Splits very long messages so that every turn fits in one request."""
    rest = turn.text
    while len(rest) > MAX_TURN_CHARS:
        newline = rest.rfind("\n", 0, MAX_TURN_CHARS + 1)
        cut = newline if newline > MAX_TURN_CHARS / 2 else MAX_TURN_CHARS
        turns.append(Turn(turn.role, rest[:cut], turn.at))
        rest = rest[cut:].lstrip()
    if rest:
        turns.append(Turn(turn.role, rest, turn.at))


def render(turn: Turn, tool: str) -> str:
    return turn.text if tool == "text" else f"{'User' if turn.role == 'user' else 'Assistant'}: {turn.text}"


def chunk_turns(turns: List[Turn], turns_done: int, tool: str) -> List[dict]:
    """Groups turns into requests, starting after the turns the server has already read."""
    chunks: List[dict] = []
    for index in range(turns_done, len(turns)):
        turn, text = turns[index], render(turns[index], tool)
        last = chunks[-1] if chunks else None
        if last and len(last["text"]) + len(text) + 2 <= MAX_CHUNK_CHARS:
            last["text"] += "\n\n" + text
            last["throughTurn"] = index + 1
        else:
            last = {"fromTurn": index, "throughTurn": index + 1, "text": text}
            chunks.append(last)
        if turn.at:
            last["at"] = turn.at
    return chunks
