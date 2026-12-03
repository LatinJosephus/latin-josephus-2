// Usage: node bin/build-deh-pollard-markers.mjs [--check] [index directory] [output directory]
import assert from "node:assert/strict";
import {mkdir, readFile, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {sourceIntervals, translationReading} from "../assets/js/dehPollard.js";
import {textChecksum} from "../assets/js/dehPollardMarkers.js";

const check = process.argv.includes("--check");
const [input, output] = process.argv.slice(2).filter(value => value !== "--check");
const dataDirectory = fileURLToPath(new URL("../assets/data/", import.meta.url));
const indexDirectory = input ?? join(dataDirectory, "deh-pollard");
const outputDirectory = output ?? join(dataDirectory, "deh-pollard-markers");
const translations = ["millet", "modern", "lauro"];

function addStart(starts, offset, section, qualification = "") {
  const prologue = section.b === 0;
  let entry = starts.find(mark => mark[0] === offset && mark[2] === prologue);
  if (!entry) {
    entry = [offset, [], prologue, ""];
    starts.push(entry);
  }
  entry[1].push(section.n);
  if (qualification === "draft alignment" || !entry[3]) entry[3] = qualification;
}

function addTeiStart(records, id, text, start, end, section) {
  const first = text.slice(start, end).search(/\S/u);
  assert.ok(first >= 0, `${id} has an empty section ${section.n}`);
  records[id] ??= {checksum: textChecksum(text), starts: []};
  addStart(records[id].starts, start + first, section);
}

function addTranslationStart(records, units, section, edition) {
  for (const part of section.parts) {
    const node = units[part.i].translations[edition];
    const {ranges, mode} = translationReading(node, section.n);
    if (mode === "context" || mode === "omitted") continue;
    for (const [start, end] of ranges) {
      for (const interval of sourceIntervals(node, start, end)) {
        const first = node.t.slice(interval.lo, interval.hi).search(/[^\s¬]/u);
        if (first < 0) continue;
        const qualification = mode.startsWith("draft") ? "draft alignment" : mode === "partial" ? "partial match" : "";
        addStart(records[interval.id] ??= [], interval.a + first, section, qualification);
        return;
      }
    }
    assert.fail(`No ${edition} source position for Book ${section.b} §${section.n}`);
  }
}

function sortStarts(starts) {
  starts.sort(([a], [b]) => a - b);
  for (const [, numbers] of starts) numbers.sort((a, b) => a - b);
}

if (!check) await mkdir(outputDirectory, {recursive: true});
for (const book of [1, 2, 3, 4, 5]) {
  const filename = `book-${String(book).padStart(2, "0")}.json`;
  const index = JSON.parse(await readFile(join(indexDirectory, filename), "utf8"));
  assert.equal(index.schema, 2);
  assert.equal(index.book, book);
  const output = {schema: 1, book, latin: {}, english: {}, millet: {}, modern: {}, lauro: {}};
  for (const section of [...index.prologue, ...index.sections]) {
    const first = section.parts[0];
    const unit = index.units[first.i];
    addTeiStart(output.latin, unit.id, unit.t, first.a, first.b, section);
    for (const {i, x, y} of section.parts) {
      const english = index.units[i];
      if (!english.e.slice(x, y).trim()) continue;
      addTeiStart(output.english, english.eid, english.e, x, y, section);
      break;
    }
    for (const edition of translations) addTranslationStart(output[edition], index.units, section, edition);
  }
  for (const language of ["latin", "english"]) {
    const records = Object.values(output[language]);
    const count = records.reduce((total, {starts}) => total + starts.reduce((sum, [, numbers]) => sum + numbers.length, 0), 0);
    assert.equal(count, index.prologue.length + index.sections.length, `${filename} ${language} coverage`);
    for (const {starts} of records) sortStarts(starts);
  }
  for (const edition of translations) Object.values(output[edition]).forEach(sortStarts);

  const path = join(outputDirectory, filename);
  const contents = JSON.stringify(output) + "\n";
  if (check) assert.equal(await readFile(path, "utf8"), contents, `${filename} is out of date`);
  else await writeFile(path, contents);
  console.log(`${filename} ${check ? "verified" : "generated"} (${Buffer.byteLength(contents)} bytes)`);
}
