"""The `pylens` command."""

import argparse
import getpass
import os
import sys
from datetime import datetime
from pathlib import Path

from . import __version__
from .chats import chunk_turns, claude_chats, read_chat, render
from .client import Client, PylensError, config_path, load_config, save_config
from .redact import redact


def main(argv=None) -> int:
    parser = argparse.ArgumentParser(prog="pylens", description="Send AI coding chats to Pylens.")
    parser.add_argument("--version", action="version", version=__version__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("login", help="save your access token").set_defaults(run=login)
    commands.add_parser("logout", help="remove the saved token").set_defaults(run=logout)
    push_parser = commands.add_parser("push", help="send a chat")
    push_parser.add_argument("file", nargs="?", type=Path, help="chat file; leave out to choose from a list")
    push_parser.add_argument("--project", help="Pylens project name or id")
    push_parser.add_argument("--all", action="store_true", help="list chats from every folder")
    push_parser.add_argument("--dry-run", action="store_true", help="print what would be sent, and send nothing")
    push_parser.add_argument("--yes", action="store_true", help="send without asking")
    push_parser.set_defaults(run=push)
    args = parser.parse_args(argv)
    try:
        args.run(args)
        return 0
    except PylensError as error:
        print(f"Error: {error}", file=sys.stderr)
        return 1
    except (KeyboardInterrupt, EOFError):
        print("\nStopped.", file=sys.stderr)
        return 130


def login(_args) -> None:
    print("Create a token on https://www.pylens.org/dashboard/connect")
    token = getpass.getpass("Paste it here (it stays hidden): ").strip()
    if not token:
        raise PylensError("No token was entered")
    Client(token).request("GET", "/api/factory/projects")
    save_config({**load_config(), "token": token})
    print("Logged in.")


def logout(_args) -> None:
    config = load_config()
    if config.pop("token", None):
        save_config(config)
        print("Logged out. To disable the token everywhere, revoke it on pylens.org.")
    else:
        print("You were not logged in.")


def push(args) -> None:
    path = args.file or choose_chat(None if args.all else Path.cwd())
    try:
        chat = read_chat(path)
    except OSError as error:
        raise PylensError(f"Could not read {path}: {error.strerror}") from None
    removed = 0
    for turn in chat.turns:
        turn.text, count = redact(turn.text)
        removed += count
    chat.title = redact(chat.title)[0][:200].strip() or "Untitled chat"
    if not chat.turns:
        raise PylensError("No messages were found in this chat")

    if args.dry_run:
        print("\n\n".join(render(turn, chat.tool) for turn in chat.turns))
    print(f"\nChat: {chat.title}", file=sys.stderr)
    print(f"Messages: {len(chat.turns)}", file=sys.stderr)
    print(f"Possible secrets or personal details removed: {removed}", file=sys.stderr)
    if chat.unreadable:
        print(f"Lines skipped because they could not be read: {chat.unreadable}", file=sys.stderr)
    if args.dry_run:
        print("Dry run: nothing was sent.", file=sys.stderr)
        return

    config = load_config()
    token = os.environ.get("PYLENS_TOKEN") or config.get("token")
    if not token:
        raise PylensError("You are not logged in. Run: pylens login")
    client = Client(token)
    project = choose_project(client, args.project, config)
    if not args.yes and ask(f"Send to “{project['name']}”? [y/N] ").lower() not in ("y", "yes"):
        print("Nothing was sent.")
        return

    source = client.request(
        "POST",
        "/api/decisions/sources",
        {"projectId": project["id"], "externalId": chat.identity(), "title": chat.title, "tool": chat.tool},
    )
    chunks = chunk_turns(chat.turns, source["turns_done"], chat.tool)
    if not chunks:
        print("This chat was already sent and has nothing new.")
        return
    saved = 0
    for number, chunk in enumerate(chunks, 1):
        print(f"Reading part {number} of {len(chunks)}...")
        try:
            result = client.request("POST", "/api/decisions/extract", {"sourceId": source["id"], **chunk})
        except PylensError as error:
            raise PylensError(f"{error}\nWhat was read so far is saved. Run the command again to continue.") from None
        saved += result["saved"]
    print(f"Possible decisions found: {saved}. Review them on {client.url}/dashboard")


def choose_chat(folder) -> Path:
    files = claude_chats(folder)[:15]
    if not files:
        hint = "Try: pylens push --all" if folder else "You can also give a file: pylens push chat.txt"
        raise PylensError(f"No Claude Code chats were found. {hint}")
    for number, path in enumerate(files, 1):
        changed = datetime.fromtimestamp(path.stat().st_mtime).strftime("%Y-%m-%d %H:%M")
        print(f"{number:>3}. {changed}  {read_chat(path).title}")
    return files[pick("Which chat?", len(files))]


def choose_project(client: Client, wanted, config: dict) -> dict:
    projects = client.request("GET", "/api/factory/projects")["projects"]
    if not projects:
        raise PylensError(f"Create a project first on {client.url}/dashboard")
    if wanted:
        matches = [p for p in projects if p["id"] == wanted or p["name"].lower() == wanted.lower()]
        if len(matches) != 1:
            problem = "No project matches" if not matches else "More than one project is called"
            raise PylensError(f"{problem} “{wanted}”. Your projects: {', '.join(p['name'] for p in projects)}")
        project = matches[0]
    else:
        # Remember the project for each folder, so the question comes up only once.
        remembered = config.get("folders", {}).get(str(Path.cwd()))
        project = next((p for p in projects if p["id"] == remembered), None)
        if project is None and len(projects) == 1:
            project = projects[0]
        if project is None:
            for number, item in enumerate(projects, 1):
                print(f"{number:>3}. {item['name']}")
            project = projects[pick("Which project?", len(projects))]
    config.setdefault("folders", {})[str(Path.cwd())] = project["id"]
    save_config(config)
    return project


def pick(question: str, count: int) -> int:
    answer = ask(f"{question} [1-{count}] ")
    if not answer.isdigit() or not 1 <= int(answer) <= count:
        raise PylensError(f"Enter a number from 1 to {count}")
    return int(answer) - 1


def ask(question: str) -> str:
    if not sys.stdin.isatty():
        raise PylensError("This needs an answer. Give a file, --project and --yes to run without questions")
    return input(question).strip()
