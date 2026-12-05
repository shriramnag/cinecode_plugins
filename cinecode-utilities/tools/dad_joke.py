"""Dad Joke — fetches a random joke from a free public API.

Demonstrates a plugin that calls the network (using only the standard library).
No API key needed. Fails gracefully if offline.
"""

import json
import urllib.request


def random_dad_joke() -> str:
    """Fetch a random dad joke from icanhazdadjoke.com."""
    req = urllib.request.Request(
        "https://icanhazdadjoke.com/",
        headers={"Accept": "application/json", "User-Agent": "CineCode-MYRAA-Plugin (dad_joke)"},
    )
    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        joke = str(data.get("joke") or "").strip()
        return joke or "Couldn't get a joke right now."
    except Exception as e:  # noqa: BLE001
        return f"Couldn't reach the joke service: {e}"


CINECODE_PLUGIN = {
    "name": "dad_joke",
    "description": "Tell a random dad joke (fetched from a free public API).",
    "tools": [
        {
            "name": "random_dad_joke",
            "description": "Get a random dad joke. Use when the user asks for a joke.",
            "function": random_dad_joke,
        },
    ],
}
