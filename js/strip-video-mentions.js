// Display-only. Removes video and vlogger citations from text that is about to be shown.
// The stored place record is not changed.

function tidy(text, original) {
  let value = text;
  value = value.replace(/\(\s*\)/g, "");
  value = value.replace(/\s+([,.;])/g, "$1");
  value = value.replace(/([,;])(?:\s*[,;])+/g, "$1");
  value = value.replace(/[,;]\s*\./g, ".");
  value = value.replace(/\(\s+/g, "(");
  value = value.replace(/\s+\)/g, ")");
  value = value.replace(/\s{2,}/g, " ");
  value = value.replace(/^[\s,;]+/, "");
  value = value.replace(/[,;]+\s*$/g, "");
  value = value.trim();
  if (original && /^[A-ZÀ-Ý]/.test(original.trim()) && /^[a-zà-ý]/.test(value)) {
    value = value[0].toUpperCase() + value.slice(1);
  }
  return value;
}

function cleanParenthetical(inner) {
  let text = inner.trim();
  if (/^(?:as filmed in (?:Video\s*\d+|\d{4})|as eaten in Video\s*\d+|seen in both videos|Video\s*\d+)$/i.test(text)) {
    return "";
  }
  if (/^Video\s*\d+\s*,\s*~?\d+\/\d+$/i.test(text)) return "";
  if (/^Video\s*\d+\s+rated it\b/i.test(text)) return "";
  if (/^Video\s*\d+\s+found a Vietnamese segment$/i.test(text)) return "";
  text = text.replace(/,?\s*as (?:filmed|eaten) in (?:Video\s*\d+|\d{4})/gi, "");
  text = text.replace(/^Video\s*\d+\s+saw\s+/i, "");
  text = text.replace(/^Video\s*\d+\s+found it\s+/i, "");
  text = text.replace(/[,;]\s*Video\s*\d+\b/gi, "");
  text = text.replace(/\s{2,}/g, " ").replace(/^[,;]\s*|[,;]\s*$/g, "").trim();
  return text;
}

export function stripVideoMentions(value) {
  if (Array.isArray(value)) return value.map((item) => stripVideoMentions(item));
  if (typeof value !== "string" || value.trim() === "" || value === "unknown") return value;
  let text = value;
  text = text.replace(/\bFAHOKA\b/gi, "");
  text = text.replace(/\bQuang Vinh\b/gi, "");
  text = text.replace(/\bChloe Nguyen\b/gi, "");
  text = text.replace(/\(([^()]*)\)/g, (match, inner) => {
    const kept = cleanParenthetical(inner);
    return kept ? `(${kept})` : "";
  });
  text = text.replace(/,\s*where Chloe\b[^.]*/gi, "");
  text = text.replace(/;\s*Chloe rated it about \d+\/\d+\./gi, ".");
  text = text.replace(/,?\s*where Video\s*\d+\s+began\b/gi, "");
  text = text.replace(/\s+where Video\s*\d+\s+had lunch\b/gi, "");
  text = text.replace(/;?\s*Video\s*\d+\s+could not get in\b/gi, "");
  text = text.replace(/\bVideo\s*\d+\s+also saw\s+/gi, "");
  text = text.replace(/\bVideo\s*\d+\s+found it\s+/gi, "");
  text = text.replace(/(^|[.]\s+)Video\s*\d+\s+found\s+([a-z])/gi, (match, lead, letter) => `${lead}${letter.toUpperCase()}`);
  text = text.replace(/\bVideo\s*\d+\s+found\s+/gi, "");
  text = text.replace(/\bVideo\s*\d+\s+saw\s+/gi, "");
  text = text.replace(/The voiceover never says "[^"]*";\s*the official video description lists it,\s*and the details match\.?\s*/gi, "");
  text = text.replace(/(^|[.]\s+)The (?:square|bridge) is not named in the video;\s*([a-z])?/gi, (match, lead, letter) => `${lead}${letter ? letter.toUpperCase() : ""}`);
  text = text.replace(/The (?:square|bridge) is not named in the video;\s*/gi, "");
  text = text.replace(/\s*from the start of the video\b/gi, "");
  text = text.replace(/\s+in this video\b/gi, "");
  // "Video 3" and "in the video" citations. The place fact in the same clause stays.
  text = text.replace(/\bshown in (?:the video|Video\s*\d+)\b/gi, "");
  text = text.replace(/\bwhen Video\s*\d+\s+filmed it\b/gi, "");
  text = text.replace(/\bVideo\s*\d+\s+\((\d{4})\)\s+took\b/gi, "In $1:");
  text = text.replace(/\bVideo\s*\d+\s*:\s*/gi, "");
  text = text.replace(/,\s*so Video\s*\d+\s+was filmed in \w+ \d{4}\b/gi, "");
  text = text.replace(/\bso Video\s*\d+\s+was\b/gi, "");
  text = text.replace(/\bVideo\s*\d+\s+compared it to\b/gi, "compared to");
  text = text.replace(/\bVideo\s*\d+\s+(?=(?:paid|stayed|slept)\b)/gi, "");
  text = text.replace(/\s+in the video\b/gi, "");
  text = tidyLeftovers(text, value);
  return tidy(text, value);
}

// Grammar left behind after a citation was deleted. Does not add facts.
function tidyLeftovers(text, original) {
  let value = text;
  value = value.replace(/\((the\s+([^,)]+)),\s+/gi, (match, lead, noun, offset, whole) => {
    const clause = whole.slice(0, offset).split(/[.;]/).pop();
    const word = noun.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${word}\\b`, "i").test(clause)) return "(";
    return match;
  });
  if (/\balso saw\b/i.test(original)) {
    value = value.replace(/ and had /g, ", ");
  }
  return value;
}
