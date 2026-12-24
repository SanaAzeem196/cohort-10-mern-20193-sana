import { countNoteCharacters, countNoteWords, extractNoteText, validateNoteContent } from "../src/utils/noteText";

test("extracts the same decoded text and line breaks as the backend", (): void => {
  expect(extractNoteText("<p>Tea &amp; coffee<br>next</p><p>&lt;safe&gt;</p><script>hidden</script>"))
    .toBe("Tea & coffee\nnext\n<safe>");
  expect(extractNoteText("<p>First</p><p><br></p><p>Last</p>")).toBe("First\n\nLast");
  expect(extractNoteText("<ul><li>one</li><li>two</li></ul>")).toBe("one\ntwo");
});

test("counts grapheme clusters, not UTF-16 code units", (): void => {
  expect(countNoteCharacters("a👨‍👩‍👧‍👦e\u0301")).toBe(3);
  expect(countNoteCharacters("x".repeat(50000))).toBe(50000);
  expect(countNoteCharacters("x".repeat(50001))).toBe(50001);
  expect(countNoteWords("Hello, world!")).toBe(2);
});

test("enforces raw HTML and visible text limits independently at their exact boundaries", (): void => {
  const html = `<p>${"<span></span>".repeat(23076)}xxxxx</p>`;
  expect(html).toHaveLength(300000);
  expect(validateNoteContent(html, 5)).toBeNull();
  expect(validateNoteContent(`${html}x`, 6)).toMatch(/HTML limit/);
  expect(validateNoteContent("<p>content</p>", 50000)).toBeNull();
  expect(validateNoteContent("<p>content</p>", 50001)).toMatch(/50,000 characters/);
});
