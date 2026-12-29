// Code 39 বারকোড (Pure)। বৈধ অক্ষর: A-Z 0-9 - . স্পেস $ / + %
// প্রতিটা অক্ষর ৯ এলিমেন্ট (বার, স্পেস পর্যায়ক্রমে; n = সরু, w = চওড়া), তার মধ্যে ৩টা চওড়া।
const PATTERNS = {
  "0": "nnnwwnwnn", "1": "wnnwnnnnw", "2": "nnwwnnnnw", "3": "wnwwnnnnn", "4": "nnnwwnnnw",
  "5": "wnnwwnnnn", "6": "nnwwwnnnn", "7": "nnnwnnwnw", "8": "wnnwnnwnn", "9": "nnwwnnwnn",
  A: "wnnnnwnnw", B: "nnwnnwnnw", C: "wnwnnwnnn", D: "nnnnwwnnw", E: "wnnnwwnnn",
  F: "nnwnwwnnn", G: "nnnnnwwnw", H: "wnnnnwwnn", I: "nnwnnwwnn", J: "nnnnwwwnn",
  K: "wnnnnnnww", L: "nnwnnnnww", M: "wnwnnnnwn", N: "nnnnwnnww", O: "wnnnwnnwn",
  P: "nnwnwnnwn", Q: "nnnnnnwww", R: "wnnnnnwwn", S: "nnwnnnwwn", T: "nnnnwnwwn",
  U: "wwnnnnnnw", V: "nwwnnnnnw", W: "wwwnnnnnn", X: "nwnnwnnnw", Y: "wwnnwnnnn", Z: "nwwnwnnnn",
  "-": "nwnnnnwnw", ".": "wwnnnnwnn", " ": "nwwnnnwnn", "*": "nwnnwnwnn",
  "$": "nwnwnwnnn", "/": "nwnwnnnwn", "+": "nwnnnwnwn", "%": "nnnwnwnwn",
};

export const CODE39_PATTERNS = PATTERNS;

export function code39Valid(text) {
  return typeof text === "string" && text.length > 0 && [...text].every((ch) => ch !== "*" && ch in PATTERNS);
}

/**
 * text → { bars: [{ x, width }], width }  (একক = সরু বারের প্রস্থ ১, চওড়া = ratio)
 * বারগুলো SVG <rect> এ আঁকতে হবে; উচ্চতা/স্কেল কলারের দায়িত্ব।
 */
export function code39Bars(text, { ratio = 3, quiet = 10 } = {}) {
  if (!code39Valid(text)) throw new Error(`Code39 এ অবৈধ অক্ষর: ${text}`);
  const full = `*${text}*`;
  const bars = [];
  let x = quiet;
  [...full].forEach((ch, ci) => {
    const pattern = PATTERNS[ch];
    for (let i = 0; i < 9; i++) {
      const w = pattern[i] === "w" ? ratio : 1;
      if (i % 2 === 0) bars.push({ x, width: w }); // জোড় = বার
      x += w;
    }
    if (ci < full.length - 1) x += 1; // অক্ষরের মাঝের সরু ফাঁক
  });
  return { bars, width: x + quiet };
}
