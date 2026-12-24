import sanitizeHtml from "sanitize-html";
import { Parser } from "htmlparser2";

export function sanitizeNoteContent(content: string): string {
  return sanitizeHtml(content, {
    allowedTags: [
      "p",
      "br",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "strike",
      "span",
      "div",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "blockquote",
      "ul",
      "ol",
      "li",
      "pre",
      "code"
    ],
    allowedAttributes: {
      "*": ["style"]
    },
    allowedStyles: {
      "*": {
        "font-family": [/^[^;{}]{1,100}$/],
        "font-size": [/^(?:xx-small|x-small|small|medium|large|x-large|xx-large|\d+(?:\\.\\d+)?(?:px|em|rem|pt|%)?)$/],
        "color": [/^#[0-9a-f]{3,8}$/i, /^rgba?\([^)]{1,100}\)$/i],
        "background-color": [/^#[0-9a-f]{3,8}$/i, /^rgba?\([^)]{1,100}\)$/i],
        "text-align": [/^(?:left|center|right|justify)$/]
      }
    },
    allowedSchemes: ["http", "https", "mailto"]
  }).trim();
}

export function extractNoteText(content: string): string {
  const blocks = new Set(["p", "div", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "li", "pre"]);
  let text = "";
  let needsBreak = false;
  const parser = new Parser({
    onopentag(name): void {
      if (blocks.has(name) && text.length > 0) {
        needsBreak = true;
      } else if (name === "br") {
        if (needsBreak && !text.endsWith("\n")) {
          text += "\n";
        }
        text += "\n";
        needsBreak = false;
      }
    },
    ontext(value): void {
      if (needsBreak && !text.endsWith("\n")) {
        text += "\n";
      }
      text += value;
      needsBreak = false;
    },
    onclosetag(name): void {
      if (blocks.has(name) && text.length > 0) {
        needsBreak = true;
      }
    }
  }, { decodeEntities: true });
  parser.end(content);
  return text;
}
