import sanitizeHtml from "sanitize-html";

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
