"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const N = require("../js/notation.js");

const words = (text, opts) => N.runsToWords(N.parseInline(text, opts));

test("parses bold and italic markup", () => {
  const runs = N.parseInline("a **bold** and *italic* ***both***");
  assert.deepEqual(runs.filter(r => r.b).map(r => r.text), ["bold", "both"]);
  assert.deepEqual(runs.filter(r => r.i).map(r => r.text), ["italic", "both"]);
  assert.equal(N.parseInline("2 \\* 3")[0].text, "2 * 3");
});

test("turns piece letters in moves into figurines", () => {
  const w = words("After 12.Nf3 Qxd7+ and e8=Q the King moved; Rae1 too.");
  const figs = w.flat().filter(r => r.fig).map(r => r.fig);
  assert.deepEqual(figs, ["wN", "wQ", "wQ", "wR"]);
  // Ordinary words are left alone.
  assert.equal(words("Kasparov Botvinnik Nimzowitsch").flat().some(r => r.fig), false);
  // Figurines can be switched off.
  assert.equal(words("12.Nf3", { figurines: false }).flat().some(r => r.fig), false);
});

test("turns unicode piece symbols into figurines", () => {
  const figs = words("♘ and ♛").flat().filter(r => r.fig).map(r => r.fig);
  assert.deepEqual(figs, ["wN", "bQ"]);
});

test("splits text blocks into paragraphs per line", () => {
  const paras = N.textToParagraphs("First line.\n\nSecond **bold** line.");
  assert.equal(paras.length, 2);
  assert.equal(N.wordsToText(paras[1]), "Second bold line.");
});

test("formats movetext like a book", () => {
  const res = N.movetextToWords("1.e4 e5 2.Nf3 {A comment.} Nc6 (2...d6 3.d4) 3.Bb5 a6 $1 +- 1-0", { figurines: false });
  assert.deepEqual(res.warnings, []);
  assert.equal(N.wordsToText(res.words), "1.e4 e5 2.Nf3 A comment. 2…Nc6 (2…d6 3.d4) 3.Bb5 a6 ! +− 1-0");
  const mainMove = res.words[0];
  assert.equal(mainMove.every(r => r.b), true, "main line is bold");
  const variationMove = res.words.find(w => N.wordsToText([w]) === "(2…d6");
  assert.equal(variationMove.some(r => r.b), false, "variations are not bold");
});

test("variation numbering follows the replaced move", () => {
  const res = N.movetextToWords("1.e4 e5 2.Nf3 (2.f4 exf4) 2...Nc6", { figurines: false });
  assert.equal(N.wordsToText(res.words), "1.e4 e5 2.Nf3 (2.f4 exf4) 2…Nc6");
  const nested = N.movetextToWords("1.e4 c5 (1...e5 2.Nf3 (2.Bc4)) 2.Nf3", { figurines: false });
  assert.equal(N.wordsToText(nested.words), "1.e4 c5 (1…e5 2.Nf3 [2.Bc4]) 2.Nf3");
});

test("handles castling with zeros and glued annotations", () => {
  const res = N.movetextToWords("12.0-0-0 Rd8 13.Rxd7! Rxd7 ?!", { figurines: false });
  assert.deepEqual(res.warnings, []);
  assert.equal(N.wordsToText(res.words), "12.O-O-O Rd8 13.Rxd7! Rxd7?!");
});

test("figurines in movetext", () => {
  const res = N.movetextToWords("1.Nf3 Nf6 2.e8=Q");
  assert.deepEqual(res.words.flat().filter(r => r.fig).map(r => r.fig), ["wN", "wN", "wQ"]);
});

test("warns about problems but keeps the text", () => {
  const res = N.movetextToWords("1.e4 hello (1.d4 {unclosed");
  assert.equal(res.warnings.length, 3);
  assert.match(N.wordsToText(res.words), /hello/);
});

test("escapes HTML", () => {
  assert.equal(N.inlineToHTML("<script>"), "&lt;script&gt;");
  assert.match(N.inlineToHTML("**x**"), /<b>x<\/b>/);
  assert.match(N.inlineToHTML("Nf3"), /<use href="#piece-wN"\/>/);
});

test("uses typographic quotes", () => {
  assert.equal(N.wordsToText(words("Morphy's \"Opera\" game ('sic')")), "Morphy’s “Opera” game (‘sic’)");
});
