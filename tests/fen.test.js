"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const F = require("../js/fen.js");

function err(fen) {
  const r = F.validateFEN(fen);
  assert.equal(r.ok, false, "expected invalid: " + fen);
  return r.error;
}

test("accepts the start position and normalises it", () => {
  const r = F.validateFEN("  " + F.START_FEN + "  ");
  assert.equal(r.ok, true);
  assert.equal(r.position.fen, F.START_FEN);
  assert.equal(r.position.board[7][4], "K");
  assert.equal(r.position.board[0][3], "q");
});

test("accepts placement-only FEN and fills defaults", () => {
  const r = F.validateFEN("4k3/8/8/8/8/8/8/4K3");
  assert.equal(r.ok, true);
  assert.equal(r.position.fen, "4k3/8/8/8/8/8/8/4K3 w - - 0 1");
});

test("accepts real game positions", () => {
  for (const fen of [
    "rn1qkb1r/ppp2ppp/5n2/4p3/2B1P3/1Q6/PPP2PPP/RNB1K2R b KQkq - 3 7",
    "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17",
    "rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3"
  ]) assert.equal(F.validateFEN(fen).ok, true, fen);
});

test("explains structural errors", () => {
  assert.match(err(""), /empty/i);
  assert.match(err("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP"), /8 ranks.*7/);
  assert.match(err("rnbqkbnr/ppppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR"), /Rank 7.*9 squares/);
  assert.match(err("rnbqkbnr/ppp/8/8/8/8/PPPPPPPP/RNBQKBNR"), /Rank 7.*3 squares/);
  assert.match(err("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBXKBNR"), /invalid character "X"/);
  assert.match(err("rnbqkbnr/pppppppp/44/8/8/8/PPPPPPPP/RNBQKBNR"), /two digits/);
  assert.match(err("rnbqkbnr/pppppppp/9/8/8/8/PPPPPPPP/RNBQKBNR"), /digit "9"/);
  assert.match(err(F.START_FEN + " extra"), /at most 6/);
});

test("checks kings, pawns and side to move", () => {
  assert.match(err("8/8/8/8/8/8/8/4K3"), /Black has no king/);
  assert.match(err("4k3/8/8/8/8/8/8/8"), /White has no king/);
  assert.match(err("4k3/8/8/8/8/8/8/3KK3"), /2 white kings/);
  assert.match(err("4k2P/8/8/8/8/8/8/4K3"), /pawn on h8/);
  assert.match(err("4k3/8/8/8/8/8/8/p3K3"), /pawn on a1/);
  assert.match(err("4k3/8/8/8/8/8/8/4K3 x"), /side to move/);
});

test("checks castling and en passant fields", () => {
  assert.match(err("4k3/8/8/8/8/8/8/4K3 w KQ - 0 1"), /Castling right "K" requires/);
  assert.match(err(F.START_FEN.replace("KQkq", "KK")), /castling field/);
  assert.match(err(F.START_FEN.replace("KQkq -", "KQkq e4")), /en passant/);
  assert.match(err(F.START_FEN.replace("KQkq -", "KQkq e6")), /needs a black pawn/);
  assert.match(err(F.START_FEN.replace("w KQkq -", "w KQkq e3")), /6th rank/);
  assert.equal(F.validateFEN("4k3/8/8/8/8/8/8/4K3 w - - 0 1").ok, true);
  assert.equal(F.validateFEN("r3k2r/8/8/8/8/8/8/R3K2R w qkQK - 0 1").position.castling, "KQkq");
});

test("checks move counters", () => {
  assert.match(err(F.START_FEN.replace(" 0 1", " x 1")), /halfmove/);
  assert.match(err(F.START_FEN.replace(" 0 1", " 0 0")), /move number/);
});
