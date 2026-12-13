---
name: cinecode-utilities
description: Built-in utility tools for MYRAA in CineCode-AI (by Shriram Nag): EMI & compound interest, length/weight/temp unit converter, strong passwords, text stats/Base64, dice/coin, and jokes.
---
# CineCode Utilities (MYRAA Toolkit)

In CineCode-AI, MYRAA executes these tools natively in Kotlin via `cinecodeUtilityTool` (zero Python startup latency) or via `tools/*.py` in Termux.
Available actions: `loan_emi`, `compound_interest`, `convert_length`, `convert_weight`, `convert_temperature`, `generate_password`, `generate_passphrase`, `text_stats`, `change_case`, `base64_encode`, `base64_decode`, `roll_dice`, `flip_coin`, `random_dad_joke`.
