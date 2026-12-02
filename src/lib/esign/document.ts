/**
 * Contract bodies are plain text: blank lines separate blocks, and a line
 * that starts with "# " is a heading. Text on the lines after a heading is a
 * paragraph. The web page and the PDF both render from these blocks, so the
 * client reads the same text that gets hashed.
 */
export type DocumentBlock = { kind: "heading" | "paragraph"; text: string };

export function parseDocument(body: string): DocumentBlock[] {
  const blocks: DocumentBlock[] = [];
  let paragraph: string[] = [];
  const flush = () => {
    const text = paragraph.join("\n").trim();
    if (text) blocks.push({ kind: "paragraph", text });
    paragraph = [];
  };
  for (const line of body.replace(/\r\n?/g, "\n").split("\n")) {
    if (line.trim() === "") {
      flush();
    } else if (line.startsWith("# ")) {
      flush();
      const text = line.slice(2).trim();
      if (text) blocks.push({ kind: "heading", text });
    } else {
      paragraph.push(line);
    }
  }
  flush();
  return blocks;
}
