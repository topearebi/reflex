/**
 * js/importer.js — pasted text (TSV, optional field header) and JSON backup files.
 *
 * With a header row, each column names a field: `id`, or `id:role:system`, or
 * `id:role:system:lang`. A `*` prefix marks the prompt field and `^` the target
 * field; a column headed `accepts` holds `|`-separated alternate answers.
 *   *hanzi:writing:han   ^pinyin:phonetic:pinyin   english:meaning:plain
 *   我                    wo3                       I
 * Without a header, columns stay positional (Prompt, Answer, Hint, Unit) and are
 * mapped onto a default field set. Lines starting with # are ignored.
 */

import { normalizeCards } from "./state.js";
import { Roles, SYSTEMS } from "./normalizer.js";

const ROLE_VALUES = Object.values(Roles);
const DEFAULT_FIELDS = [
  { id: "term", label: "Term", role: Roles.WRITING, system: "plain", lang: "", accepts: [], required: false },
  { id: "meaning", label: "Meaning", role: Roles.MEANING, system: "plain", lang: "", accepts: [], required: false },
  { id: "hint", label: "Hint", role: Roles.CONTEXT, system: "plain", lang: "", accepts: [], required: false }
];
const DEFAULT_PAIR = { prompt: ["term"], target: "meaning" };

function cells(line) {
  return line.split("\t").map((c) => c.trim());
}

/** Parses one header cell: `[*|^]id[:role[:system[:lang]]]`. */
function parseHeaderCell(cell) {
  let s = String(cell ?? "").trim();
  let marker = "";
  if (s[0] === "*" || s[0] === "^") {
    marker = s[0];
    s = s.slice(1).trim();
  }
  const parts = s.split(":");
  const id = parts[0].trim();
  const role = parts[1] && ROLE_VALUES.includes(parts[1]) ? parts[1] : Roles.CONTEXT;
  const system = parts[2] && SYSTEMS[parts[2]] ? parts[2] : "plain";
  const lang = (parts[3] || "").trim();
  return { marker, id, role, system, lang };
}

/** A first line is a header when every cell is a field spec and one carries `:` or a marker. */
function isHeaderRow(cellsArr) {
  if (!cellsArr.length) return false;
  const marked = cellsArr.some((c) => /^[*^]/.test(c) || c.includes(":"));
  if (!marked) return false;
  return cellsArr.every((c) => c.toLowerCase() === "accepts" || /^[*^]?[^:\t]+(:[^:\t]*){0,3}$/.test(c));
}

/** Builds fields, the column→id map and the default pair from a header row. */
function fieldsFromHeader(cellsArr) {
  const fields = [];
  const columnIds = [];
  const promptIds = [];
  let targetId = null;
  let acceptsIndex = -1;
  cellsArr.forEach((cell, i) => {
    if (cell.toLowerCase() === "accepts") {
      acceptsIndex = i;
      columnIds.push(null);
      return;
    }
    const h = parseHeaderCell(cell);
    if (!h.id) {
      columnIds.push(null);
      return;
    }
    fields.push({ id: h.id, label: h.id, role: h.role, system: h.system, lang: h.lang, accepts: [], required: false });
    columnIds.push(h.id);
    if (h.marker === "*") promptIds.push(h.id);
    else if (h.marker === "^") targetId = h.id;
  });
  const writing = fields.find((f) => f.role === Roles.WRITING);
  const phonetic = fields.find((f) => f.role === Roles.PHONETIC);
  const meaning = fields.find((f) => f.role === Roles.MEANING);
  const prompt = promptIds.length ? promptIds : [writing?.id || fields[0]?.id].filter(Boolean);
  const target = targetId || phonetic?.id || meaning?.id || fields[1]?.id || fields[0]?.id;
  const speechField = writing?.id || prompt[0] || fields[0]?.id;
  return { fields, columnIds, acceptsIndex, defaultPair: { prompt, target }, speechField };
}

function splitAcceptList(value) {
  return String(value ?? "").split("|").map((a) => a.trim()).filter(Boolean);
}

function nonEmptyLines(text) {
  const clean = String(text ?? "").normalize("NFC").replace(/^\uFEFF/, "");
  const rows = [];
  clean.split(/\r?\n/).forEach((line, i) => {
    if (!line.trim() || line.trim().startsWith("#")) return;
    rows.push({ line, i });
  });
  return rows;
}

/** Headerless positional columns → the default field set (Prompt, Answer, Hint, Unit). */
function positionalCard(cols, stamp, i) {
  let group = "Imported";
  let unit = "Unit 1";
  let term = "";
  let meaning = "";
  let hint = "";
  if (cols.length >= 5) [group, unit, term, hint, meaning] = cols;
  else if (cols.length === 4) [group, unit, term, meaning] = cols;
  else if (cols.length === 3) [unit, term, meaning] = cols;
  else if (cols.length === 2) [term, meaning] = cols;
  else return null;
  const values = {};
  if (term) values.term = term;
  if (meaning) values.meaning = meaning;
  if (hint) values.hint = hint;
  return { id: `c-${stamp}-${i}`, group, unit, values, accepts: [] };
}

/**
 * Parses pasted TSV into a whole format-2 deck (fields, defaultPair, speechField,
 * cards). Used by the deck builder's "Paste TSV".
 */
export function parseDeckTSV(text) {
  const errors = [];
  const rows = nonEmptyLines(text);
  const stamp = Date.now().toString(36);
  if (!rows.length) {
    return { fields: DEFAULT_FIELDS, defaultPair: DEFAULT_PAIR, speechField: "term", cards: [], errors, hasHeader: false };
  }
  const hasHeader = isHeaderRow(cells(rows[0].line));
  const spec = hasHeader
    ? fieldsFromHeader(cells(rows[0].line))
    : { fields: DEFAULT_FIELDS, columnIds: null, acceptsIndex: -1, defaultPair: DEFAULT_PAIR, speechField: "term" };
  const dataRows = hasHeader ? rows.slice(1) : rows;

  const cards = [];
  dataRows.forEach(({ line, i }) => {
    const cols = cells(line);
    let card;
    if (hasHeader) {
      const values = {};
      spec.columnIds.forEach((id, ci) => {
        if (id && cols[ci]) values[id] = cols[ci];
      });
      const accepts = spec.acceptsIndex >= 0 ? splitAcceptList(cols[spec.acceptsIndex]) : [];
      card = { id: `c-${stamp}-${i}`, group: "Imported", unit: "Unit 1", values, accepts };
    } else {
      card = positionalCard(cols, stamp, i);
    }
    const normalized = card ? normalizeCards(spec.fields, [card], `c-${stamp}-${i}`)[0] : null;
    if (normalized) cards.push(normalized);
    else errors.push(`Line ${i + 1}: needs at least a prompt and an answer, separated by a tab.`);
  });
  return { fields: spec.fields, defaultPair: spec.defaultPair, speechField: spec.speechField, cards, errors, hasHeader };
}

/**
 * Parses pasted TSV for cards added to an existing deck. A header names the
 * deck's field ids (unknown ids are reported); a headerless paste maps the
 * positional columns onto the deck's prompt/target/context fields.
 */
export function parseTSV(text, deck = {}) {
  const fields = Array.isArray(deck.fields) && deck.fields.length ? deck.fields : DEFAULT_FIELDS;
  const byId = new Map(fields.map((f) => [f.id, f]));
  const pair = deck.defaultPair || {};
  const promptId = (Array.isArray(pair.prompt) && pair.prompt[0]) || fields[0]?.id;
  const targetId = pair.target || fields[1]?.id || fields[0]?.id;
  const contextField = fields.find((f) => f.role === Roles.CONTEXT) || fields.find((f) => f.role === Roles.MEANING);
  const contextId = contextField?.id;

  const errors = [];
  const rows = nonEmptyLines(text);
  const stamp = Date.now().toString(36);
  if (!rows.length) return { cards: [], errors };

  const hasHeader = isHeaderRow(cells(rows[0].line));
  let columnIds = null;
  let acceptsIndex = -1;
  if (hasHeader) {
    columnIds = [];
    cells(rows[0].line).forEach((cell, ci) => {
      if (cell.toLowerCase() === "accepts") {
        acceptsIndex = ci;
        columnIds.push(null);
        return;
      }
      const h = parseHeaderCell(cell);
      if (byId.has(h.id)) columnIds.push(h.id);
      else {
        columnIds.push(null);
        errors.push(`Column ${ci + 1}: unknown field "${h.id}" on this deck.`);
      }
    });
  }
  const dataRows = hasHeader ? rows.slice(1) : rows;

  const cards = [];
  dataRows.forEach(({ line, i }) => {
    const cols = cells(line);
    let card;
    if (hasHeader) {
      const values = {};
      columnIds.forEach((id, ci) => {
        if (id && cols[ci]) values[id] = cols[ci];
      });
      card = { id: `c-${stamp}-${i}`, group: "Imported", unit: "Unit 1", values, accepts: acceptsIndex >= 0 ? splitAcceptList(cols[acceptsIndex]) : [] };
    } else {
      // Positional: 2 = prompt, answer; 3 = unit, prompt, answer;
      // 4 = group, unit, prompt, answer; 5 = group, unit, prompt, hint, answer.
      let group = "Imported";
      let unit = "Unit 1";
      let prompt = "";
      let target = "";
      let hint = "";
      if (cols.length >= 5) [group, unit, prompt, hint, target] = cols;
      else if (cols.length === 4) [group, unit, prompt, target] = cols;
      else if (cols.length === 3) [unit, prompt, target] = cols;
      else if (cols.length === 2) [prompt, target] = cols;
      const values = {};
      if (prompt && promptId) values[promptId] = prompt;
      if (target && targetId) values[targetId] = target;
      if (hint && contextId) values[contextId] = hint;
      card = { id: `c-${stamp}-${i}`, group, unit, values, accepts: [] };
    }
    const normalized = card ? normalizeCards(fields, [card], `c-${stamp}-${i}`)[0] : null;
    if (normalized) cards.push(normalized);
    else errors.push(`Line ${i + 1}: missing prompt or answer.`);
  });
  return { cards, errors };
}

export function readJSONFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        let content = reader.result;
        if (typeof content === "string") {
          content = content.normalize("NFC");
          if (content.charCodeAt(0) === 0xFEFF) {
            content = content.slice(1);
          }
        }
        resolve(JSON.parse(content));
      } catch (err) {
        reject(new Error(`That file isn't valid JSON (${err.message}).`));
      }
    };
    reader.onerror = () => reject(new Error("Couldn't read the file."));
    reader.readAsText(file, "UTF-8");
  });
}

export function downloadJSON(data, filename) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
