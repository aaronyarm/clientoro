import Papa from "papaparse";

/** Upload limits. The byte cap stays well under the 11 MB server action limit. */
export const MAX_CSV_BYTES = 2 * 1024 * 1024;
export const MAX_CSV_ROWS = 5000;
export const MAX_CSV_COLUMNS = 100;

export type CsvError = {
  ok: false;
  /** Machine-readable reason, for tests and logs. */
  code:
    | "empty"
    | "too_big"
    | "not_text"
    | "spreadsheet"
    | "no_rows"
    | "too_many_rows"
    | "too_many_columns"
    | "malformed";
  /** What went wrong and how to fix it, in the studio's words. */
  error: string;
  /** The line the problem was found on, when known. */
  line?: number;
};

export type ParsedCsv = { ok: true; headers: string[]; rows: string[][]; delimiter: string };

/**
 * Decodes an uploaded file. UTF-8 first (with or without a BOM); files saved by
 * Excel in a Windows code page fall back to windows-1252, so accented names
 * survive instead of turning into replacement characters.
 */
export function decodeCsv(bytes: Uint8Array): { ok: true; text: string } | CsvError {
  if (bytes.length === 0) return { ok: false, code: "empty", error: "The file is empty." };
  if (bytes.length > MAX_CSV_BYTES) {
    return {
      ok: false,
      code: "too_big",
      error: "The file is larger than 2 MB. Split it into smaller files and import each one.",
    };
  }
  // ZIP (xlsx, numbers) and old Excel files.
  if (
    (bytes[0] === 0x50 && bytes[1] === 0x4b) ||
    (bytes[0] === 0xd0 && bytes[1] === 0xcf && bytes[2] === 0x11 && bytes[3] === 0xe0)
  ) {
    return {
      ok: false,
      code: "spreadsheet",
      error: "This looks like a spreadsheet file, not a CSV. Open it and save it as CSV first.",
    };
  }
  if (bytes.includes(0)) {
    return { ok: false, code: "not_text", error: "This file isn't a text CSV file." };
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    text = new TextDecoder("windows-1252").decode(bytes);
  }
  return { ok: true, text: text.replace(/^﻿/, "") };
}

/** Parses CSV text into a header row and data rows. Trailing blank lines are dropped. */
export function parseCsv(text: string): ParsedCsv | CsvError {
  if (!text.trim()) return { ok: false, code: "empty", error: "The file is empty." };
  const result = Papa.parse<string[]>(text, {
    // Blank lines are kept so report row numbers match the file; the import skips them.
    skipEmptyLines: false,
    // Comma, semicolon (European Excel) and tab; Papa picks the one that fits.
    delimitersToGuess: [",", ";", "\t", "|"],
  });
  const fatal = result.errors.find((e) => e.type === "Quotes");
  if (fatal) {
    return {
      ok: false,
      code: "malformed",
      error: `A quoted value starting on line ${(fatal.row ?? 0) + 1} never ends. Check for a stray quote mark.`,
      line: (fatal.row ?? 0) + 1,
    };
  }
  const data = result.data;
  while (data.length && data.at(-1)!.every((c) => !c.trim())) data.pop();
  const [header, ...rows] = data;
  if (!header || header.every((h) => !h.trim())) {
    return { ok: false, code: "empty", error: "The file has no header row." };
  }
  if (header.length > MAX_CSV_COLUMNS) {
    return {
      ok: false,
      code: "too_many_columns",
      error: `The file has ${header.length} columns. Keep it to ${MAX_CSV_COLUMNS} or fewer.`,
    };
  }
  if (rows.every((r) => r.every((c) => !c.trim()))) {
    return {
      ok: false,
      code: "no_rows",
      error: "The file has a header row but no data. Export it again with your contacts in it.",
    };
  }
  if (rows.length > MAX_CSV_ROWS) {
    return {
      ok: false,
      code: "too_many_rows",
      error: `The file has ${rows.length} rows. Import up to ${MAX_CSV_ROWS} at a time.`,
    };
  }
  const width = header.length;
  for (let i = 0; i < rows.length; i++) {
    // Short rows are padded (trailing empty cells are often dropped); long ones are a broken file.
    if (rows[i]!.length > width && rows[i]!.slice(width).some((c) => c.trim())) {
      return {
        ok: false,
        code: "malformed",
        error: `Line ${i + 2} has more values than the header has columns. Check for an unquoted comma.`,
        line: i + 2,
      };
    }
  }
  const headers = header.map((h, i) => h.trim() || `Column ${i + 1}`);
  const clean = rows.map((r) =>
    Array.from({ length: width }, (_, i) => (r[i] ?? "").replace(/\u0000/g, "").trim()),
  );
  return { ok: true, headers, rows: clean, delimiter: result.meta.delimiter };
}

export function readCsv(bytes: Uint8Array): ParsedCsv | CsvError {
  const decoded = decodeCsv(bytes);
  if (!decoded.ok) return decoded;
  return parseCsv(decoded.text);
}
