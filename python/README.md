# pylens-ai

Send your AI coding chats to [Pylens](https://www.pylens.org), which drafts a log of
what was decided and why. You approve every entry.

```
pip install pylens-ai
pylens login
pylens push
```

Create the token for `pylens login` on pylens.org under **Connect tools**.

## Commands

| Command | What it does |
|---|---|
| `pylens login` | Saves your access token on this computer |
| `pylens push` | Lists the Claude Code chats for this folder and sends the one you choose |
| `pylens push chat.jsonl` | Sends one file. Text and Markdown files work too |
| `pylens push --dry-run` | Prints exactly what would be sent, and sends nothing |
| `pylens logout` | Removes the saved token |

Useful options for `push`: `--project NAME`, `--all` to list chats from every folder,
and `--yes` to skip the confirmation.

`PYLENS_TOKEN` overrides the saved token.

## What is sent

Only what you and the assistant said. Tool output, file contents and hidden reasoning
are left out. Likely secrets, email addresses and your user name in paths are removed
before anything leaves your computer. This is pattern matching and can miss things, so
use `--dry-run` for sensitive chats.

The text goes to an AI provider to find decisions. Pylens stores the decisions and
their quotes, not the chat.

Python 3.9 or newer. No other dependencies.
