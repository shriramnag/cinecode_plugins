"""Dice & Coin — fun randomizers for MYRAA.

A minimal, dependency-free example plugin. Copy this as a template for your own.
"""

import random


def roll_dice(sides: int = 6, count: int = 1) -> str:
    """Roll `count` dice with `sides` faces and return the results."""
    sides = max(2, min(1000, int(sides)))
    count = max(1, min(20, int(count)))
    rolls = [random.randint(1, sides) for _ in range(count)]
    if count == 1:
        return f"Rolled a d{sides}: {rolls[0]}"
    return f"Rolled {count} x d{sides}: {rolls} — total {sum(rolls)}"


def flip_coin() -> str:
    """Flip a coin and return heads or tails."""
    return random.choice(["Heads", "Tails"])


CINECODE_PLUGIN = {
    "name": "dice_and_coin",
    "description": "Fun randomizers — roll dice and flip a coin.",
    "tools": [
        {
            "name": "roll_dice",
            "description": "Roll one or more dice. Use for 'roll a d20' or 'roll two dice'.",
            "parameters": {
                "type": "object",
                "properties": {
                    "sides": {"type": "integer", "description": "Faces per die (default 6)"},
                    "count": {"type": "integer", "description": "How many dice (default 1)"},
                },
                "required": [],
            },
            "function": roll_dice,
        },
        {
            "name": "flip_coin",
            "description": "Flip a coin. Use when the user asks to flip a coin or decide heads/tails.",
            "function": flip_coin,
        },
    ],
}
