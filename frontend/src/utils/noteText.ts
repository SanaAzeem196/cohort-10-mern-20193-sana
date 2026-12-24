import DOMPurify from "dompurify";

const blockTags = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "li", "pre"]);
const allowedTags = [
  "p", "br", "strong", "b", "em", "i", "u", "s", "strike", "span", "div",
  "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "ul", "ol", "li", "pre", "code"
];

export function extractNoteText(html: string): string {
  const template = document.createElement("template");
  template.innerHTML = DOMPurify.sanitize(html, { ALLOWED_TAGS: allowedTags, ALLOWED_ATTR: ["style"] });
  let text = "";
  let needsBreak = false;

  function visit(node: Node): void {
    if (node.nodeType === Node.TEXT_NODE) {
      if (needsBreak && !text.endsWith("\n")) {
        text += "\n";
      }
      text += node.textContent ?? "";
      needsBreak = false;
      return;
    }
    if (!(node instanceof Element)) {
      node.childNodes.forEach(visit);
      return;
    }
    const tag = node.tagName.toLowerCase();
    if (blockTags.has(tag) && text.length > 0) {
      needsBreak = true;
    } else if (tag === "br") {
      if (needsBreak && !text.endsWith("\n")) {
        text += "\n";
      }
      text += "\n";
      needsBreak = false;
    }
    node.childNodes.forEach(visit);
    if (blockTags.has(tag) && text.length > 0) {
      needsBreak = true;
    }
  }
  template.content.childNodes.forEach(visit);
  return text;
}

export function countNoteCharacters(text: string): number {
  let count = 0;
  for (const _segment of new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)) {
    count += 1;
  }
  return count;
}

export function countNoteWords(text: string): number {
  let count = 0;
  for (const segment of new Intl.Segmenter(undefined, { granularity: "word" }).segment(text)) {
    if (segment.isWordLike) {
      count += 1;
    }
  }
  return count;
}

export function validateNoteContent(html: string, characters: number): string | null {
  if (html.length > 300000) {
    return "Note formatting exceeds the 300,000-character HTML limit.";
  }
  if (characters > 50000) {
    return "Note text must not exceed 50,000 characters.";
  }
  return null;
}
