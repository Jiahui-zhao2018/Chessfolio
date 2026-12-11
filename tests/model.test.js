"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const M = require("../js/model.js");
const F = require("../js/fen.js");
const N = require("../js/notation.js");
const SAMPLE = require("../js/sample.js");

test("round-trips an article through the file format", () => {
  const a = M.createArticle({
    title: "Test",
    blocks: [
      M.createBlock("text", { style: "heading", text: "Intro" }),
      M.createBlock("text", { text: "Some **bold** and *italic* text." }),
      M.createBlock("moves", { text: "1.e4 e5" }),
      M.createBlock("diagram", { fen: F.START_FEN, orientation: "black", arrows: [{ from: "e2", to: "e4", color: "red" }], caption: "Hi", size: 80, showTurn: false })
    ]
  });
  a.settings.boardStyle = "hatched";
  const back = M.deserialize(M.serialize(a));
  assert.deepEqual(back, M.normalizeArticle(a));
  assert.equal(back.blocks[3].orientation, "black");
  assert.deepEqual(back.blocks[3].arrows, [{ from: "e2", to: "e4", color: "red" }]);
  assert.equal(back.blocks[1].text, "Some **bold** and *italic* text.");
  assert.equal(back.settings.boardStyle, "hatched");
  assert.deepEqual(back.blocks.map(b => b.type), ["text", "text", "moves", "diagram"]);
});

test("rejects files that are not articles", () => {
  assert.throws(() => M.deserialize("not json"), /not valid JSON/);
  assert.throws(() => M.deserialize('{"a":1}'), /not a Chessfolio article/);
  assert.throws(() => M.deserialize('{"format":"chessfolio-article","version":99}'), /newer version/);
});

test("drops malformed blocks and arrows, fixes duplicate ids", () => {
  const a = M.normalizeArticle({
    blocks: [
      { id: "x", type: "text", text: "a" },
      { id: "x", type: "text", text: "b" },
      { type: "video" },
      { type: "diagram", fen: "bad", arrows: [{ from: "e2", to: "z9" }, { from: "a1", to: "a1" }, { from: "a1", to: "h8" }] }
    ]
  });
  assert.equal(a.blocks.length, 3);
  assert.notEqual(a.blocks[0].id, a.blocks[1].id);
  assert.equal(a.blocks[2].fen, "bad", "invalid FEN is kept so it can be fixed");
  assert.deepEqual(a.blocks[2].arrows, [{ from: "a1", to: "h8", color: "black" }]);
});

test("sample article is valid", () => {
  const a = M.deserialize(JSON.stringify(SAMPLE));
  assert.ok(a.blocks.length > 10);
  for (const b of a.blocks) {
    if (b.type === "diagram") assert.equal(F.validateFEN(b.fen).ok, true, b.fen);
    if (b.type === "moves") assert.deepEqual(N.movetextToWords(b.text).warnings, [], b.text);
  }
});
