"""Removes likely secrets. Uses the same rules file as the website."""

import json
import re
from pathlib import Path

_RULES = [
    (
        re.compile(rule["pattern"], re.ASCII | (re.IGNORECASE if rule.get("ignoreCase") else 0)),
        rule["name"],
        rule.get("keepPrefix", False),
    )
    for rule in json.loads(Path(__file__).with_name("redaction-rules.json").read_text(encoding="utf-8"))
]


def redact(text):
    """Returns the cleaned text and how many items were removed."""
    count = 0
    for regex, name, keep_prefix in _RULES:

        def replace(match, name=name, keep_prefix=keep_prefix):
            nonlocal count
            if "[REDACTED:" not in match.group(0):
                count += 1
            return f"{match.group(1) if keep_prefix else ''}[REDACTED:{name}]"

        text = regex.sub(replace, text)
    return text, count
