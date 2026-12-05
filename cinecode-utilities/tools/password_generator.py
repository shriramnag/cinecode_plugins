"""Password Generator — strong random passwords, using Python's `secrets`."""

import secrets
import string


def generate_password(length: int = 16, symbols: bool = True) -> str:
    """Generate a cryptographically strong random password."""
    length = max(6, min(128, int(length)))
    alphabet = string.ascii_letters + string.digits
    if symbols:
        alphabet += "!@#$%^&*()-_=+[]{}"
    pwd = "".join(secrets.choice(alphabet) for _ in range(length))
    return f"Generated password ({length} chars): {pwd}"


def generate_passphrase(words: int = 4) -> str:
    """Generate a memorable passphrase from common words."""
    wordlist = (
        "apple river tiger cloud stone maple ember frost coral otter "
        "amber quartz willow harbor comet meadow pixel raven silver thunder"
    ).split()
    words = max(2, min(10, int(words)))
    picked = [secrets.choice(wordlist).capitalize() for _ in range(words)]
    num = secrets.randbelow(100)
    return f"Passphrase: {'-'.join(picked)}-{num}"


CINECODE_PLUGIN = {
    "name": "password_generator",
    "description": "Create strong random passwords and memorable passphrases.",
    "tools": [
        {
            "name": "generate_password",
            "description": "Generate a strong random password. Use for 'make me a password'.",
            "parameters": {
                "type": "object",
                "properties": {
                    "length": {"type": "integer", "description": "Password length (default 16)"},
                    "symbols": {"type": "boolean", "description": "Include symbols (default true)"},
                },
                "required": [],
            },
            "function": generate_password,
        },
        {
            "name": "generate_passphrase",
            "description": "Generate a memorable word-based passphrase.",
            "parameters": {
                "type": "object",
                "properties": {
                    "words": {"type": "integer", "description": "How many words (default 4)"},
                },
                "required": [],
            },
            "function": generate_passphrase,
        },
    ],
}
