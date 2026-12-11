"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const B = require("../js/board.js");
const F = require("../js/fen.js");
const PIECES = require("../js/pieces.js");

test("places squares according to orientation", () => {
  assert.deepEqual(B.squareXY("a1", "white"), B.squareXY("h8", "black"));
  assert.ok(B.squareXY("a1", "white").y > B.squareXY("a8", "white").y);
  assert.ok(B.squareXY("a1", "black").y < B.squareXY("a8", "black").y);
});

test("renders pieces, coordinates and arrows", () => {
  const pos = F.parseFEN(F.START_FEN);
  const svg = B.renderBoardSVG(pos, { arrows: [{ from: "e2", to: "e4" }, { from: "g1", to: "f3", color: "red" }] });
  assert.equal((svg.match(/<use /g) || []).length, 32);
  assert.equal((svg.match(/<polygon /g) || []).length, 2);
  assert.match(svg, />a<\/text>/);
  assert.match(svg, />8<\/text>/);
  const noCoords = B.renderBoardSVG(pos, { coordinates: false });
  assert.doesNotMatch(noCoords, /<text/);
});

test("file labels follow orientation", () => {
  const pos = F.parseFEN(F.START_FEN);
  const labels = svg => [...svg.matchAll(/<text[^>]*>([a-h])<\/text>/g)].map(m => m[1]).join("");
  assert.equal(labels(B.renderBoardSVG(pos, { orientation: "white" })), "abcdefgh");
  assert.equal(labels(B.renderBoardSVG(pos, { orientation: "black" })), "hgfedcba");
});

test("interactive boards expose clickable squares", () => {
  const svg = B.renderBoardSVG(F.parseFEN(F.START_FEN), { interactive: true, selected: "e2" });
  assert.equal((svg.match(/data-square="/g) || []).length, 64);
  assert.match(svg, /class="sel"/);
});

test("sprite contains all twelve pieces", () => {
  const sprite = B.spriteSVG(PIECES);
  for (const c of ["w", "b"]) for (const p of "KQRBNP") assert.match(sprite, new RegExp('id="piece-' + c + p + '"'));
});
