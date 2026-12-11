/*
 * Inline text markup, figurine notation and movetext parsing.
 *
 * Everything is converted to a list of "words". A word is an array of runs:
 *   { text: "Nf3", b: true, i: false }      — styled text
 *   { fig: "wN", b: false, i: false }        — a piece figurine
 * The layout engine flows words into columns and can break a paragraph
 * between any two words.
 *
 * Works in the browser (window.ChessNotation) and in Node (module.exports).
 */
(function (root) {
  "use strict";

  var UNICODE_PIECES = {
    "♔": "wK", "♕": "wQ", "♖": "wR", "♗": "wB", "♘": "wN", "♙": "wP",
    "♚": "bK", "♛": "bQ", "♜": "bR", "♝": "bB", "♞": "bN", "♟": "bP"
  };

  // Standard Numeric Annotation Glyphs (subset) → printed symbol.
  var NAGS = {
    1: "!", 2: "?", 3: "!!", 4: "??", 5: "!?", 6: "?!", 7: "□", 10: "=", 11: "=", 13: "∞",
    14: "⩲", 15: "⩱", 16: "±", 17: "∓", 18: "+−", 19: "−+",
    22: "⨀", 23: "⨀", 32: "⟳", 33: "⟳", 36: "→", 37: "→",
    40: "↑", 41: "↑", 132: "⇆", 133: "⇆", 140: "∆", 146: "N"
  };

  // ASCII evaluation shorthands accepted in movetext.
  var EVAL_ASCII = {
    "+=": "⩲", "=+": "⩱", "+/=": "⩲", "=/+": "⩱",
    "+/-": "±", "-/+": "∓", "+-": "+−", "-+": "−+",
    "=": "=", "~": "∞", "inf": "∞", "=/~": "=/∞", "N": "N", "TN": "N",
    "±": "±", "∓": "∓", "⩲": "⩲", "⩱": "⩱", "∞": "∞",
    "+−": "+−", "−+": "−+"
  };

  var SAN_RE = /^(?:O-O(?:-O)?|0-0(?:-0)?|[KQRBN][a-h]?[1-8]?x?[a-h][1-8]|[a-h](?:x[a-h])?[1-8](?:=?[QRBN])?)[+#]?(?:!!|\?\?|!\?|\?!|!|\?)?$/;
  var MOVE_NUMBER_RE = /^(\d+)(\.{1,3}|…)$/;
  var RESULT_RE = /^(1-0|0-1|1\/2-1\/2|½-½|\*)$/;

  /* ---------- inline markup: **bold**, *italic*, \escapes ---------- */

  /**
   * Parse one paragraph of inline markup into runs.
   * Supports **bold**, *italic*, ***both***, and backslash escapes (\*).
   * Unicode chess symbols (♔…♟) become figurines; if `figurines` is true,
   * piece letters in algebraic moves (Nf3, Qxd7+, e8=Q) become figurines too.
   */
  function parseInline(text, options) {
    var figurines = !options || options.figurines !== false;
    var runs = [];
    var b = false, it = false, buf = "";
    function flush() {
      if (buf) { pushText(runs, smartQuotes(buf, runs), b, it, figurines); buf = ""; }
    }
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (ch === "\\" && i + 1 < text.length && /[*\\]/.test(text[i + 1])) {
        buf += text[i + 1];
        i++;
      } else if (ch === "*" && text[i + 1] === "*") {
        flush();
        b = !b;
        i++;
      } else if (ch === "*") {
        flush();
        it = !it;
      } else {
        buf += ch;
      }
    }
    flush();
    return runs;
  }

  // Typographic quotes: 'x' → ‘x’, "x" → “x”, it's → it’s.
  function smartQuotes(text, previousRuns) {
    var prev = previousRuns.length ? (previousRuns[previousRuns.length - 1].text || "x").slice(-1) : "";
    return text.replace(/["']/g, function (q, idx) {
      var before = idx > 0 ? text[idx - 1] : prev;
      var opening = !before || /[\s(\[{\u2014\u2013-]/.test(before);
      if (q === "'") return opening ? "\u2018" : "\u2019";
      return opening ? "\u201C" : "\u201D";
    });
  }

  // Split text into text runs and figurine runs.
  function pushText(runs, text, b, it, figurines) {
    var pattern = figurines
      ? /([♔-♟])|(^|[^A-Za-z0-9])([KQRBN])(?=[a-h]?[1-8]?x?[a-h][1-8])|(=)([QRBN])(?![A-Za-z])/g
      : /([♔-♟])/g;
    var last = 0, m;
    while ((m = pattern.exec(text))) {
      var start = m.index, before = "", figCode;
      if (m[1]) {
        figCode = UNICODE_PIECES[m[1]];
      } else if (m[3]) {
        before = m[2];
        figCode = "w" + m[3];
      } else {
        before = "=";
        figCode = "w" + m[5];
      }
      var textPart = text.slice(last, start) + before;
      if (textPart) runs.push({ text: textPart, b: b, i: it });
      runs.push({ fig: figCode, b: b, i: it });
      last = pattern.lastIndex;
    }
    if (last < text.length) runs.push({ text: text.slice(last), b: b, i: it });
  }

  /** Split a run list into words at whitespace. */
  function runsToWords(runs) {
    var words = [], current = [];
    runs.forEach(function (run) {
      if (run.fig) { current.push(run); return; }
      var parts = run.text.split(/(\s+)/);
      parts.forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          if (current.length) { words.push(current); current = []; }
        } else {
          current.push({ text: part, b: run.b, i: run.i });
        }
      });
    });
    if (current.length) words.push(current);
    return words;
  }

  /** Text block content → array of paragraphs, each an array of words. */
  function textToParagraphs(text, options) {
    return String(text || "")
      .split(/\r?\n/)
      .map(function (line) { return runsToWords(parseInline(line, options)); })
      .filter(function (words) { return words.length > 0; });
  }

  /* ---------- movetext ---------- */

  /**
   * Tokenise PGN-style movetext:
   *   1.e4 e5 2.Nf3 {A comment.} 2...Nc6 (2...d6 3.d4) 3.Bb5 a6!? $1 +=
   */
  function tokenizeMovetext(text) {
    var tokens = [];
    var s = String(text || "");
    var i = 0;
    while (i < s.length) {
      var ch = s[i];
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === "{") {
        var end = s.indexOf("}", i + 1);
        if (end < 0) {
          tokens.push({ type: "comment", text: s.slice(i + 1), unclosed: true });
          break;
        }
        tokens.push({ type: "comment", text: s.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
      if (ch === "(" || ch === ")") {
        tokens.push({ type: ch === "(" ? "open" : "close" });
        i++;
        continue;
      }
      var j = i;
      while (j < s.length && !/[\s{}()]/.test(s[j])) j++;
      var word = s.slice(i, j);
      i = j;
      classifyWord(word, tokens);
    }
    return tokens;
  }

  function classifyWord(word, tokens) {
    var m;
    if (RESULT_RE.test(word)) { tokens.push({ type: "result", text: word === "1/2-1/2" ? "½-½" : word }); return; }
    if ((m = MOVE_NUMBER_RE.exec(word))) {
      tokens.push({ type: "number", number: Number(m[1]), black: m[2] !== "." });
      return;
    }
    // Move number glued to a move: "12.Nf3" or "12...Nc6"
    if ((m = /^(\d+)(\.{1,3}|…)(.+)$/.exec(word))) {
      tokens.push({ type: "number", number: Number(m[1]), black: m[2] !== "." });
      classifyWord(m[3], tokens);
      return;
    }
    if (/^\$\d+$/.test(word)) {
      var nag = NAGS[Number(word.slice(1))];
      tokens.push(nag ? { type: "eval", text: nag } : { type: "unknown", text: word });
      return;
    }
    if (Object.prototype.hasOwnProperty.call(EVAL_ASCII, word)) {
      tokens.push({ type: "eval", text: EVAL_ASCII[word] });
      return;
    }
    if (/^(!!|\?\?|!\?|\?!|!|\?)$/.test(word)) {
      tokens.push({ type: "eval", text: word, attach: true });
      return;
    }
    var san = word.replace(/^0-0-0/, "O-O-O").replace(/^0-0/, "O-O");
    if (SAN_RE.test(san)) {
      tokens.push({ type: "move", san: san });
      return;
    }
    tokens.push({ type: "unknown", text: word });
  }

  /**
   * Convert movetext to words for layout, book style:
   * main-line moves in bold, comments in roman type, variations in brackets.
   * Move numbers are regenerated, and "12..." is inserted before a black move
   * that follows a comment or variation.
   * Returns { words, warnings }.
   */
  function movetextToWords(text, options) {
    var figurines = !options || options.figurines !== false;
    var boldMain = !options || options.boldMainLine !== false;
    var tokens = tokenizeMovetext(text);
    var warnings = [];
    var words = [];
    var depth = 0;
    var ply = 0;              // half-moves played before the next move
    var lastMovePly = null;   // ply index of the most recent move at this level
    var needNumber = true;
    var stack = [];
    var pendingOpen = 0;      // "(" to prefix to the next word

    function prefixOpen(word) {
      if (pendingOpen) {
        word.unshift({ text: new Array(pendingOpen + 1).join(depth > 1 ? "[" : "("), b: false, i: false });
        pendingOpen = 0;
      }
      return word;
    }
    function pushWord(word) { words.push(prefixOpen(word)); }
    function appendToLast(runs) {
      if (!words.length || pendingOpen) { pushWord(runs); return; }
      Array.prototype.push.apply(words[words.length - 1], runs);
    }

    tokens.forEach(function (tok) {
      var bold = boldMain && depth === 0;
      switch (tok.type) {
        case "number":
          ply = (tok.number - 1) * 2 + (tok.black ? 1 : 0);
          needNumber = true;
          break;
        case "move": {
          var runs = [];
          var white = ply % 2 === 0;
          var num = Math.floor(ply / 2) + 1;
          if (white) runs.push({ text: num + ".", b: bold, i: false });
          else if (needNumber) runs.push({ text: num + "…", b: bold, i: false });
          var sanRuns = [];
          pushText(sanRuns, tok.san, bold, false, figurines);
          // Unicode symbols in SAN are already handled; avoid double conversion of "=Q"
          runs = runs.concat(sanRuns);
          pushWord(mergeRuns(runs));
          lastMovePly = ply;
          ply++;
          needNumber = false;
          break;
        }
        case "eval":
          if (tok.attach) appendToLast([{ text: tok.text, b: bold, i: false }]);
          else pushWord([{ text: tok.text, b: false, i: false }]);
          break;
        case "comment": {
          if (tok.unclosed) warnings.push("A comment starting with \"{\" is never closed with \"}\".");
          var cw = runsToWords(parseInline(tok.text.trim(), { figurines: figurines }));
          cw.forEach(function (w) { pushWord(w); });
          needNumber = true;
          break;
        }
        case "open":
          stack.push({ ply: ply, lastMovePly: lastMovePly });
          depth++;
          if (lastMovePly !== null) ply = lastMovePly;
          pendingOpen++;
          needNumber = true;
          break;
        case "close":
          if (!stack.length) {
            warnings.push("There is a \")\" without a matching \"(\".");
            break;
          }
          var close = depth > 1 ? "]" : ")";
          depth--;
          var st = stack.pop();
          ply = st.ply;
          lastMovePly = st.lastMovePly;
          appendToLast([{ text: close, b: false, i: false }]);
          needNumber = true;
          break;
        case "result":
          pushWord([{ text: tok.text, b: bold, i: false }]);
          break;
        default:
          warnings.push("\"" + tok.text + "\" is not recognised as a move, move number or annotation. It is printed as written.");
          pushWord(runsToWords(parseInline(tok.text, { figurines: figurines }))[0] || [{ text: tok.text, b: false, i: false }]);
      }
    });
    if (stack.length) warnings.push(stack.length + " variation(s) opened with \"(\" are never closed.");
    return { words: words, warnings: warnings };
  }

  function mergeRuns(runs) {
    var out = [];
    runs.forEach(function (r) {
      var last = out[out.length - 1];
      if (last && !last.fig && !r.fig && last.b === r.b && last.i === r.i) last.text += r.text;
      else out.push({ text: r.text, fig: r.fig, b: r.b, i: r.i });
    });
    return out.map(function (r) {
      var o = { b: r.b, i: r.i };
      if (r.fig) o.fig = r.fig; else o.text = r.text;
      return o;
    });
  }

  /* ---------- HTML output ---------- */

  function escapeHtml(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c];
    });
  }

  function figurineHTML(code) {
    return '<svg class="fig" viewBox="0 0 45 45" aria-label="' + code + '"><use href="#piece-' + code + '"/></svg>';
  }

  function wordToHTML(word) {
    var html = "";
    var i = 0;
    // Group consecutive runs with the same styling to keep the markup small.
    while (i < word.length) {
      var b = word[i].b, it = word[i].i, inner = "";
      while (i < word.length && word[i].b === b && word[i].i === it) {
        inner += word[i].fig ? figurineHTML(word[i].fig) : escapeHtml(word[i].text);
        i++;
      }
      if (it) inner = "<i>" + inner + "</i>";
      if (b) inner = "<b>" + inner + "</b>";
      html += inner;
    }
    return html;
  }

  function wordsToHTML(words, start, end) {
    var parts = [];
    for (var k = start || 0; k < (end === undefined ? words.length : end); k++) parts.push(wordToHTML(words[k]));
    return parts.join(" ");
  }

  /** Render inline markup (e.g. a caption) directly to HTML. */
  function inlineToHTML(text, options) {
    return wordsToHTML(runsToWords(parseInline(String(text || ""), options)));
  }

  /** Plain-text form of words (used by tests and accessibility labels). */
  function wordsToText(words) {
    var sym = { K: "K", Q: "Q", R: "R", B: "B", N: "N", P: "" };
    return words.map(function (w) {
      return w.map(function (r) { return r.fig ? sym[r.fig[1]] : r.text; }).join("");
    }).join(" ");
  }

  var api = {
    NAGS: NAGS,
    parseInline: parseInline,
    runsToWords: runsToWords,
    textToParagraphs: textToParagraphs,
    tokenizeMovetext: tokenizeMovetext,
    movetextToWords: movetextToWords,
    escapeHtml: escapeHtml,
    figurineHTML: figurineHTML,
    wordToHTML: wordToHTML,
    wordsToHTML: wordsToHTML,
    inlineToHTML: inlineToHTML,
    wordsToText: wordsToText
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ChessNotation = api;
})(this);
