"""Export the sealed Weiss 22 reading and apparatus for the manuscript reader."""

import argparse
from collections import defaultdict
from hashlib import sha256
from html import unescape
import json
from pathlib import Path
import re
from urllib.parse import parse_qs, urlsplit
from zipfile import ZipFile


CHECKPOINT = "reading-pass-20261203T002500Z.zip"
CHECKPOINT_SHA256 = "305e36ff62d5b76cfed295c6cca1ec6241b9503de37969bc15697be49b5071a4"
TEXT_SHA256 = "0d65b3693d457dd071a69db633165efd60736562fa33eb8fd462c5fe95d0150e"
EDITION = "final_review/edition/Weiss22-"

# Inclusive visible-line ranges verified against the native book transitions
# in capitula-review-index.json. The positions are for this sealed edition.
CAPITULA = {
    "3v": (22, 60), "4r": (1, 8), "22v": (16, 28), "43r": (9, 48),
    "62v": (20, 35), "81v": (16, 59), "103r": (1, 39), "124v": (46, 63),
    "125r": (1, 15), "150v": (55, 63), "151r": (1, 28), "179v": (5, 63),
    "180r": (1, 2), "197v": (14, 63), "198r": (1, 8), "213v": (34, 57),
    "230v": (39, 59), "231r": (1, 42),
}
RUBRICS = {
    "3v": ((21, 21),), "4r": ((9, 15),), "22v": ((14, 15), (29, 34)),
    "43r": ((8, 8),), "43v": ((1, 3),), "62v": ((19, 19), (36, 38)),
    "81v": ((14, 15),), "82r": ((1, 5),), "103r": ((40, 45),),
    "125r": ((16, 18),), "150v": ((53, 54),), "151r": ((29, 30),),
    "179v": ((3, 4),), "180r": ((3, 4),), "197v": ((12, 13),),
    "198r": ((9, 10),), "213v": ((32, 33), (58, 59)), "230v": ((38, 38),),
}
INDEPENDENT_NOTES = {
    "W22-026393", "W22-026536", "W22-027808", "W22-028251",
    "W22-029412", "W22-029413",
}
# In these apparatus cases the verified link is to a different PAGE line or
# spans two body lines. The ledger retains the affected physical owners.
LINKED_CONTEXT = {
    "W22-003161": (("tr_2", "tr_2_tl_43"),),
    "W22-003179": (("tr_2", "tr_2_tl_16"), ("tr_2", "tr_2_tl_17")),
    "W22-003207": (("tr_1", "tr_1_tl_23"),),
}
APPARATUS_CARD = re.compile(
    r'<article id="(W22-\d+)"><h2>f\. (\d+[rv])</h2>(.*?)</article>', re.DOTALL
)
APPARATUS_PARAGRAPH = re.compile(r"<p>(.*?)</p>", re.DOTALL)
APPARATUS_READING = re.compile(r'^(.+?)\s+<strong lang="la">(.*?)</strong>$', re.DOTALL)
CORRECTION_LETTER = re.compile(r'<span class="correction-letter">(.*?)</span>')
PLAIN_TEXT_TAG = re.compile(r"<[^>]+>")
UNCLEAR = re.compile(r"\[unclear\] (.*?) \[/unclear\]")
EXPLICIT_MARK = re.compile(r"\[(?:illegible|rubbed traces|…)\]")


def decode_json(archive, name):
    return json.loads(archive.read(name))


def write_json(path, value):
    data = (json.dumps(value, ensure_ascii=False, separators=(",", ":")) + "\n").encode("utf-8")
    if not path.exists() or path.read_bytes() != data:
        pending = path.with_suffix(".json.tmp")
        pending.write_bytes(data)
        pending.replace(path)


def verified_text(raw):
    if sha256(raw).hexdigest() != TEXT_SHA256:
        raise ValueError("The revised reading text does not match its sealed hash.")
    sections = re.split(r"^\[f\. (\d+[rv])\]\n", raw.decode("utf-8"), flags=re.MULTILINE)
    return {folio: text.removesuffix("\n\n").split("\n")
            for folio, text in zip(sections[1::2], sections[2::2], strict=True)}


def line_groups(side):
    """Replay the verified edition's visible line joins and separate additions."""
    folio, parts = side["folio"], side["rendered"]
    groups = []
    cursor = 0
    while cursor < len(parts):
        part = parts[cursor]
        line_id, layer, text = part["line_id"], part["layer"], part["text"]
        uncertainty = side["uncertainty"].get(line_id)
        if uncertainty:
            start, end, exact = uncertainty
            if part["span"][0] != 0 or layer != "body" or text[start:end] != exact:
                raise ValueError(f"Stale marked uncertainty on f. {folio}, {line_id}.")
            visible = exact.rstrip()
            text = f"{text[:start]}[unclear] {visible} [/unclear]{exact[len(visible):]}{text[end:]}"
        owners = [part]
        if (folio == "230v" and line_id == "tr_2_tl_9" and text == "H¬"
                and cursor + 1 < len(parts)
                and parts[cursor + 1]["line_id"] == "tr_2_tl_8"
                and parts[cursor + 1]["text"].startswith("EC ")):
            cursor += 1
            text = text[:-1] + parts[cursor]["text"]
            owners.append(parts[cursor])
        if part.get("continues_line") or layer == "word continuation":
            previous, previous_owners = groups[-1]
            groups[-1] = (previous + text, previous_owners + owners)
        elif layer == "keyed addition":
            if text:
                groups.append((f"[Keyed addition] {text}", owners))
        elif layer == "body":
            groups.append((text, owners))
        else:
            raise ValueError(f"Unexpected unresolved reading layer on f. {folio}: {layer}")
        cursor += 1
    return groups


def editorial_marks(text, folio, ordinal):
    """The offsets are Unicode code points into the exact visible line."""
    marks = [{"kind": "uncertain", "start": match.start(1), "end": match.end(1)}
             for match in UNCLEAR.finditer(text)]
    kinds = {"[illegible]": "illegible", "[rubbed traces]": "erasure", "[…]": "loss"}
    marks.extend({"kind": kinds[match[0]], "start": match.start(), "end": match.end()}
                 for match in EXPLICIT_MARK.finditer(text))
    reviewed = {("179v", "aa\\[g]/in"): ("g", 4), ("195r", "[saraen]"): ("saraen", 1)}
    for (marked_folio, pattern), (reading, offset) in reviewed.items():
        if folio == marked_folio and pattern in text:
            start = text.index(pattern) + offset
            if text[start:start + len(reading)] != reading:
                raise ValueError(f"Uncertain reading differs on f. {folio}, line {ordinal}.")
            marks.append({"kind": "uncertain", "start": start, "end": start + len(reading)})
    return sorted(marks, key=lambda mark: (mark["start"], mark["end"]))


def browser_lines(folio, groups, visible_lines):
    if [text for text, _ in groups] != visible_lines:
        raise ValueError(f"Reading map does not reproduce the revised visible text on f. {folio}.")
    first, last = CAPITULA.get(folio, (0, 0))
    lines = []
    physical_line = 0
    owners = defaultdict(list)
    for ordinal, (text, parts) in enumerate(groups, 1):
        line_id = f"l{ordinal:03}"
        kind = "body"
        if text.startswith("[Keyed addition] "):
            kind = "addition"
        elif first <= ordinal <= last:
            kind = "capitula"
        elif any(begin <= ordinal <= end for begin, end in RUBRICS.get(folio, ())):
            kind = "rubric"
        line = {"id": line_id, "kind": kind, "text": text}
        if kind != "addition":
            physical_line += 1
            line["number"] = physical_line
        if marks := editorial_marks(text, folio, ordinal):
            line["marks"] = marks
        lines.append(line)
        for part in parts:
            key = (part["region_id"], part["line_id"])
            if line_id not in owners[key]:
                owners[key].append(line_id)
    return lines, owners


def plain_html(value):
    return unescape(PLAIN_TEXT_TAG.sub("", value))


def display_reading(label, value):
    reading = {"kind": plain_html(label).strip(), "text": plain_html(value)}
    marks = []
    for match in CORRECTION_LETTER.finditer(value):
        start = len(plain_html(value[:match.start()]))
        marks.append({"kind": "correction", "start": start,
                      "end": start + len(plain_html(match[1]))})
    if marks:
        reading["marks"] = marks
    return reading


def authority(archive, audit):
    records_path = "final_review/reading-decisions.json"
    decisions = decode_json(archive, records_path)
    ledger = (audit / "case_ledger.json").read_bytes()
    if sha256(ledger).hexdigest() != decisions["base_pins"]["case_ledger.json"]:
        raise ValueError("The original apparatus case ledger does not match its sealed pin.")
    records = {row["id"]: row for row in json.loads(ledger)["cases"]}
    records.update((row["id"], row) for row in decisions["cases"])
    return records


def apparatus(archive, records, owners):
    cards = defaultdict(list)
    html = archive.read(EDITION + "annotations.html").decode("utf-8")
    ids = set()
    for match in APPARATUS_CARD.finditer(html):
        case_id, folio, body = match.groups()
        record = records[case_id]
        if case_id in ids or record.get("folio", record.get("folio_side")) != folio:
            raise ValueError(f"Duplicate or misplaced annotation {case_id}.")
        ids.add(case_id)
        readings, notes = [], []
        for paragraph in APPARATUS_PARAGRAPH.findall(body):
            if reading := APPARATUS_READING.fullmatch(paragraph):
                readings.append(display_reading(*reading.groups()))
            elif not paragraph.startswith("<a "):
                notes.append(plain_html(paragraph).removeprefix("Editorial note. "))
        if not readings:
            raise ValueError(f"Unrecognized annotation format for {case_id}.")
        anchors = []
        if link := record.get("marginal_link"):
            for item in link["body_anchors"]:
                anchors.extend(owners[folio][(item["region_id"], item["line_id"])])
            if not anchors:
                raise ValueError(f"Missing source-proven marginal link for {case_id}.")
        elif case_id in LINKED_CONTEXT:
            for owner in LINKED_CONTEXT[case_id]:
                if owner[1] not in record["affected_line_ids"]:
                    raise ValueError(f"Case {case_id} lacks the expected linked PAGE owner.")
                anchors.extend(owners[folio][owner])
        elif case_id not in INDEPENDENT_NOTES:
            anchors.extend(owners[folio].get((record["region_id"], record["line_id"]), ()))
        if not anchors and case_id not in INDEPENDENT_NOTES:
            raise ValueError(f"Missing anchor for {case_id}.")
        primary = readings[-1]
        card = {"id": case_id, "kind": primary["kind"], "anchors": sorted(set(anchors)),
                "reading": primary["text"], "readings": readings}
        if notes:
            card["note"] = "\n".join(notes)
        cards[folio].append(card)
    if len(ids) != 66 or len(ids) != html.count("<article "):
        raise ValueError("The sealed apparatus does not contain the expected 66 cards.")
    return cards


def facsimile(page):
    folio = page["folio_side"]
    image = page["hab_image_identifier"]
    label = page["hab_folio_verification"]
    parsed = urlsplit(label["url"])
    if (parsed.scheme != "https" or parsed.netloc != "diglib.hab.de"
            or parsed.path != "/show_image.php"
            or parse_qs(parsed.query).get("dir") != ["mss/22-weiss"]
            or not re.fullmatch(r"\d{5}", image)
            or label["exact_option_text"] != f"{image} ({folio})"):
        raise ValueError(f"The library viewer does not verify f. {folio}.")
    return f"https://diglib.hab.de/show_image.php?dir=mss/22-weiss&image={image}"


def load_data(audit):
    path = audit / "final_review" / "checkpoints" / CHECKPOINT
    with path.open("rb") as stream:
        if sha256(stream.read()).hexdigest() != CHECKPOINT_SHA256:
            raise ValueError("The Weiss 22 release archive does not match its sealed hash.")
    with ZipFile(path) as archive:
        source = decode_json(archive, "input_manifest.json")
        pages = {page["folio_side"]: page for page in source["pages"]}
        line_map = decode_json(archive, EDITION + "revised-line-map.json")["sides"]
        text = verified_text(archive.read(EDITION + "revised-reading.txt"))
        transitions = decode_json(archive, "final_review/capitula-review-index.json")["books"]
        order = ["1v", *(f"{number}{side}" for number in range(2, 250) for side in "rv")]
        if not (list(text) == [side["folio"] for side in line_map] == list(pages) == order):
            raise ValueError("The three authorities disagree on the 497-side folio order.")
        if not CAPITULA.keys() <= {folio for book in transitions
                                  for folio in book["native_transition_folios"]}:
            raise ValueError("A chapter register has no corresponding native transition record.")
        docs, owners = {}, {}
        for side in line_map:
            folio = side["folio"]
            page = pages[folio]
            if side["issues"] or side["pending"] or side["xml"] != page["xml"]:
                raise ValueError(f"Unresolved or mismatched edition side f. {folio}.")
            lines, owners[folio] = browser_lines(folio, line_groups(side), text[folio])
            docs[folio] = {"folio": "f" + folio, "image_url": facsimile(page), "lines": lines}
        cards = apparatus(archive, authority(archive, audit), owners)
        for folio, doc in docs.items():
            doc["notes"] = cards[folio]
        books = []
        for transition in transitions:
            folio = transition["native_transition_folios"][0]
            anchor = next(line["id"] for line in docs[folio]["lines"] if line["kind"] == "capitula")
            books.append({"number": transition["book"], "folio": "f" + folio, "anchor": anchor})
        index = {
            "title": "Wolfenbüttel, Herzog August Bibliothek, Weiss. 22",
            "edition_sha256": TEXT_SHA256,
            "folio_count": len(docs),
            "books": books,
            "folios": [{"folio": doc["folio"], "line_count": len(doc["lines"]),
                        "note_count": len(doc["notes"])} for doc in docs.values()],
        }
        return index, docs


def main():
    script = Path(__file__).resolve()
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--audit", type=Path,
                        default=script.parents[3] / "Weiss22_Audit_20261122")
    parser.add_argument("--output", type=Path,
                        default=script.parents[1] / "assets" / "data" / "weiss22")
    args = parser.parse_args()
    index, docs = load_data(args.audit)
    content_dir = args.output / "folios"
    content_dir.mkdir(parents=True, exist_ok=True)
    for doc in docs.values():
        write_json(content_dir / (doc["folio"] + ".json"), doc)
    write_json(args.output / "index.json", index)
    print(f'{index["folio_count"]} sides, {sum(f["line_count"] for f in index["folios"])} lines, '
          f'{sum(f["note_count"] for f in index["folios"])} apparatus cards.')


if __name__ == "__main__":
    main()
