"""EMI Calculator — loan monthly payment and simple/compound interest."""


def loan_emi(principal: float, annual_rate: float, months: int) -> str:
    """Calculate the monthly EMI for a loan (principal, annual % rate, tenure in months)."""
    p = float(principal)
    n = max(1, int(months))
    r = float(annual_rate) / 12 / 100  # monthly rate
    if r == 0:
        emi = p / n
    else:
        emi = p * r * (1 + r) ** n / ((1 + r) ** n - 1)
    total = emi * n
    interest = total - p
    return (f"EMI: {round(emi, 2)}/month for {n} months. "
            f"Total payable: {round(total, 2)} (interest {round(interest, 2)}).")


def compound_interest(principal: float, annual_rate: float, years: float, times_per_year: int = 1) -> str:
    """Calculate compound interest / final amount."""
    p = float(principal)
    r = float(annual_rate) / 100
    n = max(1, int(times_per_year))
    t = float(years)
    amount = p * (1 + r / n) ** (n * t)
    return (f"After {years} year(s): amount = {round(amount, 2)}, "
            f"interest = {round(amount - p, 2)}.")


CINECODE_PLUGIN = {
    "name": "emi_calculator",
    "description": "Loan EMI and compound-interest calculators.",
    "tools": [
        {
            "name": "loan_emi",
            "description": "Compute a loan's monthly EMI. Use for 'EMI on 5 lakh at 9% for 24 months'.",
            "parameters": {
                "type": "object",
                "properties": {
                    "principal": {"type": "number", "description": "Loan amount"},
                    "annual_rate": {"type": "number", "description": "Annual interest rate in %"},
                    "months": {"type": "integer", "description": "Tenure in months"},
                },
                "required": ["principal", "annual_rate", "months"],
            },
            "function": loan_emi,
        },
        {
            "name": "compound_interest",
            "description": "Compute compound interest / final amount.",
            "parameters": {
                "type": "object",
                "properties": {
                    "principal": {"type": "number", "description": "Starting amount"},
                    "annual_rate": {"type": "number", "description": "Annual rate in %"},
                    "years": {"type": "number", "description": "Number of years"},
                    "times_per_year": {"type": "integer", "description": "Compounding times/year (default 1)"},
                },
                "required": ["principal", "annual_rate", "years"],
            },
            "function": compound_interest,
        },
    ],
}
