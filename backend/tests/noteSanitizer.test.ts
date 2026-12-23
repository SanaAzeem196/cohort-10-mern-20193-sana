import { expect } from "chai";
import { sanitizeNoteContent } from "../src/utils/noteSanitizer.ts";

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
});
