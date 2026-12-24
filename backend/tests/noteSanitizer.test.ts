import { expect } from "chai";
import { extractNoteText, sanitizeNoteContent } from "../src/utils/noteSanitizer.ts";

describe("Note rich-text sanitization", (): void => {
  it("removes executable tags and event handlers", (): void => {
    const result = sanitizeNoteContent(
      '<p onclick="alert(1)">Safe <strong>text</strong></p><script>alert(1)</script>'
    );

    expect(result).to.equal("<p>Safe <strong>text</strong></p>");
  });

  it("preserves supported rich-text tags and safe style properties", (): void => {
    const result = sanitizeNoteContent(
      '<p style="text-align: center"><span style="color: #ff0000; font-size: 16px">Styled</span></p>'
    );

    expect(result).to.equal(
      '<p style="text-align:center"><span style="color:#ff0000;font-size:16px">Styled</span></p>'
    );
  });

  it("extracts decoded text and line boundaries from sanitized content", (): void => {
    const content = sanitizeNoteContent("<p>Tea &amp; coffee<br>next</p><p>&lt;safe&gt;</p><script>hidden</script>");
    expect(extractNoteText(content)).to.equal("Tea & coffee\nnext\n<safe>");
    expect(extractNoteText("<p>First</p><p><br></p><p>Last</p>")).to.equal("First\n\nLast");
  });
});
