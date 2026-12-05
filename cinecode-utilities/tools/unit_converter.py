"""Unit Converter — length, weight and temperature conversions for MYRAA."""

_LENGTH = {  # metres per unit
    "mm": 0.001, "cm": 0.01, "m": 1.0, "km": 1000.0,
    "in": 0.0254, "inch": 0.0254, "ft": 0.3048, "feet": 0.3048,
    "yd": 0.9144, "mi": 1609.344, "mile": 1609.344,
}
_WEIGHT = {  # grams per unit
    "mg": 0.001, "g": 1.0, "kg": 1000.0, "ton": 1_000_000.0,
    "oz": 28.349523125, "lb": 453.59237, "lbs": 453.59237,
}


def convert_length(value: float, from_unit: str, to_unit: str) -> str:
    """Convert a length between units (mm, cm, m, km, in, ft, yd, mi)."""
    f, t = from_unit.lower().strip(), to_unit.lower().strip()
    if f not in _LENGTH or t not in _LENGTH:
        return f"Unknown length unit. Use: {', '.join(sorted(_LENGTH))}"
    out = float(value) * _LENGTH[f] / _LENGTH[t]
    return f"{value} {from_unit} = {round(out, 6)} {to_unit}"


def convert_weight(value: float, from_unit: str, to_unit: str) -> str:
    """Convert a weight between units (mg, g, kg, ton, oz, lb)."""
    f, t = from_unit.lower().strip(), to_unit.lower().strip()
    if f not in _WEIGHT or t not in _WEIGHT:
        return f"Unknown weight unit. Use: {', '.join(sorted(_WEIGHT))}"
    out = float(value) * _WEIGHT[f] / _WEIGHT[t]
    return f"{value} {from_unit} = {round(out, 6)} {to_unit}"


def convert_temperature(value: float, from_unit: str, to_unit: str) -> str:
    """Convert a temperature between C, F and K."""
    f, t = from_unit.lower().strip()[0], to_unit.lower().strip()[0]
    v = float(value)
    celsius = {"c": v, "f": (v - 32) * 5 / 9, "k": v - 273.15}.get(f)
    if celsius is None:
        return "Use C, F or K."
    out = {"c": celsius, "f": celsius * 9 / 5 + 32, "k": celsius + 273.15}.get(t)
    if out is None:
        return "Use C, F or K."
    return f"{value}°{from_unit.upper()[0]} = {round(out, 2)}°{to_unit.upper()[0]}"


CINECODE_PLUGIN = {
    "name": "unit_converter",
    "description": "Convert length, weight and temperature units.",
    "tools": [
        {
            "name": "convert_length",
            "description": "Convert a length (e.g. '5 km to miles', '12 inches to cm').",
            "parameters": {
                "type": "object",
                "properties": {
                    "value": {"type": "number", "description": "The number to convert"},
                    "from_unit": {"type": "string", "description": "Source unit e.g. km, ft, in"},
                    "to_unit": {"type": "string", "description": "Target unit e.g. mi, m, cm"},
                },
                "required": ["value", "from_unit", "to_unit"],
            },
            "function": convert_length,
        },
        {
            "name": "convert_weight",
            "description": "Convert a weight (e.g. '2 kg to lb', '16 oz to g').",
            "parameters": {
                "type": "object",
                "properties": {
                    "value": {"type": "number", "description": "The number to convert"},
                    "from_unit": {"type": "string", "description": "Source unit e.g. kg, lb, oz"},
                    "to_unit": {"type": "string", "description": "Target unit e.g. g, kg, lb"},
                },
                "required": ["value", "from_unit", "to_unit"],
            },
            "function": convert_weight,
        },
        {
            "name": "convert_temperature",
            "description": "Convert a temperature between Celsius, Fahrenheit and Kelvin.",
            "parameters": {
                "type": "object",
                "properties": {
                    "value": {"type": "number", "description": "The temperature value"},
                    "from_unit": {"type": "string", "description": "C, F or K"},
                    "to_unit": {"type": "string", "description": "C, F or K"},
                },
                "required": ["value", "from_unit", "to_unit"],
            },
            "function": convert_temperature,
        },
    ],
}
