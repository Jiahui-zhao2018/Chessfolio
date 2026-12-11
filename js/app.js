/*
 * Chessfolio editor application.
 */
(function () {
  "use strict";

  var Model = window.ArticleModel;
  var FEN = window.ChessFEN;
  var Board = window.ChessBoard;
  var Notation = window.ChessNotation;
  var Layout = window.ArticleLayout;

  var AUTOSAVE_KEY = "chessfolio.autosave.v1";
  var PAGE_WIDTH_PX = 210 / 25.4 * 96;

  var state = {
    article: null,
    fileHandle: null,
    fileName: null,
    dirty: false,
    selectedId: null,
    squareSel: {},          // blockId -> selected start square in the board editor
    arrowColor: "black",
    undo: null
  };

  var $ = function (sel, el) { return (el || document).querySelector(sel); };

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === undefined || v === null || v === false) return;
        if (k === "class") el.className = v;
        else if (k === "text") el.textContent = v;
        else if (k === "html") el.innerHTML = v;
        else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
        else if (k === "value") el.value = v;
        else if (k === "checked") el.checked = !!v;
        else el.setAttribute(k, v === true ? "" : v);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return el;
  }

  /* ------------------------------------------------------------------ */
  /* Status, dirty flag, autosave                                        */
  /* ------------------------------------------------------------------ */

  var statusTimer = null;
  function setStatus(text, opts) {
    var el = $("#status");
    el.className = "tb-status" + (opts && opts.error ? " error" : "");
    el.textContent = text;
    if (opts && opts.action) {
      el.appendChild(h("button", { type: "button", class: "small", text: opts.action.label, onclick: opts.action.run }));
    }
    clearTimeout(statusTimer);
    if (!opts || !opts.sticky) {
      statusTimer = setTimeout(function () { updateDirtyStatus(); }, opts && opts.action ? 8000 : 3500);
    }
  }
  function updateDirtyStatus() {
    var name = state.fileName ? state.fileName : "Unsaved article";
    $("#status").className = "tb-status";
    $("#status").textContent = name + (state.dirty ? " — unsaved changes (autosaved in this browser)" : "");
    document.title = (state.dirty ? "• " : "") + (state.article.title || "Untitled") + " — Chessfolio";
  }

  var autosaveTimer = null;
  function changed(opts) {
    state.dirty = true;
    updateDirtyStatus();
    clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(autosave, 400);
    schedulePreview(opts && opts.immediate);
  }
  function autosave() {
    try {
      localStorage.setItem(AUTOSAVE_KEY, JSON.stringify({
        article: state.article, fileName: state.fileName, dirty: state.dirty
      }));
    } catch (e) { /* storage full or disabled: ignore */ }
  }

  /* ------------------------------------------------------------------ */
  /* Preview                                                             */
  /* ------------------------------------------------------------------ */

  var previewTimer = null;
  function schedulePreview(immediate) {
    clearTimeout(previewTimer);
    if (immediate) renderPreview();
    else previewTimer = setTimeout(renderPreview, 220);
  }

  function renderPreview() {
    clearTimeout(previewTimer);
    var measure = $("#measure");
    var pagesEl = $("#pages");
    var scroll = $("#preview").scrollTop;
    var result = Layout.layoutArticle(state.article, measure);
    pagesEl.style.setProperty("--body-size", state.article.settings.fontSize + "pt");
    pagesEl.replaceChildren.apply(pagesEl, result.pages);
    measure.innerHTML = "";
    $("#page-count").textContent = result.count + (result.count === 1 ? " page" : " pages");
    highlightPreview();
    applyZoom();
    $("#preview").scrollTop = scroll;
  }

  function applyZoom() {
    var z = $("#zoom").value;
    var zoom;
    if (z === "fit") {
      var avail = $("#preview").clientWidth - 48;
      zoom = Math.max(0.3, Math.min(1.5, avail / PAGE_WIDTH_PX));
    } else zoom = Number(z);
    $("#preview-zoom").style.zoom = zoom;
  }

  function highlightPreview() {
    document.querySelectorAll("#pages [data-block]").forEach(function (el) {
      el.classList.toggle("hl", el.dataset.block === state.selectedId);
    });
  }

  function selectBlock(id, opts) {
    state.selectedId = id;
    document.querySelectorAll("#blocks .block").forEach(function (el) {
      el.classList.toggle("selected", el.dataset.id === id);
    });
    highlightPreview();
    if (opts && opts.scrollEditor) {
      var card = document.querySelector('#blocks .block[data-id="' + id + '"]');
      if (card) {
        card.scrollIntoView({ block: "center", behavior: "smooth" });
        var field = card.querySelector("textarea, input.fen");
        if (field) field.focus({ preventScroll: true });
      }
    }
    if (opts && opts.scrollPreview) {
      var target = document.querySelector('#pages [data-block="' + id + '"]');
      if (target) target.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }

  /* ------------------------------------------------------------------ */
  /* Article settings panel                                              */
  /* ------------------------------------------------------------------ */

  function bindSettings() {
    var fields = [
      ["#set-title", "title"], ["#set-subtitle", "subtitle"], ["#set-author", "author"]
    ];
    fields.forEach(function (f) {
      $(f[0]).addEventListener("input", function (e) { state.article[f[1]] = e.target.value; changed(); });
    });
    $("#set-fontsize").addEventListener("change", function (e) {
      state.article.settings.fontSize = Number(e.target.value); changed({ immediate: true });
    });
    $("#set-boardstyle").addEventListener("change", function (e) {
      state.article.settings.boardStyle = e.target.value;
      changed({ immediate: true });
      refreshAllBoards();
    });
    [["#set-figurines", "figurines"], ["#set-boldmain", "boldMainLine"], ["#set-coords", "coordinates"],
     ["#set-pagenumbers", "pageNumbers"], ["#set-runninghead", "runningHead"]].forEach(function (f) {
      $(f[0]).addEventListener("change", function (e) {
        state.article.settings[f[1]] = e.target.checked;
        changed({ immediate: true });
        if (f[1] === "coordinates") refreshAllBoards();
      });
    });
  }

  function fillSettings() {
    var a = state.article, s = a.settings;
    $("#set-title").value = a.title;
    $("#set-subtitle").value = a.subtitle;
    $("#set-author").value = a.author;
    var fs = $("#set-fontsize");
    if (![].some.call(fs.options, function (o) { return Number(o.value) === s.fontSize; })) {
      fs.appendChild(h("option", { value: String(s.fontSize), text: s.fontSize + " pt" }));
    }
    fs.value = [].filter.call(fs.options, function (o) { return Number(o.value) === s.fontSize; })[0].value;
    $("#set-boardstyle").value = s.boardStyle;
    $("#set-figurines").checked = s.figurines;
    $("#set-boldmain").checked = s.boldMainLine;
    $("#set-coords").checked = s.coordinates;
    $("#set-pagenumbers").checked = s.pageNumbers;
    $("#set-runninghead").checked = s.runningHead;
  }

  /* ------------------------------------------------------------------ */
  /* Block list                                                          */
  /* ------------------------------------------------------------------ */

  var TYPE_LABELS = { text: "Text", moves: "Moves", diagram: "Diagram" };

  function renderBlocks() {
    var list = $("#blocks");
    list.innerHTML = "";
    var blocks = state.article.blocks;
    blocks.forEach(function (block, idx) {
      list.appendChild(inserter(idx, false));
      list.appendChild(blockCard(block, idx, blocks.length));
    });
    list.appendChild(inserter(blocks.length, true));
    selectBlock(state.selectedId);
  }

  function inserter(index, always) {
    function add(type) {
      return function () {
        var props = type === "diagram" ? { fen: FEN.START_FEN } : {};
        var block = Model.createBlock(type, props);
        state.article.blocks.splice(index, 0, block);
        state.selectedId = block.id;
        renderBlocks();
        changed({ immediate: true });
        selectBlock(block.id, { scrollEditor: true });
      };
    }
    return h("div", { class: "inserter" + (always ? " always" : "") }, [
      h("button", { type: "button", onclick: add("text"), title: "Insert a text block here" }, ["+ Text"]),
      h("button", { type: "button", onclick: add("moves"), title: "Insert a block of moves here" }, ["+ Moves"]),
      h("button", { type: "button", onclick: add("diagram"), title: "Insert a board diagram here" }, ["+ Diagram"])
    ]);
  }

  function moveBlock(idx, delta) {
    var blocks = state.article.blocks;
    var j = idx + delta;
    if (j < 0 || j >= blocks.length) return;
    var b = blocks.splice(idx, 1)[0];
    blocks.splice(j, 0, b);
    renderBlocks();
    changed({ immediate: true });
    var card = document.querySelector('#blocks .block[data-id="' + b.id + '"]');
    if (card) card.scrollIntoView({ block: "nearest" });
  }

  function deleteBlock(idx) {
    var removed = state.article.blocks.splice(idx, 1)[0];
    state.undo = { block: removed, index: idx };
    renderBlocks();
    changed({ immediate: true });
    setStatus(TYPE_LABELS[removed.type] + " block deleted.", {
      action: { label: "Undo", run: undoDelete }
    });
  }
  function undoDelete() {
    if (!state.undo) return;
    state.article.blocks.splice(state.undo.index, 0, state.undo.block);
    var id = state.undo.block.id;
    state.undo = null;
    renderBlocks();
    changed({ immediate: true });
    selectBlock(id, { scrollEditor: true });
    updateDirtyStatus();
  }

  function duplicateBlock(idx) {
    var copy = JSON.parse(JSON.stringify(state.article.blocks[idx]));
    copy.id = Model.newId();
    state.article.blocks.splice(idx + 1, 0, copy);
    renderBlocks();
    changed({ immediate: true });
    selectBlock(copy.id, { scrollEditor: true });
  }

  function blockCard(block, idx, count) {
    var head = h("div", { class: "block-head" }, [
      h("span", { class: "block-type", text: TYPE_LABELS[block.type] }),
      block.type === "text" ? styleSelect(block) : null,
      h("span", { class: "spacer" }),
      h("button", { type: "button", class: "icon small", title: "Move up", "aria-label": "Move block up", disabled: idx === 0,
        onclick: function () { moveBlock(idx, -1); } }, ["↑"]),
      h("button", { type: "button", class: "icon small", title: "Move down", "aria-label": "Move block down", disabled: idx === count - 1,
        onclick: function () { moveBlock(idx, 1); } }, ["↓"]),
      h("button", { type: "button", class: "icon small", title: "Duplicate", "aria-label": "Duplicate block",
        onclick: function () { duplicateBlock(idx); } }, ["⧉"]),
      h("button", { type: "button", class: "icon small", title: "Delete", "aria-label": "Delete block",
        onclick: function () { deleteBlock(idx); } }, ["✕"])
    ]);
    var body = h("div", { class: "block-body" });
    if (block.type === "text") buildTextEditor(block, body);
    else if (block.type === "moves") buildMovesEditor(block, body);
    else buildDiagramEditor(block, body);

    var card = h("div", { class: "block", "data-id": block.id }, [head, body]);
    card.addEventListener("focusin", function () {
      if (state.selectedId !== block.id) selectBlock(block.id, { scrollPreview: true });
    });
    card.addEventListener("mousedown", function () {
      if (state.selectedId !== block.id) selectBlock(block.id, { scrollPreview: true });
    });
    return card;
  }

  function styleSelect(block) {
    var sel = h("select", { title: "Paragraph style", onchange: function (e) { block.style = e.target.value; changed({ immediate: true }); } }, [
      h("option", { value: "paragraph", text: "Paragraph" }),
      h("option", { value: "heading", text: "Heading" })
    ]);
    sel.value = block.style;
    return sel;
  }

  /* ---------- textarea helpers ---------- */

  function autoGrow(ta) {
    ta.style.height = "auto";
    ta.style.height = Math.min(Math.max(ta.scrollHeight + 2, 60), 420) + "px";
  }

  function insertText(ta, text) {
    ta.focus();
    ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, "end");
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }

  /** Toggle **bold** / *italic* markers around the selection. */
  function toggleWrap(ta, marker) {
    ta.focus();
    var s = ta.selectionStart, e = ta.selectionEnd, v = ta.value;
    var m = marker.length;
    var before = v.slice(Math.max(0, s - m), s), after = v.slice(e, e + m);
    var inner = v.slice(s, e);
    var isWrapped = before === marker && after === marker &&
      // "**" is not a wrapped italic "*"
      !(marker === "*" && v.slice(s - 2, s) === "**" && v.slice(e, e + 2) === "**" && v.slice(s - 3, s) !== "***");
    if (isWrapped) {
      ta.setRangeText(inner, s - m, e + m, "select");
    } else if (inner.length > 2 && inner.slice(0, m) === marker && inner.slice(-m) === marker) {
      ta.setRangeText(inner.slice(m, -m), s, e, "select");
    } else {
      ta.setRangeText(marker + inner + marker, s, e, "select");
      ta.setSelectionRange(s + m, e + m);
    }
    ta.dispatchEvent(new Event("input", { bubbles: true }));
  }

  var PIECE_SYMBOLS = ["♔", "♕", "♖", "♗", "♘", "♙", "♚", "♛", "♜", "♝", "♞", "♟"];
  var EVAL_SYMBOLS = [
    ["±", "White is clearly better"], ["∓", "Black is clearly better"], ["⩲", "White is slightly better"],
    ["⩱", "Black is slightly better"], ["=", "Equal"], ["∞", "Unclear"], ["+−", "White is winning"], ["−+", "Black is winning"]
  ];
  var MOVE_SYMBOLS = [["!", "Good move"], ["?", "Mistake"], ["!!", "Brilliant move"], ["??", "Blunder"], ["!?", "Interesting move"], ["?!", "Dubious move"]];

  function formatBar(ta, opts) {
    var bar = h("div", { class: "format-bar" });
    if (opts.formatting) {
      bar.appendChild(h("button", { type: "button", title: "Bold (Ctrl+B)", onclick: function () { toggleWrap(ta, "**"); } }, [h("b", { text: "B" })]));
      bar.appendChild(h("button", { type: "button", title: "Italic (Ctrl+I)", onclick: function () { toggleWrap(ta, "*"); } }, [h("i", { text: "I" })]));
      bar.appendChild(h("span", { class: "sep" }));
    }
    if (opts.pieces) {
      PIECE_SYMBOLS.forEach(function (sym) {
        bar.appendChild(h("button", { type: "button", class: "sym", title: "Insert piece symbol " + sym, onmousedown: prevent,
          onclick: function () { insertText(ta, sym); } }, [sym]));
      });
      bar.appendChild(h("span", { class: "sep" }));
    }
    MOVE_SYMBOLS.concat(EVAL_SYMBOLS).forEach(function (pair) {
      bar.appendChild(h("button", { type: "button", title: pair[1], onmousedown: prevent,
        onclick: function () { insertText(ta, (opts.spaceBefore && pair[0].length && "±∓⩲⩱=∞+−−+".indexOf(pair[0]) >= 0 ? " " : "") + pair[0]); } }, [pair[0]]));
    });
    return bar;
  }
  function prevent(e) { e.preventDefault(); }

  function formattingKeys(ta) {
    ta.addEventListener("keydown", function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      var k = e.key.toLowerCase();
      if (k === "b") { e.preventDefault(); toggleWrap(ta, "**"); }
      else if (k === "i") { e.preventDefault(); toggleWrap(ta, "*"); }
    });
  }

  /* ---------- text block ---------- */

  function buildTextEditor(block, body) {
    var ta = h("textarea", { rows: 3, placeholder: block.style === "heading" ? "Heading text" : "Write your text here…", spellcheck: "true" });
    ta.value = block.text;
    ta.addEventListener("input", function () { block.text = ta.value; autoGrow(ta); changed(); });
    formattingKeys(ta);
    body.appendChild(formatBar(ta, { formatting: true, pieces: true }));
    body.appendChild(ta);
    body.appendChild(h("div", { class: "hint", html:
      "<code>**bold**</code> <code>*italic*</code> · each new line starts a paragraph · moves such as <code>12.Nf3</code> print as figurines" }));
    requestAnimationFrame(function () { autoGrow(ta); });
  }

  /* ---------- moves block ---------- */

  function buildMovesEditor(block, body) {
    var ta = h("textarea", { class: "moves", rows: 3, placeholder: "1.e4 e5 2.Nf3 Nc6 {A comment} (2...d6 3.d4) 3.Bb5", spellcheck: "false" });
    ta.value = block.text;
    var warn = h("div", { class: "msg-warn", hidden: true });
    function check() {
      var res = Notation.movetextToWords(block.text, { figurines: true });
      warn.hidden = res.warnings.length === 0;
      warn.innerHTML = "";
      if (res.warnings.length) {
        warn.appendChild(h("ul", null, res.warnings.slice(0, 5).map(function (w) { return h("li", { text: w }); })));
      }
    }
    ta.addEventListener("input", function () { block.text = ta.value; autoGrow(ta); check(); changed(); });
    body.appendChild(formatBar(ta, { spaceBefore: true }));
    body.appendChild(ta);
    body.appendChild(warn);
    body.appendChild(h("div", { class: "hint", html:
      "Moves in algebraic notation: <code>1.e4 e5 2.Nf3</code> · comments in <code>{braces}</code> · variations in <code>(brackets)</code> · " +
      "<code>!</code> <code>?!</code> <code>$1</code> <code>+=</code> <code>+-</code> annotations · main line prints in bold" }));
    check();
    requestAnimationFrame(function () { autoGrow(ta); });
  }

  /* ---------- diagram block ---------- */

  var boardRefreshers = {};
  function refreshAllBoards() {
    Object.keys(boardRefreshers).forEach(function (id) { boardRefreshers[id](); });
  }

  function buildDiagramEditor(block, body) {
    var fenInput = h("input", { type: "text", class: "fen", spellcheck: "false", "aria-label": "FEN",
      placeholder: "Paste a FEN, e.g. " + FEN.START_FEN });
    fenInput.value = block.fen;
    var error = h("div", { class: "msg-error", hidden: true, role: "alert" });
    var boardWrap = h("div", { class: "board-wrap" });
    var arrowList = h("div", { class: "arrow-list" });
    var swatches = h("div", { class: "swatches" });
    var help = h("p", { class: "help" });

    function currentPosition() {
      var v = FEN.validateFEN(block.fen);
      return v.ok ? v.position : null;
    }

    function refreshBoard() {
      var v = FEN.validateFEN(block.fen);
      fenInput.classList.toggle("invalid", !v.ok);
      error.hidden = v.ok;
      error.textContent = v.ok ? "" : v.error;
      if (!v.ok) {
        boardWrap.innerHTML = '<p class="empty-note">Fix the FEN to see the board.</p>';
      } else {
        boardWrap.innerHTML = Board.renderBoardSVG(v.position, {
          orientation: block.orientation, arrows: block.arrows, style: state.article.settings.boardStyle,
          coordinates: true, showTurn: block.showTurn, selected: state.squareSel[block.id], interactive: true
        });
      }
      var sel = state.squareSel[block.id];
      help.innerHTML = sel
        ? "From <b>" + sel + "</b>: now click the target square (or " + sel + " again to cancel)."
        : "Click a start square, then an end square to add an arrow. Repeat the same arrow to remove it.";
      arrowList.innerHTML = "";
      if (!block.arrows.length) arrowList.appendChild(h("span", { class: "empty-note", text: "No arrows yet." }));
      block.arrows.forEach(function (a, i) {
        arrowList.appendChild(h("span", { class: "arrow-chip" }, [
          h("span", { class: "dot", style: "background:" + (Board.ARROW_COLORS[a.color] || Board.ARROW_COLORS.black).fill }),
          a.from + "→" + a.to,
          h("button", { type: "button", title: "Remove arrow " + a.from + "–" + a.to, "aria-label": "Remove arrow " + a.from + " to " + a.to,
            onclick: function () { block.arrows.splice(i, 1); refreshBoard(); changed(); } }, ["✕"])
        ]));
      });
      swatches.innerHTML = "";
      Object.keys(Board.ARROW_COLORS).forEach(function (c) {
        swatches.appendChild(h("button", {
          type: "button", class: "swatch" + (state.arrowColor === c ? " active" : ""),
          style: "background:" + Board.ARROW_COLORS[c].fill, title: Board.ARROW_COLORS[c].label + " arrows",
          "aria-label": Board.ARROW_COLORS[c].label + " arrows",
          onclick: function () { state.arrowColor = c; refreshAllBoards(); }
        }));
      });
    }
    boardRefreshers[block.id] = refreshBoard;

    boardWrap.addEventListener("click", function (e) {
      var t = e.target.closest("[data-square]");
      if (!t || !currentPosition()) return;
      var sq = t.getAttribute("data-square");
      var from = state.squareSel[block.id];
      if (!from) {
        state.squareSel[block.id] = sq;
      } else if (from === sq) {
        delete state.squareSel[block.id];
      } else {
        var existing = block.arrows.findIndex(function (a) { return a.from === from && a.to === sq; });
        if (existing >= 0) block.arrows.splice(existing, 1);
        else block.arrows.push({ from: from, to: sq, color: state.arrowColor });
        delete state.squareSel[block.id];
        changed();
      }
      refreshBoard();
    });

    fenInput.addEventListener("input", function () {
      block.fen = fenInput.value.trim();
      refreshBoard();
      changed();
    });

    var orientSel = h("select", { "aria-label": "Board orientation", onchange: function (e) {
      block.orientation = e.target.value; refreshBoard(); changed();
    } }, [
      h("option", { value: "white", text: "White at bottom" }),
      h("option", { value: "black", text: "Black at bottom" })
    ]);
    orientSel.value = block.orientation;

    var sizeSel = h("select", { "aria-label": "Diagram size", onchange: function (e) { block.size = Number(e.target.value); changed(); } },
      [100, 90, 80, 70, 60].map(function (n) { return h("option", { value: String(n), text: n + "% of column" }); }));
    sizeSel.value = String(block.size);

    var turnBox = h("input", { type: "checkbox", checked: block.showTurn, onchange: function (e) {
      block.showTurn = e.target.checked; refreshBoard(); changed();
    } });

    var caption = h("input", { type: "text", placeholder: "Optional caption, e.g. White to move", "aria-label": "Caption" });
    caption.value = block.caption;
    caption.addEventListener("input", function () { block.caption = caption.value; changed(); });

    body.appendChild(h("div", { class: "fen-row" }, [
      fenInput,
      h("button", { type: "button", class: "small", title: "Use the initial position", onclick: function () {
        block.fen = FEN.START_FEN; fenInput.value = block.fen; refreshBoard(); changed();
      } }, ["Start position"])
    ]));
    body.appendChild(error);
    body.appendChild(h("div", { class: "diagram-options" }, [
      orientSel,
      h("button", { type: "button", class: "small", title: "Flip the board", onclick: function () {
        block.orientation = block.orientation === "white" ? "black" : "white";
        orientSel.value = block.orientation; refreshBoard(); changed();
      } }, ["⇅ Flip"]),
      sizeSel,
      h("label", { title: "Show a small square next to the board indicating the side to move" }, [turnBox, "Side-to-move marker"])
    ]));
    body.appendChild(h("div", { class: "caption-row" }, ["Caption", caption]));
    body.appendChild(h("div", { class: "board-editor" }, [
      boardWrap,
      h("div", { class: "arrow-panel" }, [
        h("div", { style: "font-weight:600;margin-bottom:4px", text: "Arrows" }),
        help,
        swatches,
        arrowList,
        h("button", { type: "button", class: "small", onclick: function () {
          if (!block.arrows.length) return;
          block.arrows = []; delete state.squareSel[block.id]; refreshBoard(); changed();
        } }, ["Clear all arrows"])
      ])
    ]));
    refreshBoard();
  }

  /* ------------------------------------------------------------------ */
  /* Files                                                               */
  /* ------------------------------------------------------------------ */

  function slug(s) {
    return (s || "article").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "article";
  }
  function suggestedName() {
    return state.fileName || slug(state.article.title) + ".chessfolio.json";
  }

  var FILE_TYPES = [{ description: "Chessfolio article", accept: { "application/json": [".json"] } }];

  async function save(saveAs) {
    var json = Model.serialize(state.article);
    if (window.showSaveFilePicker) {
      try {
        if (saveAs || !state.fileHandle) {
          state.fileHandle = await window.showSaveFilePicker({ suggestedName: suggestedName(), types: FILE_TYPES });
        }
        var w = await state.fileHandle.createWritable();
        await w.write(json);
        await w.close();
        state.fileName = state.fileHandle.name;
        markSaved("Saved to " + state.fileName);
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
        state.fileHandle = null; // fall back to a download below
      }
    }
    var name = suggestedName();
    if (saveAs) {
      var answer = window.prompt("File name:", name);
      if (!answer) return;
      name = /\.json$/i.test(answer) ? answer : answer + ".json";
    }
    var url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    var a = h("a", { href: url, download: name });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
    state.fileName = name;
    markSaved("Downloaded " + name + " (check your Downloads folder)");
  }

  function markSaved(msg) {
    state.dirty = false;
    autosave();
    updateDirtyStatus();
    setStatus(msg);
  }

  function confirmDiscard() {
    return !state.dirty || window.confirm("Your current article has unsaved changes. Discard them?");
  }

  async function openFile() {
    if (!confirmDiscard()) return;
    if (window.showOpenFilePicker) {
      try {
        var handles = await window.showOpenFilePicker({ types: FILE_TYPES, multiple: false });
        var file = await handles[0].getFile();
        loadFromText(await file.text(), file.name, handles[0]);
        return;
      } catch (e) {
        if (e && e.name === "AbortError") return;
      }
    }
    $("#file-input").value = "";
    $("#file-input").click();
  }

  function loadFromText(text, name, handle) {
    try {
      var article = Model.deserialize(text);
      setArticle(article, { fileName: name, fileHandle: handle || null, dirty: false });
      setStatus("Opened " + name);
    } catch (e) {
      setStatus("Could not open " + name + ": " + e.message, { error: true, sticky: true });
    }
  }

  function setArticle(article, opts) {
    state.article = article;
    state.fileName = opts.fileName || null;
    state.fileHandle = opts.fileHandle || null;
    state.dirty = !!opts.dirty;
    state.squareSel = {};
    state.selectedId = null;
    state.undo = null;
    boardRefreshers = {};
    fillSettings();
    renderBlocks();
    updateDirtyStatus();
    autosave();
    schedulePreview(true);
    $("#editor").scrollTop = 0;
    $("#preview").scrollTop = 0;
  }

  function newArticle() {
    if (!confirmDiscard()) return;
    setArticle(Model.createArticle({
      title: "Untitled article",
      blocks: [Model.createBlock("text", { text: "" })]
    }), {});
    var ta = $("#blocks textarea");
    if (ta) ta.focus();
  }

  function loadSample() {
    if (!confirmDiscard()) return;
    setArticle(Model.normalizeArticle(JSON.parse(JSON.stringify(window.SAMPLE_ARTICLE))), {});
  }

  /* ------------------------------------------------------------------ */
  /* Export                                                              */
  /* ------------------------------------------------------------------ */

  function exportPDF() {
    renderPreview();
    var title = document.title;
    document.title = slug(state.article.title); // default PDF file name in most browsers
    window.print();
    setTimeout(function () { document.title = title; updateDirtyStatus(); }, 500);
  }

  /* ------------------------------------------------------------------ */
  /* Start-up                                                            */
  /* ------------------------------------------------------------------ */

  function restore() {
    try {
      var saved = JSON.parse(localStorage.getItem(AUTOSAVE_KEY) || "null");
      if (saved && saved.article) {
        return { article: Model.normalizeArticle(saved.article), fileName: saved.fileName, dirty: saved.dirty };
      }
    } catch (e) { /* ignore broken autosave */ }
    return null;
  }

  function init() {
    $("#sprite").innerHTML = Board.spriteSVG(window.PIECE_SVG);
    bindSettings();

    $("#btn-new").addEventListener("click", newArticle);
    $("#btn-open").addEventListener("click", openFile);
    $("#btn-save").addEventListener("click", function () { save(false); });
    $("#btn-save-as").addEventListener("click", function () { save(true); });
    $("#btn-sample").addEventListener("click", loadSample);
    $("#btn-pdf").addEventListener("click", exportPDF);
    $("#zoom").addEventListener("change", applyZoom);
    window.addEventListener("resize", function () { if ($("#zoom").value === "fit") applyZoom(); });
    window.addEventListener("beforeprint", function () { renderPreview(); });

    $("#file-input").addEventListener("change", function (e) {
      var file = e.target.files[0];
      if (!file) return;
      file.text().then(function (t) { loadFromText(t, file.name, null); });
    });

    document.addEventListener("keydown", function (e) {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      var k = e.key.toLowerCase();
      if (k === "s") { e.preventDefault(); save(e.shiftKey); }
      else if (k === "o") { e.preventDefault(); openFile(); }
      else if (k === "p") { e.preventDefault(); exportPDF(); }
    });

    // Drag and drop a saved file to open it.
    var dragDepth = 0;
    window.addEventListener("dragenter", function (e) {
      if (e.dataTransfer && [].indexOf.call(e.dataTransfer.types, "Files") >= 0) { dragDepth++; document.body.classList.add("dragging"); }
    });
    window.addEventListener("dragleave", function () { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove("dragging"); } });
    window.addEventListener("dragover", function (e) { e.preventDefault(); });
    window.addEventListener("drop", function (e) {
      e.preventDefault();
      dragDepth = 0;
      document.body.classList.remove("dragging");
      var file = e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file || !confirmDiscard()) return;
      file.text().then(function (t) { loadFromText(t, file.name, null); });
    });

    // Click a paragraph or diagram in the preview to edit its block.
    $("#pages").addEventListener("click", function (e) {
      var el = e.target.closest("[data-block]");
      if (el) selectBlock(el.dataset.block, { scrollEditor: true });
    });

    window.addEventListener("beforeunload", function (e) {
      autosave();
      if (state.dirty && state.fileHandle) { e.preventDefault(); e.returnValue = ""; }
    });

    var restored = restore();
    if (restored) setArticle(restored.article, { fileName: restored.fileName, dirty: restored.dirty });
    else setArticle(Model.normalizeArticle(JSON.parse(JSON.stringify(window.SAMPLE_ARTICLE))), {});

    // Re-layout once the book font is available so measurements are exact.
    if (document.fonts && document.fonts.load) {
      Promise.all([
        document.fonts.load('400 10pt "EB Garamond"'),
        document.fonts.load('700 10pt "EB Garamond"'),
        document.fonts.load('italic 400 10pt "EB Garamond"'),
        document.fonts.load('italic 700 10pt "EB Garamond"')
      ]).then(function () { return document.fonts.ready; }).then(function () {
        document.documentElement.dataset.fontsReady = "1";
        renderPreview();
      });
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
