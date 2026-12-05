import { hasLiteraryLines } from "./literaryText";

type Passage = {
  content?: string | null;
  title?: string | null;
  source?: string | null;
  subject?: string | null;
  literary_type?: string | null;
  sub_category?: string | null;
};
type Section = { start: number; text: string };
type Line = { start: number; text: string; stanza: boolean };
type Layout = { grouped: boolean; sections: Section[]; original: Section[] };
type Annotation = {
  paragraph?: number | null;
  paragraph_index?: number | null;
  grouped_paragraph?: boolean;
  highlight_start?: number | null;
  highlight_end?: number | null;
  highlighted_text?: string | null;
};

const omission =
  /[([{（［【]\s*[.·…⋯\s]*(?:중\s*략|중간\s*생략)(?:\s*(?:부분|내용|의|줄거리))*[.·…⋯\s]*[)\]}）］】]|(?:[…⋯]+|\.{2,})[ \t]*중\s*략[ \t]*(?:[…⋯]+|\.{2,})|^[ \t]*(?:중\s*략|중간\s*생략)[ \t]*$/gm;
const workLabel = /^[（(]\s*[가나다라마바]\s*[）)](?:\s|$)/;
const onlyLabel = /^[（(]\s*[가나다라마바]\s*[）)]$/;
const footnote = /^(?:[*＊※]|(?:주석|각주|어휘\s*풀이)\s*[:：]|[주註]\s*\d+\s*[).:])/;
const credit =
  /^(?:[-–—－]\s*.+(?:[「｢『〈《]|[,，]|[-–—－]$)|.{1,20}[,，]\s*[「｢『〈《].*[」｣』〉》][.\s-]*$)/;
const decoratedTitle = /^[「｢『〈《].+[」｣』〉》]$/;

function nearest(points: number[], target: number) {
  return points.reduce((best, p) => (Math.abs(p - target) < Math.abs(best - target) ? p : best));
}

function genre(label: string) {
  if (/소설/.test(label)) return "novel";
  if (/현대시|고전시|한시|시조|향가|민요|가사|자유시|서정시|^시$/.test(label)) return "poem";
  if (/수필|희곡|극문학|시나리오|평론|설화/.test(label)) return "other";
  return "";
}

function makeSection(text: string, start: number, end: number): Section {
  const value = text.slice(start, end);
  return { start: start + value.length - value.trimStart().length, text: value.trim() };
}

export function readingLayout(passage: Passage | null): Layout {
  const original: Section[] = [];
  let length = 0;
  for (const raw of (passage?.content || "").split(/\n\s*\n/)) {
    const text = raw.trim().replace(/\r\n?/g, "\n");
    if (!text) continue;
    original.push({ start: length, text });
    length += text.length + 2;
  }
  const unchanged = { grouped: false, original, sections: original };
  if (!hasLiteraryLines(passage) || !original.length) return unchanged;
  const text = original.map((p) => p.text).join("\n\n");
  const lines: Line[] = [];
  let previousEnd = 0;
  for (const match of text.matchAll(/[^\n]+/g)) {
    const value = match[0].trim();
    if (!value) continue;
    const start = match.index!;
    lines.push({
      start,
      text: value,
      stanza: start === 0 || /\n[ \t]*\n/.test(text.slice(previousEnd, start)),
    });
    previousEnd = start + match[0].length;
  }

  const meta = passage!.sub_category || "";
  // Imported exams store genres in a separate field of the source label.
  const printedGenres = (passage!.source || "").split(/\s+·\s+/).find((part) => !!genre(part)) || "";
  const genres = (printedGenres || meta)
    .split(/[,/·+]/)
    .map((s) => genre(s.trim()))
    .filter(Boolean);
  const title = passage!.title || "";
  const titles = new Set([
    title,
    ...Array.from(title.matchAll(/[「｢『〈《]([^」｣』〉》]+)[」｣』〉》]/g), (m) => m[1]),
  ]);
  const authors = new Set(
    Array.from(title.matchAll(/(?:^|\/)\s*([^「｢『〈《/]{1,20}?)\s*[「｢『〈《]/g), (m) => m[1].trim()),
  );
  const isTitle = (s: string) => decoratedTitle.test(s) || titles.has(s) || authors.has(s);
  const labeled = lines.some((l) => workLabel.test(l.text));
  const isMeta = (s: string) => onlyLabel.test(s) || footnote.test(s) || credit.test(s) || isTitle(s);
  const works: Line[][] = [];
  let work: Line[] = [],
    hasBody = false,
    afterCredit = false,
    inNotes = false;
  for (const line of lines) {
    const s = line.text;
    const nextUnlabeled =
      !labeled && afterCredit && !credit.test(s) && !footnote.test(s) && (!inNotes || isTitle(s));
    if (hasBody && (workLabel.test(s) || nextUnlabeled)) {
      works.push(work);
      work = [];
      hasBody = false;
      afterCredit = false;
      inNotes = false;
    }
    work.push(line);
    if (footnote.test(s)) inNotes = true;
    if (credit.test(s) && hasBody) afterCredit = true;
    else if (!isMeta(s)) hasBody = true;
  }
  if (work.length) works.push(work);

  const sections: Section[] = [];
  let grouped = false;
  works.forEach((part, i) => {
    const start = part[0].start,
      end = works[i + 1]?.[0].start ?? text.length;
    // Printed glosses can wrap onto unmarked lines following the final credit.
    const firstBody = part.findIndex((l) => !isMeta(l.text));
    const creditAt = part.findIndex((l, n) => n > firstBody && credit.test(l.text));
    const mainLines = creditAt < 0 ? part : part.slice(0, creditAt);
    const body = mainLines.filter((l) => !isMeta(l.text));
    const first = body[0],
      last = body[body.length - 1];
    if (!first || !last) {
      sections.push(makeSection(text, start, end));
      return;
    }
    const lastEnd = last.start + text.slice(last.start).split("\n", 1)[0].length;
    const markers = Array.from(
      text.slice(first.start, lastEnd).matchAll(omission),
      (m) => first.start + m.index!,
    );
    let kind =
      genres.length === works.length
        ? genres[i]
        : i === works.length - 1
          ? genres[genres.length - 1]
          : genres[0];
    // For mixed sets the section labels/order can be absent in older imports.
    if (!kind) kind = markers.length ? "novel" : "poem";
    if (kind === "other") {
      // Keep prose paragraphs, attaching its labels, attribution and notes to the text.
      const cuts = body
        .slice(1)
        .filter((l) => l.stanza && !isMeta(l.text))
        .map((l) => l.start);
      const bounds = [start, ...cuts, end];
      for (let j = 1; j < bounds.length; j++) sections.push(makeSection(text, bounds[j - 1], bounds[j]));
      return;
    }
    grouped = true;
    const middle = (first.start + lastEnd) / 2;
    let cut: number | undefined;
    const validMarkers = markers.filter(
      (p) => text.slice(first.start, p).trim() && text.slice(p, lastEnd).replace(omission, "").trim(),
    );
    if (kind === "novel" && validMarkers.length) cut = nearest(validMarkers, middle);
    else {
      const eligible = body.slice(1).filter((l) => !/^[(（\[]?중략[)）\]]?$/.test(l.text));
      const stanzas = eligible.filter((l) => l.stanza).map((l) => l.start);
      if (kind === "poem" && eligible.length) {
        const boundaries = stanzas.length ? stanzas : eligible.map((line) => line.start);
        cut = boundaries[Math.floor(boundaries.length / 2)];
      } else if (stanzas.length || eligible.length)
        cut = nearest(stanzas.length ? stanzas : eligible.map((l) => l.start), middle);
      else {
        const single = text.slice(first.start, lastEnd);
        const sentences = Array.from(
          single.matchAll(/[.!?。][”’"']?\s+(?=\S)/g),
          (m) => first.start + m.index! + m[0].length,
        );
        const words = sentences.length
          ? sentences
          : Array.from(single.matchAll(/\s+(?=\S)/g), (m) => first.start + m.index! + m[0].length);
        if (words.length) cut = nearest(words, middle);
      }
    }
    if (cut != null && cut > start && cut < end) {
      sections.push(makeSection(text, start, cut), makeSection(text, cut, end));
    } else sections.push(makeSection(text, start, end));
  });
  return grouped ? { grouped, sections, original } : unchanged;
}

/** Project saved paragraph-local offsets onto the displayed text without rewriting student records. */
export function inReadingLayout<T extends Annotation>(layout: Layout, row: T): T {
  if (!layout.grouped || row.grouped_paragraph) return row;
  const old = layout.original[(row.paragraph || row.paragraph_index || 1) - 1];
  if (!old) return row;
  const quote = row.highlighted_text || "";
  let offset = row.highlight_start ?? 0;
  if (quote && old.text.slice(offset, offset + quote.length) !== quote) {
    const matched = old.text.indexOf(quote);
    if (matched >= 0 && old.text.indexOf(quote, matched + 1) < 0) offset = matched;
  }
  const pos = old.start + Math.max(0, Math.min(offset, old.text.length));
  const nextSection = layout.sections.findIndex((s) => s.start > pos);
  const idx = nextSection === -1 ? layout.sections.length - 1 : Math.max(0, nextSection - 1);
  if (idx < 0) return row;
  const section = layout.sections[idx];
  const local = Math.max(0, pos - section.start);
  const oldRange = old.text.slice(offset, row.highlight_end ?? offset);
  const selected = quote || oldRange;
  const matched = !!selected && section.text.slice(local, local + selected.length) === selected;
  return {
    ...row,
    paragraph: idx + 1,
    highlight_start: matched ? local : null,
    highlight_end: matched ? local + selected.length : null,
  };
}
