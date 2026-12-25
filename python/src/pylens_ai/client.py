"""Talks to pylens.org and keeps the access token."""

import json
import os
import urllib.error
import urllib.request
from pathlib import Path
from urllib.parse import urlsplit

from . import __version__

DEFAULT_URL = "https://www.pylens.org"


class PylensError(Exception):
    """An error whose message is meant for the person using the command."""


def config_path() -> Path:
    base = os.environ.get("XDG_CONFIG_HOME")
    return (Path(base) if base else Path.home() / ".config") / "pylens" / "config.json"


def load_config() -> dict:
    try:
        config = json.loads(config_path().read_text(encoding="utf-8"))
    except (FileNotFoundError, ValueError):
        return {}
    return config if isinstance(config, dict) else {}


def save_config(config: dict) -> None:
    path = config_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_suffix(".tmp")
    temporary.unlink(missing_ok=True)
    # Created with owner-only access, so the token is never readable by other users.
    handle = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(handle, "w", encoding="utf-8") as file:
        json.dump(config, file, indent=2)
    os.replace(temporary, path)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    """urllib would send the token along to wherever a redirect points."""

    def redirect_request(self, *args, **kwargs):
        return None


class Client:
    def __init__(self, token: str, url: str = ""):
        self.token = token
        self.url = (url or os.environ.get("PYLENS_URL") or DEFAULT_URL).rstrip("/")
        parts = urlsplit(self.url)
        if parts.scheme != "https" and parts.hostname not in ("localhost", "127.0.0.1"):
            raise PylensError("The Pylens address must start with https://")
        self._opener = urllib.request.build_opener(_NoRedirect)

    def request(self, method: str, path: str, body=None):
        request = urllib.request.Request(
            self.url + path,
            method=method,
            data=None if body is None else json.dumps(body).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {self.token}",
                "Content-Type": "application/json",
                "User-Agent": f"pylens-ai/{__version__}",
            },
        )
        try:
            with self._opener.open(request, timeout=90) as response:
                return json.loads(response.read() or b"null")
        except urllib.error.HTTPError as error:
            if error.code == 401:
                raise PylensError("The access token was not accepted. Run: pylens login") from None
            try:
                message = json.loads(error.read())["error"]
            except (ValueError, KeyError, TypeError):
                message = "Pylens could not complete the request"
            raise PylensError(f"{message} (HTTP {error.code})") from None
        except (urllib.error.URLError, TimeoutError, ConnectionError) as error:
            raise PylensError(f"Could not reach {self.url}: {getattr(error, 'reason', error)}") from None
        except ValueError:
            raise PylensError("Pylens sent a reply that could not be read") from None
