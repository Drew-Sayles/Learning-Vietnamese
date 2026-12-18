#!/usr/bin/env python3
"""Build the bundled phrase JSON from Drew's Google Translate export."""

from __future__ import annotations

import json
import unicodedata
from collections import Counter
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "google_translate_saved.xlsx"
OUTPUT = ROOT / "src" / "data" / "phrases.json"
ALLOWED = {"Vietnamese → English", "English → Vietnamese"}


def nfc(value: object) -> str:
    text = unicodedata.normalize("NFC", str(value or ""))
    return text.replace("\r\n", "\n").replace("\r", "\n").strip()


def word_count(text: str) -> int:
    return len([part for part in text.replace("\n", " ").split() if part])


def length_category(count: int) -> str:
    if count <= 2:
        return "words"
    if count <= 6:
        return "short"
    if count <= 15:
        return "sentence"
    return "long"


def main() -> None:
    workbook = openpyxl.load_workbook(SOURCE, read_only=True, data_only=True)
    sheet = workbook["Vietnamese"]
    rows = list(sheet.iter_rows(values_only=True))
    workbook.close()

    phrases = []
    skipped = []
    for row in rows[1:]:
        number, vietnamese, english, direction = row[0], nfc(row[1]), nfc(row[2]), nfc(row[3])
        if direction not in ALLOWED:
            skipped.append({"id": number, "direction": direction})
            continue
        vi_words = word_count(vietnamese)
        phrases.append(
            {
                "id": int(number),
                "vietnamese": vietnamese,
                "english": english,
                "direction": "vi-en" if direction.startswith("Vietnamese") else "en-vi",
                "wordCount": vi_words,
                "englishWordCount": word_count(english),
                "lengthCategory": length_category(vi_words),
            }
        )

    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "version": 1,
        "source": SOURCE.name,
        "sheet": "Vietnamese",
        "count": len(phrases),
        "phrases": phrases,
    }
    OUTPUT.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"Wrote {len(phrases)} phrases to {OUTPUT}")
    print("Skipped:", skipped)
    print("Categories:", dict(Counter(item["lengthCategory"] for item in phrases)))


if __name__ == "__main__":
    main()
