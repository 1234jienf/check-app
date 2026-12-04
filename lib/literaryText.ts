type Passage = { subject?: string | null; literary_type?: string | null };

export function hasLiteraryLines(passage: Passage | null) {
  return passage?.literary_type === "문학" && passage.subject !== "english";
}

export function displayParagraph(paragraph: string, keepLines: boolean) {
  const text = paragraph.trim();
  return keepLines ? text : text.replace(/\n/g, " ");
}
