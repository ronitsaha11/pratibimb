/**
 * MADE-UP CARDS, from a seed, with what they say. No real layout, no emblem, no real person. Aadhaar numbers start with
 * 9999, which is the range kept for testing. Everything else that looks like a number of somebody's is random.
 */
/** The Verhoeff check digit, so that a made-up number passes the product's own check. */
export function verhoeffDigit(digits) {
  const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
  const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
  const c = [...digits].reverse().reduce((a, d, i) => D[a][P[(i + 1) % 8][Number(d)]], 0); return String([0,4,3,2,1,5,6,7,8,9][c]);
}

const GIVEN = { dev: "Amit Neha Gurpreet Ayesha Venkatesh Pooja Rahul Shreya Karthik Manpreet".split(" "), heldout: "Ananya Dinesh Zoya Rekha Bhavna Omkar Farhan Ishaan Lakshmi Tenzin Jaspreet Murugan".split(" ") };
const FAMILY = { dev: "Verma Mehta Kaur Ansari Pillai Chatterjee Naidu Sandhu Mishra Menon".split(" "), heldout: "Agarwal Qureshi Gogoi Rao Joshi Bhatt Chauhan Tiwari Malhotra Das Deshmukh Subramanian".split(" ") };
const FONTS = ["Arial", "Times New Roman", "Verdana", "Courier New"]; const PAPER = ["#ffffff", "#f3efe0", "#e4f0e6", "#e3ecf7", "#f7e6e6", "#dcdcdc"]; const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function makeCards(set, n) {
  let state = set === "dev" ? 1201 : 77021; const next = (k) => ((state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff), Math.floor((state / 0x80000000) * k)); const pick = (a) => a[next(a.length)]; const num = (k) => Array.from({ length: k }, () => next(10)).join("");
  const person = () => `${pick(GIVEN[set])} ${pick(FAMILY[set])}`; const two = (k) => String(k).padStart(2, "0"); const date = (from, span) => { const d = [1 + next(28), 1 + next(12), from + next(span)]; const s = pick(["/", "-"]); return { text: `${two(d[0])}${s}${two(d[1])}${s}${d[2]}`, iso: `${d[2]}-${two(d[1])}-${two(d[0])}` }; };
  return Array.from({ length: n }, (_, i) => {
    const layout = ["rows", "stacked", "identity"][i % 3]; const upper = layout === "stacked" || next(3) === 0; const name = upper ? person().toUpperCase() : person(); const father = upper ? person().toUpperCase() : person(); const dob = date(1950, 54); const aadhaar = (() => { const d = `9999${num(7)}`; return d + verhoeffDigit(d); })(); const phone = `${6 + next(4)}${num(9)}`; const pan = `${pick(LETTERS)}${pick(LETTERS)}${pick(LETTERS)}P${pick(LETTERS)}${num(4)}${pick(LETTERS)}`; const spaced = `${aadhaar.slice(0, 4)} ${aadhaar.slice(4, 8)} ${aadhaar.slice(8)}`;
    const issued = date(2008, 14).text; const trap = pick([`Order No. ${6 + next(4)}${num(9)}`, `Enrolment No. ${num(4)}/${num(5)}`, `Ref ${num(12)}`, `Card 4111 1111 1111 1111`]); const mobile = pick([phone, `+91 ${phone.slice(0, 5)} ${phone.slice(5)}`]);
    const rows = layout === "rows" ? [["SAMPLE LICENCE", ""], ["Name", `: ${name}`], ["Father's Name", `: ${father}`], ["Date of Birth", `: ${dob.text}`], ["Issued on", `: ${issued}`], ["Mobile No.", `: ${mobile}`], ["PAN", `: ${pan}`], [trap, ""]]
      : layout === "stacked" ? [["SAMPLE TAX CARD", ""], [pan, ""], ["Name", null], [name, ""], ["Father's Name", null], [father, ""], ["Date of Birth", null], [dob.text, ""], [trap, ""]]
      : [["SAMPLE IDENTITY CARD", ""], [`Name: ${name}`, ""], [`DOB: ${dob.text}`, ""], ["Male", ""], [`Mobile: ${mobile}`, ""], [spaced, ""], [trap, ""]];
    const truth = { NAME: name, DOB: dob.iso, ...(layout !== "stacked" ? { PHONE: phone } : {}), ...(layout === "identity" ? { AADHAAR: aadhaar } : { PAN: pan }) };
    return { i, layout, rows, truth, others: { father, trap }, payment: trap.startsWith("Card 4111"), font: FONTS[Math.floor(i / 3) % 4], size: [15, 17, 20][next(3)], paper: pick(PAPER), pattern: next(2) === 1, noise: next(2) === 1 ? 10 : 0, tilt: i % 4 === 3 ? (next(2) ? 0.9 : -0.9) : 0, scale: pick([0.9, 1, 1.2]), quality: pick([0.6, 0.8, 0.95]) };
  });
}
/** Runs in the page: draws one card and shows it as a JPEG, as a scan would be. */
export const drawCard = async (c) => {
  const W = 560, H = 60 + c.rows.length * (c.size + 15); const k = new OffscreenCanvas(Math.round(W * c.scale), Math.round(H * c.scale)); const g = k.getContext("2d"); g.scale(c.scale, c.scale); g.fillStyle = c.paper; g.fillRect(0, 0, W, H);
  if (c.pattern) { g.strokeStyle = "rgba(0,80,120,0.14)"; for (let x = -H; x < W; x += 8) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); } }
  g.translate(W / 2, H / 2); g.rotate((c.tilt * Math.PI) / 180); g.translate(-W / 2, -H / 2); g.fillStyle = "#1c1c1c"; g.font = `${c.size}px "${c.font}"`; const col = c.size * 9.5; c.rows.forEach(([a, b], i) => { const y = 42 + i * (c.size + 15); g.fillText(a, 28, y); if (b) g.fillText(b, 28 + col, y); });
  if (c.noise) { const d = g.getImageData(0, 0, k.width, k.height); let s = c.i * 7919 + 1; for (let i = 0; i < d.data.length; i += 4) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; const n = ((s >> 12) % (2 * c.noise + 1)) - c.noise; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0); }
  const blob = await k.convertToBlob({ type: "image/jpeg", quality: c.quality }); const img = document.getElementById("card"); const url = await new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(r.result); r.readAsDataURL(blob); }); img.src = url; await img.decode(); await new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))); return [img.width, img.height];
};
