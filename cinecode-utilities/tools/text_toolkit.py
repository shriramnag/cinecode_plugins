"""Text Toolkit — small text utilities (count, transform, base64)."""

import base64


def text_stats(text: str) -> str:
    """Count words, characters and lines in some text."""
    words = len(text.split())
    chars = len(text)
    lines = len(text.splitlines()) or (1 if text else 0)
    return f"{words} words, {chars} characters, {lines} line(s)."


def change_case(text: str, style: str = "upper") -> str:
    """Change the case of text. style = upper | lower | title | swap."""
    style = (style or "upper").lower().strip()
    fn = {
        "upper": str.upper, "lower": str.lower,
        "title": str.title, "swap": str.swapcase,
    }.get(style)
    if fn is None:
        return "Use style: upper, lower, title or swap."
    return fn(text)


def base64_encode(text: str) -> str:
    """Base64-encode some text."""
    return base64.b64encode(text.encode("utf-8")).decode("ascii")


def base64_decode(text: str) -> str:
    """Base64-decode some text."""
    try:
        return base64.b64decode(text.encode("ascii")).decode("utf-8", "replace")
    except Exception as e:  # noqa: BLE001
        return f"Not valid base64: {e}"


CINECODE_PLUGIN = {
    "name": "text_toolkit",
    "description": "Text utilities: word/char count, case change, base64 encode/decode.",
    "tools": [
        {
            "name": "text_stats",
            "description": "Count words, characters and lines in text.",
            "parameters": {
                "type": "object",
                "properties": {"text": {"type": "string", "description": "The text to measure"}},
                "required": ["text"],
            },
            "function": text_stats,
        },
        {
            "name": "change_case",
            "description": "Change text case (upper, lower, title, swap).",
            "parameters": {
                "type": "object",
                "properties": {
                    "text": {"type": "string", "description": "The text to transform"},
                    "style": {"type": "string", "description": "upper | lower | title | swap"},
                },
                "required": ["text"],
            },
            "function": change_case,
        },
        {
            "name": "base64_encode",
            "description": "Base64-encode text.",
            "parameters": {
                "type": "object",
                "properties": {"text": {"type": "string", "description": "Text to encode"}},
                "required": ["text"],
            },
            "function": base64_encode,
        },
        {
            "name": "base64_decode",
            "description": "Base64-decode text.",
            "parameters": {
                "type": "object",
                "properties": {"text": {"type": "string", "description": "Base64 to decode"}},
                "required": ["text"],
            },
            "function": base64_decode,
        },
    ],
}
