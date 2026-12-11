/*
 * FEN parsing and validation.
 * Works in the browser (window.ChessFEN) and in Node (module.exports).
 */
(function (root) {
  "use strict";

  var FILES = "abcdefgh";
  var START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
  var PIECE_NAMES = {
    K: "white king", Q: "white queen", R: "white rook", B: "white bishop", N: "white knight", P: "white pawn",
    k: "black king", q: "black queen", r: "black rook", b: "black bishop", n: "black knight", p: "black pawn"
  };

  function fail(message) {
    var e = new Error(message);
    e.isFenError = true;
    throw e;
  }

  function squareName(fileIdx, rankIdx) {
    // rankIdx 0 = rank 8 (FEN order)
    return FILES[fileIdx] + String(8 - rankIdx);
  }

  /**
   * Parse a FEN string. Only the piece-placement field is required; missing
   * fields get sensible defaults ("w - - 0 1").
   * Returns { board: 8x8 array (board[0] = rank 8, [0][0] = a8), turn, castling,
   *           enPassant, halfmove, fullmove, fen (normalised) }.
   * Throws an Error with a human-readable message when the FEN is invalid.
   */
  function parseFEN(input) {
    if (typeof input !== "string") fail("Please paste a FEN string.");
    var text = input.trim().replace(/\s+/g, " ");
    if (!text) fail("The FEN is empty. Paste a position such as: " + START_FEN);

    var fields = text.split(" ");
    if (fields.length > 6) {
      fail("A FEN has at most 6 space-separated fields, but this one has " + fields.length +
        ". Check for extra text before or after the FEN.");
    }

    var placement = fields[0];
    var ranks = placement.split("/");
    if (ranks.length !== 8) {
      fail("The piece placement must have 8 ranks separated by \"/\", but " + ranks.length +
        (ranks.length === 1 ? " was" : " were") + " found.");
    }

    var board = [];
    var counts = {};
    for (var r = 0; r < 8; r++) {
      var rankText = ranks[r];
      var rankNumber = 8 - r;
      var row = [];
      if (rankText === "") fail("Rank " + rankNumber + " is empty. Use \"8\" for an empty rank.");
      var prevDigit = false;
      for (var i = 0; i < rankText.length; i++) {
        var ch = rankText[i];
        if (/[1-8]/.test(ch)) {
          if (prevDigit) {
            fail("Rank " + rankNumber + " (\"" + rankText + "\") has two digits in a row. Combine them, e.g. write \"8\" instead of \"44\".");
          }
          prevDigit = true;
          for (var k = 0; k < Number(ch); k++) row.push(null);
        } else if (/[KQRBNPkqrbnp]/.test(ch)) {
          prevDigit = false;
          row.push(ch);
          counts[ch] = (counts[ch] || 0) + 1;
        } else if (ch === "0" || ch === "9") {
          fail("Rank " + rankNumber + " (\"" + rankText + "\") contains the digit \"" + ch + "\". Empty squares are counted with 1–8.");
        } else {
          fail("Rank " + rankNumber + " (\"" + rankText + "\") contains the invalid character \"" + ch +
            "\". Use K Q R B N P for White, k q r b n p for Black and digits 1–8 for empty squares.");
        }
        if (row.length > 8) break;
      }
      if (row.length !== 8) {
        fail("Rank " + rankNumber + " (\"" + rankText + "\") describes " + row.length +
          " squares; every rank must describe exactly 8.");
      }
      board.push(row);
    }

    if ((counts.K || 0) !== 1) {
      fail((counts.K ? "There are " + counts.K + " white kings" : "White has no king") + ". Each side needs exactly one king (K for White).");
    }
    if ((counts.k || 0) !== 1) {
      fail((counts.k ? "There are " + counts.k + " black kings" : "Black has no king") + ". Each side needs exactly one king (k for Black).");
    }
    if ((counts.P || 0) > 8) fail("White has " + counts.P + " pawns; the maximum is 8.");
    if ((counts.p || 0) > 8) fail("Black has " + counts.p + " pawns; the maximum is 8.");
    for (var f = 0; f < 8; f++) {
      if (board[0][f] === "P" || board[0][f] === "p" || board[7][f] === "P" || board[7][f] === "p") {
        var rankIdx = (board[0][f] === "P" || board[0][f] === "p") ? 0 : 7;
        fail("There is a pawn on " + squareName(f, rankIdx) + ". Pawns cannot stand on the first or eighth rank.");
      }
    }

    var turn = fields[1] || "w";
    if (turn !== "w" && turn !== "b") {
      fail("The side to move must be \"w\" or \"b\", but it is \"" + turn + "\".");
    }

    var castling = fields[2] || "-";
    if (castling !== "-") {
      if (!/^[KQkq]{1,4}$/.test(castling) || new Set(castling.split("")).size !== castling.length) {
        fail("The castling field \"" + castling + "\" is invalid. Use \"-\" or a combination of K, Q, k, q (each at most once).");
      }
      var castleChecks = {
        K: ["K", 7, 4, "R", 7, 7, "White king on e1 and rook on h1"],
        Q: ["K", 7, 4, "R", 7, 0, "White king on e1 and rook on a1"],
        k: ["k", 0, 4, "r", 0, 7, "Black king on e8 and rook on h8"],
        q: ["k", 0, 4, "r", 0, 0, "Black king on e8 and rook on a8"]
      };
      castling.split("").forEach(function (c) {
        var ck = castleChecks[c];
        if (board[ck[1]][ck[2]] !== ck[0] || board[ck[4]][ck[5]] !== ck[3]) {
          fail("Castling right \"" + c + "\" requires the " + ck[6] + ". Remove it from the castling field or fix the position.");
        }
      });
      // Normalise order to KQkq
      castling = "KQkq".split("").filter(function (c) { return castling.indexOf(c) >= 0; }).join("");
    }

    var enPassant = fields[3] || "-";
    if (enPassant !== "-") {
      if (!/^[a-h][36]$/.test(enPassant)) {
        fail("The en passant field \"" + enPassant + "\" is invalid. Use \"-\" or a square on the 3rd or 6th rank, e.g. \"e3\".");
      }
      var epRank = enPassant[1];
      if (turn === "w" && epRank !== "6") fail("With White to move, the en passant square must be on the 6th rank (it is " + enPassant + ").");
      if (turn === "b" && epRank !== "3") fail("With Black to move, the en passant square must be on the 3rd rank (it is " + enPassant + ").");
      var epFile = FILES.indexOf(enPassant[0]);
      var pawnRow = turn === "w" ? 3 : 4; // rank 5 or rank 4
      var expectedPawn = turn === "w" ? "p" : "P";
      if (board[pawnRow][epFile] !== expectedPawn) {
        fail("En passant square " + enPassant + " needs a " + (turn === "w" ? "black" : "white") +
          " pawn that has just moved two squares to " + squareName(epFile, pawnRow) + ".");
      }
    }

    var halfmove = fields[4] === undefined ? 0 : fields[4];
    if (!/^\d+$/.test(String(halfmove))) fail("The halfmove clock must be a whole number (it is \"" + halfmove + "\").");
    var fullmove = fields[5] === undefined ? 1 : fields[5];
    if (!/^\d+$/.test(String(fullmove)) || Number(fullmove) < 1) {
      fail("The move number must be a whole number of at least 1 (it is \"" + fullmove + "\").");
    }

    var result = {
      board: board,
      turn: turn,
      castling: castling,
      enPassant: enPassant,
      halfmove: Number(halfmove),
      fullmove: Number(fullmove)
    };
    result.fen = toFEN(result);
    return result;
  }

  function toFEN(pos) {
    var rows = pos.board.map(function (row) {
      var s = "", empty = 0;
      row.forEach(function (p) {
        if (!p) { empty++; return; }
        if (empty) { s += empty; empty = 0; }
        s += p;
      });
      if (empty) s += empty;
      return s;
    });
    return [rows.join("/"), pos.turn, pos.castling, pos.enPassant, pos.halfmove, pos.fullmove].join(" ");
  }

  /** Returns { ok: true, position } or { ok: false, error } — never throws. */
  function validateFEN(input) {
    try {
      return { ok: true, position: parseFEN(input) };
    } catch (e) {
      if (!e.isFenError) throw e;
      return { ok: false, error: e.message };
    }
  }

  function isSquare(s) {
    return typeof s === "string" && /^[a-h][1-8]$/.test(s);
  }

  var api = {
    START_FEN: START_FEN,
    PIECE_NAMES: PIECE_NAMES,
    parseFEN: parseFEN,
    validateFEN: validateFEN,
    toFEN: toFEN,
    isSquare: isSquare
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ChessFEN = api;
})(this);
