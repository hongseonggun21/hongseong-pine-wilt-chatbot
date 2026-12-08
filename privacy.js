"use strict";

// Each rule can preserve leading capture groups such as "성명:".
const privateFormats = [
  [/\bsk-[A-Za-z0-9_-]{8,}/g, 0],
  [/(?<!\d)\d{6}[ \t]*-?[ \t]*[1-8]\d{6}(?!\d)/g, 0],
  [/[A-Z0-9.!#$%&'*+/=?^_\x60{|}~-]+@(?:[A-Z0-9-]+\.)+[A-Z]{2,63}/gi, 0],
  [/(계좌\s*번호[ \t]*(?:는|가|은)?[ \t]*[:=]?[ \t]*)\d(?:[ -]?\d){7,19}(?![ -]?\d)/g, 1],
  [/(생년월일[ \t]*(?:은|이)?[ \t]*[:=]?[ \t]*)(?:\d{4}[ \t]*(?:년|[./-])[ \t]*\d{1,2}[ \t]*(?:월|[./-])[ \t]*\d{1,2}(?:[ \t]*일)?|\d{6}(?:\d{2})?)(?!\d)/g, 1],
  [/(?<!\d)(?:(?:\+82[ .-]*(?:\(0\)[ .-]*)?|0)(?:10|1[16789]|2|[3-6][1-5]|70|80|60|50[2-8]))[ .-]*\d{3,4}[ .-]*\d{4}(?!\d)/g, 0],
  [/(?<!\d)\(0(?:2|[3-6][1-5]|70|80|60)\)[ .-]*\d{3,4}[ .-]*\d{4}(?!\d)/g, 0],
  [/(?<![\p{L}\d])(?:[가-힣\d·]+(?:시|도|군|구)[ \t]+)*(?!(?:가로|세로|필지로|임야로|기준으로)[ \t])[가-힣\d·]+(?:대로|로|길)[ \t]*\d{1,5}(?:-\d{1,5})?(?:[ \t,]+\d{1,5}(?:동|층|호))*(?![\dA-Za-z]|[,.-]\d)/gu, 0],
  [/(?<![\p{L}\d])(?:[가-힣\d·]+(?:시|도|군|구|읍|면)[ \t]+)*[가-힣\d·]+(?:읍|면|리|동)[ \t]*(?:산[ \t]*)?\d{1,5}(?:-\d{1,5})?(?:번지)?(?![\dA-Za-z]|[,.-]\d)/gu, 0],
  [/(?<!\d)(?:[가-힣\d·]+[ \t]*아파트[ \t]+)?\d{1,5}동[ \t]+\d{1,5}호/g, 0],
  [/(산주\s*(?:성명|이름)|산주명|소유자\s*(?:성명|이름)|신청인\s*(?:성명|이름)|산주|소유자|신청인|성명|이름)([ \t]*(?:은|이|는)?[ \t]*[:=][ \t]*)([가-힣]{2,5}?|[A-Z][a-z]+(?:[ \t]+[A-Z][a-z]+){0,2})(?=님|씨|입니다|[ \t,.;!?]|$)/gm, 2],
  [/(산주\s*(?:성명|이름)|산주명|소유자\s*(?:성명|이름)|신청인\s*(?:성명|이름)|성명|이름)([ \t]*(?:은|이|는)?[ \t]+)([가-힣]{2,5}?)(?=님|씨|입니다|이에요|이고|인데|이라고|[ \t]*[,.;!?]|[ \t]*$)/gm, 2],
  [/(?<![\p{L}\d])((?:산주|소유자|신청인)(?:는|가|인)?[ \t]+)?(?!산주|소유자|신청인|담당자|공무원|할아버지|할머니|아버지|어머니|부모|선생|고객|팀장|과장)([가-힣]{2,4}?)(?=[ \t]*(?:님(?:이|은|께|을|의|도|과|한테)?|씨(?:가|는|께|를|의|도|와|에게)?)(?![가-힣]))/gu, 1],
  [/(?<![\p{L}\d])((?:산주|소유자|신청인)(?:는|가|인)?[ \t]+)([가-힣]{2,4}?)(?=입니다|이에요|이고|인데|이라고)/gu, 1],
  [/(?<![\p{L}\d])((?:산주|소유자|신청인)[ \t]+)([가-힣]{2,5})(?=[ \t]+(?:연락처|전화번호|휴대전화|주소|주민번호|계좌번호|이메일)[ \t]*[:=])/gu, 1],
  [/(?<![\p{L}\d])((?:산주|소유자|신청인)[ \t]+)(?!(?:동의서|연락처|전화번호|이름|성명|본인|가족|대리인|신청인|담당자|소유자|공동명의|상속인|배우자|벌채비용|목재대금))([가-힣]{3,4}?)(?=(?:은|는|이|가|의|에게|을|를|일)(?![가-힣]))/gu, 1],
];

function normalizeForMasking(text) {
  return text.normalize("NFKC").replace(/[\u200B-\u200D\u2060\uFEFF]/g, "").replace(/[‐‑‒–—−]/g, "-");
}

function maskPersonalInformation(text) {
  const normalized = normalizeForMasking(text);
  const maskPositions = normalized === text ? null : new Uint8Array(normalized.length);
  let masked = normalized;
  for (const [pattern, prefixGroupCount] of privateFormats) {
    masked = masked.replace(pattern, (match, ...groups) => {
      const prefix = groups.slice(0, prefixGroupCount).join("");
      const offset = groups.at(-2);
      maskPositions?.fill(1, offset + prefix.length, offset + match.length);
      return prefix + "*".repeat(match.length - prefix.length);
    });
  }
  if (masked === normalized) return text;
  if (!maskPositions) return masked;

  // Match normalized text but render one asterisk for each original character.
  let offset = 0;
  let result = "";
  const characters = new Intl.Segmenter("ko", { granularity: "grapheme" }).segment(text);
  for (const { segment } of characters) {
    const normalizedSegment = normalizeForMasking(segment);
    if (!normalized.startsWith(normalizedSegment, offset)) return masked;
    const end = offset + normalizedSegment.length;
    const hide = maskPositions.subarray(offset, end).includes(1);
    const invisibleInsideMask = end === offset && maskPositions[offset - 1] && maskPositions[offset];
    if (!invisibleInsideMask) result += hide ? "*" : segment;
    offset = end;
  }
  return offset === normalized.length ? result : masked;
}

if (typeof module === "object" && module.exports) {
  module.exports = maskPersonalInformation;
}
