import { test } from "node:test";
import assert from "node:assert/strict";
import { inReadingLayout, readingLayout } from "../lib/readingSections";

const literature = { subject: "korean", literary_type: "문학" };
const stanza = (part: string) => [1, 2, 3, 4].map((i) => part + i).join("\n\n");

test("poems keep titles, line breaks, attributions and notes with their own work", () => {
  const content =
    "(가)\n「별」\n\n" +
    stanza("별빛") +
    "\n\n* 별빛의 뜻\n\n(나)\n「달」\n\n" +
    stanza("달빛") +
    "\n- 홍예시, 「달」";
  const layout = readingLayout({ ...literature, sub_category: "현대시", content });
  assert.deepEqual(
    layout.sections.map((s) => s.text),
    [
      "(가)\n「별」\n\n별빛1\n\n별빛2",
      "별빛3\n\n별빛4\n\n* 별빛의 뜻",
      "(나)\n「달」\n\n달빛1\n\n달빛2",
      "달빛3\n\n달빛4\n- 홍예시, 「달」",
    ],
  );
  const projected = inReadingLayout(layout, {
    paragraph: 5,
    highlighted_text: "별빛4",
    highlight_start: 0,
    highlight_end: 3,
  });
  assert.equal(projected.paragraph, 2);
  assert.equal(layout.sections[1].text.slice(projected.highlight_start, projected.highlight_end), "별빛4");
  const grouped = { grouped_paragraph: true, paragraph: 4 };
  assert.equal(inReadingLayout(layout, grouped), grouped);
});

test("novels use an inline omission and preserve offsets after the cut", () => {
  const layout = readingLayout({
    ...literature,
    sub_category: "고전소설",
    content: "문을 열었다. (중략) 밤이 되었다.",
  });
  assert.deepEqual(
    layout.sections.map((s) => s.text),
    ["문을 열었다.", "(중략) 밤이 되었다."],
  );
  const offset = layout.original[0].text.indexOf("밤");
  const projected = inReadingLayout(layout, { paragraph: 1, highlight_start: offset, highlight_end: offset + 1 });
  assert.equal(projected.paragraph, 2);
  assert.equal(layout.sections[1].text.slice(projected.highlight_start, projected.highlight_end), "밤");
});

test("novels without an omission prefer a paragraph boundary and nonfiction keeps its paragraphs", () => {
  const content = "첫째 장면.\n\n둘째 장면.\n\n셋째 장면.";
  assert.equal(readingLayout({ ...literature, sub_category: "현대소설", content }).sections.length, 2);
  const nonfiction = readingLayout({ ...literature, literary_type: "비문학", content });
  assert.equal(nonfiction.grouped, false);
  assert.equal(nonfiction.sections.length, 3);
});
