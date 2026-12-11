/*
 * Chess diagram rendering as SVG.
 * Works in the browser (window.ChessBoard) and in Node (module.exports).
 *
 * Coordinate system: each square is 100 units. The board occupies
 * [MARGIN_L, MARGIN_T] .. [MARGIN_L + 800, MARGIN_T + 800].
 */
(function (root) {
  "use strict";

  var FILES = "abcdefgh";
  var SQ = 100;
  var MARGIN_L = 46, MARGIN_T = 14, MARGIN_R = 46, MARGIN_B = 56;
  var WIDTH = MARGIN_L + 8 * SQ + MARGIN_R;
  var HEIGHT = MARGIN_T + 8 * SQ + MARGIN_B;

  var ARROW_COLORS = {
    black: { fill: "#1a1a1a", label: "Black" },
    gray: { fill: "#7a7a7a", label: "Grey" },
    red: { fill: "#c0262d", label: "Red" },
    blue: { fill: "#1f5fbf", label: "Blue" },
    green: { fill: "#1d7f3a", label: "Green" }
  };

  var STYLES = {
    // Light grey dark squares print well on any printer and keep pieces readable.
    gray: { light: "#ffffff", dark: "#bdbdbd" },
    // Classic book look: diagonally hatched dark squares.
    hatched: { light: "#ffffff", dark: "url(#cf-hatch)" },
    // Slightly warmer screen-friendly look (still fine in greyscale).
    wood: { light: "#f3e6cc", dark: "#c9a77c" }
  };

  /** Top-left corner (in SVG units) of a square for the given orientation. */
  function squareXY(square, orientation) {
    var f = FILES.indexOf(square[0]);
    var r = Number(square[1]) - 1;
    var col = orientation === "black" ? 7 - f : f;
    var row = orientation === "black" ? r : 7 - r;
    return { x: MARGIN_L + col * SQ, y: MARGIN_T + row * SQ };
  }

  function squareCenter(square, orientation) {
    var p = squareXY(square, orientation);
    return { x: p.x + SQ / 2, y: p.y + SQ / 2 };
  }

  /** SVG polygon points for an arrow from one square to another. */
  function arrowPolygon(from, to, orientation) {
    var a = squareCenter(from, orientation), b = squareCenter(to, orientation);
    var dx = b.x - a.x, dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy);
    if (len === 0) return null;
    var ux = dx / len, uy = dy / len;      // direction
    var px = -uy, py = ux;                 // perpendicular
    var start = 22;                        // start a little away from the centre
    var shaft = 9, headW = 26, headL = 40, tipInset = 12;
    var sx = a.x + ux * start, sy = a.y + uy * start;
    var tx = b.x - ux * tipInset, ty = b.y - uy * tipInset;   // tip
    var hx = tx - ux * headL, hy = ty - uy * headL;           // base of head
    function pt(x, y) { return x.toFixed(1) + "," + y.toFixed(1); }
    return [
      pt(sx + px * shaft, sy + py * shaft),
      pt(hx + px * shaft, hy + py * shaft),
      pt(hx + px * headW, hy + py * headW),
      pt(tx, ty),
      pt(hx - px * headW, hy - py * headW),
      pt(hx - px * shaft, hy - py * shaft),
      pt(sx - px * shaft, sy - py * shaft)
    ].join(" ");
  }

  function pieceDefs(pieceSvg) {
    var out = "";
    Object.keys(pieceSvg).forEach(function (code) {
      out += '<symbol id="piece-' + code + '" viewBox="0 0 45 45">' + pieceSvg[code] + "</symbol>";
    });
    return out;
  }

  /** The hidden SVG sprite with piece symbols and patterns, inserted once per document. */
  function spriteSVG(pieceSvg) {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true"><defs>' +
      pieceDefs(pieceSvg) +
      '<pattern id="cf-hatch" patternUnits="userSpaceOnUse" width="11" height="11" patternTransform="rotate(45)">' +
      '<rect width="11" height="11" fill="#fff"/><rect width="3.4" height="11" fill="#6a6a6a"/></pattern>' +
      "</defs></svg>";
  }

  /**
   * Render a diagram as an SVG string.
   * pos: parsed position from ChessFEN.parseFEN
   * opts: { orientation: "white"|"black", arrows: [{from,to,color}], style,
   *         coordinates: bool, showTurn: bool, selected: square, interactive: bool }
   * Pieces are drawn with <use href="#piece-XX">, so the page must contain spriteSVG().
   */
  function renderBoardSVG(pos, opts) {
    opts = opts || {};
    var orientation = opts.orientation === "black" ? "black" : "white";
    var style = STYLES[opts.style] || STYLES.gray;
    var coords = opts.coordinates !== false;
    var parts = [];
    parts.push('<svg xmlns="http://www.w3.org/2000/svg" class="board-svg" viewBox="0 0 ' + WIDTH + " " + HEIGHT +
      '" role="img" aria-label="Chess diagram">');

    // Squares
    parts.push('<g class="squares">');
    for (var r = 0; r < 8; r++) {
      for (var f = 0; f < 8; f++) {
        var sq = FILES[f] + (r + 1);
        var p = squareXY(sq, orientation);
        var dark = (f + r) % 2 === 0;
        parts.push('<rect x="' + p.x + '" y="' + p.y + '" width="' + SQ + '" height="' + SQ + '" fill="' +
          (dark ? style.dark : style.light) + '"/>');
      }
    }
    parts.push("</g>");

    // Selected square (editor only)
    if (opts.selected && /^[a-h][1-8]$/.test(opts.selected)) {
      var s = squareXY(opts.selected, orientation);
      parts.push('<rect class="sel" x="' + (s.x + 5) + '" y="' + (s.y + 5) + '" width="' + (SQ - 10) + '" height="' + (SQ - 10) +
        '" fill="none" stroke="#c0262d" stroke-width="10"/>');
    }

    // Pieces
    parts.push('<g class="pieces">');
    for (var row = 0; row < 8; row++) {
      for (var col = 0; col < 8; col++) {
        var piece = pos.board[row][col];
        if (!piece) continue;
        var code = (piece === piece.toUpperCase() ? "w" : "b") + piece.toUpperCase();
        var at = squareXY(FILES[col] + (8 - row), orientation);
        parts.push('<use href="#piece-' + code + '" x="' + (at.x + 2) + '" y="' + (at.y + 2) + '" width="' + (SQ - 4) +
          '" height="' + (SQ - 4) + '"/>');
      }
    }
    parts.push("</g>");

    // Arrows (drawn above pieces, with a white edge so they stay visible on dark pieces)
    var arrows = opts.arrows || [];
    if (arrows.length) {
      parts.push('<g class="arrows">');
      arrows.forEach(function (ar) {
        var pts = arrowPolygon(ar.from, ar.to, orientation);
        if (!pts) return;
        var c = (ARROW_COLORS[ar.color] || ARROW_COLORS.black).fill;
        parts.push('<polygon points="' + pts + '" fill="' + c + '" fill-opacity="0.88" stroke="#fff" stroke-width="4" stroke-linejoin="round" paint-order="stroke"/>');
      });
      parts.push("</g>");
    }

    // Frame
    parts.push('<rect x="' + MARGIN_L + '" y="' + MARGIN_T + '" width="' + 8 * SQ + '" height="' + 8 * SQ +
      '" fill="none" stroke="#000" stroke-width="6"/>');

    // Coordinates
    if (coords) {
      parts.push('<g class="coords" font-family="EB Garamond, Georgia, serif" font-size="40" fill="#000" text-anchor="middle">');
      for (var i = 0; i < 8; i++) {
        var file = orientation === "black" ? FILES[7 - i] : FILES[i];
        var rank = orientation === "black" ? i + 1 : 8 - i;
        parts.push('<text x="' + (MARGIN_L + i * SQ + SQ / 2) + '" y="' + (MARGIN_T + 8 * SQ + 42) + '">' + file + "</text>");
        parts.push('<text x="' + (MARGIN_L / 2 - 2) + '" y="' + (MARGIN_T + i * SQ + SQ / 2 + 13) + '">' + rank + "</text>");
      }
      parts.push("</g>");
    }

    // Side to move marker: a small square next to the side that moves.
    if (opts.showTurn !== false) {
      var whiteAtBottom = orientation === "white";
      var turnBottom = (pos.turn === "w") === whiteAtBottom;
      var my = turnBottom ? MARGIN_T + 8 * SQ - 30 : MARGIN_T + 4;
      var mx = MARGIN_L + 8 * SQ + 12;
      parts.push('<rect class="turn" x="' + mx + '" y="' + my + '" width="26" height="26" fill="' +
        (pos.turn === "w" ? "#fff" : "#000") + '" stroke="#000" stroke-width="4"/>');
    }

    // Click targets (editor only)
    if (opts.interactive) {
      parts.push('<g class="hit">');
      for (var rr = 0; rr < 8; rr++) {
        for (var ff = 0; ff < 8; ff++) {
          var name = FILES[ff] + (rr + 1);
          var q = squareXY(name, orientation);
          parts.push('<rect data-square="' + name + '" x="' + q.x + '" y="' + q.y + '" width="' + SQ + '" height="' + SQ +
            '" fill="transparent"><title>' + name + "</title></rect>");
        }
      }
      parts.push("</g>");
    }

    parts.push("</svg>");
    return parts.join("");
  }

  var api = {
    ARROW_COLORS: ARROW_COLORS,
    STYLES: STYLES,
    WIDTH: WIDTH,
    HEIGHT: HEIGHT,
    squareXY: squareXY,
    arrowPolygon: arrowPolygon,
    spriteSVG: spriteSVG,
    renderBoardSVG: renderBoardSVG
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ChessBoard = api;
})(this);
