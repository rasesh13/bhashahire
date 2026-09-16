import { readFile } from "node:fs/promises";
import path from "node:path";
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import "regenerator-runtime/runtime";
import fontkit from "@pdf-lib/fontkit";
import type { UserProfile } from "@/lib/backend/types";
import { educationLevelHi, resumeTextHi } from "@/lib/resume-localization";

const brief = (value: string, limit = 260) => value.replace(/\s+/g, " ").trim().slice(0, limit);

function wrap(text: string, font: PDFFont, size: number, width: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(/\s+/)) {
      const next = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(next, size) <= width) line = next;
      else { if (line) lines.push(line); line = word; }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function drawSection(page: PDFPage, font: PDFFont, x: number, y: number, width: number, title: string, content: string[]) {
  page.drawText(title, { x, y, size: 10, font, color: rgb(0.1, 0.42, 0.31) });
  let cursor = y - 18;
  for (const line of content.flatMap((item) => wrap(item, font, 9.3, width))) {
    page.drawText(line, { x, y: cursor, size: 9.3, font, color: rgb(0.19, 0.28, 0.24) });
    cursor -= 14;
  }
  return cursor - 15;
}

async function loadFont(filename: string) {
  return readFile(path.join(process.cwd(), "node_modules", "@fontsource", "noto-sans-devanagari", "files", filename));
}

export async function createResumePdf(profile: UserProfile, language: "bilingual" | "hindi" | "english") {
  const [latinBytes, devanagariBytes] = await Promise.all([
    loadFont("noto-sans-devanagari-latin-400-normal.woff"),
    loadFont("noto-sans-devanagari-devanagari-400-normal.woff"),
  ]);
  const document = await PDFDocument.create();
  document.registerFontkit(fontkit);
  document.setTitle(`${profile.name || "Candidate"} — BhashaHire Resume`);
  document.setAuthor("BhashaHire");
  const latinFont = await document.embedFont(latinBytes, { subset: true });
  const devanagariFont = await document.embedFont(devanagariBytes, { subset: true });
  const page = document.addPage([595.28, 841.89]);
  page.drawRectangle({ x: 0, y: 735, width: 595.28, height: 107, color: rgb(0.09, 0.25, 0.2) });
  page.drawText(profile.name || "Candidate", { x: 42, y: 785, size: 25, font: latinFont, color: rgb(1, 1, 1) });
  page.drawText([profile.location_city, profile.location_state, profile.contact?.phone, profile.contact?.email].filter(Boolean).join("  -  "), { x: 42, y: 758, size: 9, font: latinFont, color: rgb(0.83, 0.91, 0.86) });
  const bilingual = language === "bilingual";
  const columnWidth = bilingual ? 238 : 510;
  const englishX = 42;
  const hindiX = bilingual ? 315 : 42;
  if (bilingual) page.drawLine({ start: { x: 297.5, y: 710 }, end: { x: 297.5, y: 65 }, thickness: 0.7, color: rgb(0.84, 0.89, 0.85) });

  if (language !== "hindi") {
    let y = 705;
    y = drawSection(page, latinFont, englishX, y, columnWidth, "PROFILE", [`${profile.education.map((item) => `${item.level}${item.trade_or_stream ? ` ${item.trade_or_stream}` : ""}`).join(", ") || "Entry-level"} candidate based in ${[profile.location_city, profile.location_state].filter(Boolean).join(", ") || "location not provided"}. ${profile.practical_experience[0] ? `Practical experience: ${brief(profile.practical_experience[0].description)}.` : "No practical experience was claimed."}`]);
    y = drawSection(page, latinFont, englishX, y, columnWidth, "EDUCATION", profile.education.map((item) => `${item.level}${item.trade_or_stream ? ` - ${item.trade_or_stream}` : ""}${item.year ? ` (${item.year})` : ""}`));
    y = drawSection(page, latinFont, englishX, y, columnWidth, "CERTIFICATIONS", profile.certifications.length ? profile.certifications.map((item) => item.name) : ["Not provided"]);
    y = drawSection(page, latinFont, englishX, y, columnWidth, "FORMAL EXPERIENCE", profile.work_experience.length ? profile.work_experience.map((item) => `${item.role || "Role not provided"} - ${item.duration_months} months. ${brief(item.description || "")}`) : ["No formal work experience claimed."]);
    y = drawSection(page, latinFont, englishX, y, columnWidth, "PRACTICAL / INFORMAL EXPERIENCE", profile.practical_experience.length ? profile.practical_experience.map((item) => brief(item.description)) : ["Not provided"]);
    y = drawSection(page, latinFont, englishX, y, columnWidth, "SKILLS", [profile.skills.join("  -  ") || "To be reviewed with the candidate"]);
    drawSection(page, latinFont, englishX, y, columnWidth, "LANGUAGES & AVAILABILITY", [[profile.languages.join(", "), profile.availability.shift_preference ? `${profile.availability.shift_preference} shift` : ""].filter(Boolean).join("  -  ")]);
  }
  if (language !== "english") {
    const toHindiDigits = (value: number) => String(value).replace(/[0-9]/g, (digit) => "०१२३४५६७८९"[Number(digit)]);
    let y = 705;
    y = drawSection(page, devanagariFont, hindiX, y, columnWidth, "परिचय", [`${[profile.location_city, profile.location_state].filter(Boolean).join(", ") || "स्थान नहीं बताया"} के उम्मीदवार। ${profile.practical_experience[0] ? `व्यावहारिक अनुभव: ${resumeTextHi(brief(profile.practical_experience[0].description))}।` : "व्यावहारिक अनुभव नहीं बताया गया।"}`]);
    y = drawSection(page, devanagariFont, hindiX, y, columnWidth, "पढ़ाई", profile.education.length ? profile.education.map((item) => `${educationLevelHi(item.level)}${item.trade_or_stream ? ` — ${resumeTextHi(item.trade_or_stream)}` : ""}${item.year ? ` (${toHindiDigits(item.year)})` : ""}`) : ["जानकारी नहीं दी गई"]);
    y = drawSection(page, devanagariFont, hindiX, y, columnWidth, "प्रमाणपत्र", profile.certifications.length ? profile.certifications.map((item) => resumeTextHi(item.name)) : ["जानकारी नहीं दी गई"]);
    y = drawSection(page, devanagariFont, hindiX, y, columnWidth, "औपचारिक अनुभव", profile.work_experience.length ? profile.work_experience.map((item) => `${toHindiDigits(item.duration_months)} महीने — ${resumeTextHi(brief(item.description || item.role || "भूमिका नहीं बताई"))}`) : ["औपचारिक नौकरी का दावा नहीं किया गया।"]);
    y = drawSection(page, devanagariFont, hindiX, y, columnWidth, "व्यावहारिक / अनौपचारिक अनुभव", profile.practical_experience.length ? profile.practical_experience.map((item) => resumeTextHi(brief(item.description))) : ["जानकारी नहीं दी गई"]);
    y = drawSection(page, devanagariFont, hindiX, y, columnWidth, "हुनर", [profile.skills.length ? profile.skills.slice(0, 8).map(resumeTextHi).join("  -  ") : "जानकारी नहीं दी गई"]);
    drawSection(page, devanagariFont, hindiX, y, columnWidth, "भाषाएँ और उपलब्धता", [[profile.languages.map(resumeTextHi).join(", "), profile.availability.shift_preference ? `${resumeTextHi(profile.availability.shift_preference)} शिफ्ट` : "", profile.availability.start_date ? `शुरुआत: ${resumeTextHi(profile.availability.start_date)}` : ""].filter(Boolean).join("  -  ") || "जानकारी नहीं दी गई"]);
  }
  page.drawText("Candidate-reviewed profile - Snapshot-based guidance - No application submitted", { x: 112, y: 35, size: 7.5, font: latinFont, color: rgb(0.42, 0.5, 0.46) });
  return document.save();
}
