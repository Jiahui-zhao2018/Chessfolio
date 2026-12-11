/*
 * Article data model: creation, normalisation and (de)serialisation.
 * Works in the browser (window.ArticleModel) and in Node (module.exports).
 */
(function (root) {
  "use strict";

  var FORMAT = "chessfolio-article";
  var VERSION = 1;
  var BLOCK_TYPES = ["text", "moves", "diagram"];
  var START_FEN = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

  var DEFAULT_SETTINGS = {
    figurines: true,       // print piece letters in moves as figurines
    boldMainLine: true,    // main-line moves in bold
    boardStyle: "gray",    // gray | hatched | wood
    coordinates: true,     // rank/file labels around diagrams
    fontSize: 10.5,        // body text size in points
    pageNumbers: true,
    runningHead: true
  };

  var counter = 0;
  function newId() {
    counter++;
    return "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + counter;
  }

  function createBlock(type, props) {
    var base;
    if (type === "text") base = { type: "text", style: "paragraph", text: "" };
    else if (type === "moves") base = { type: "moves", text: "" };
    else if (type === "diagram") {
      base = { type: "diagram", fen: START_FEN, orientation: "white", arrows: [], caption: "", size: 100, showTurn: true };
    } else throw new Error("Unknown block type: " + type);
    base.id = newId();
    return normalizeBlock(Object.assign(base, props || {}));
  }

  function str(v, fallback) { return typeof v === "string" ? v : fallback; }

  function normalizeBlock(b) {
    if (!b || typeof b !== "object" || BLOCK_TYPES.indexOf(b.type) < 0) return null;
    var out = { id: str(b.id, "") || newId(), type: b.type };
    if (b.type === "text") {
      out.style = b.style === "heading" ? "heading" : "paragraph";
      out.text = str(b.text, "");
    } else if (b.type === "moves") {
      out.text = str(b.text, "");
    } else {
      out.fen = str(b.fen, START_FEN);
      out.orientation = b.orientation === "black" ? "black" : "white";
      out.arrows = Array.isArray(b.arrows) ? b.arrows.filter(function (a) {
        return a && /^[a-h][1-8]$/.test(a.from) && /^[a-h][1-8]$/.test(a.to) && a.from !== a.to;
      }).map(function (a) {
        return { from: a.from, to: a.to, color: typeof a.color === "string" ? a.color : "black" };
      }) : [];
      out.caption = str(b.caption, "");
      var size = Number(b.size);
      out.size = [60, 70, 80, 90, 100].indexOf(size) >= 0 ? size : 100;
      out.showTurn = b.showTurn !== false;
    }
    return out;
  }

  function createArticle(props) {
    return normalizeArticle(Object.assign({ title: "Untitled article", subtitle: "", author: "", blocks: [] }, props || {}));
  }

  function normalizeArticle(a) {
    if (!a || typeof a !== "object") throw new Error("The file does not contain an article.");
    var settings = Object.assign({}, DEFAULT_SETTINGS, a.settings || {});
    settings.fontSize = Number(settings.fontSize) || DEFAULT_SETTINGS.fontSize;
    if (["gray", "hatched", "wood"].indexOf(settings.boardStyle) < 0) settings.boardStyle = "gray";
    ["figurines", "boldMainLine", "coordinates", "pageNumbers", "runningHead"].forEach(function (k) {
      settings[k] = settings[k] !== false;
    });
    var seen = {};
    var blocks = (Array.isArray(a.blocks) ? a.blocks : []).map(normalizeBlock).filter(Boolean).map(function (b) {
      if (seen[b.id]) b.id = newId();
      seen[b.id] = true;
      return b;
    });
    return {
      title: str(a.title, ""),
      subtitle: str(a.subtitle, ""),
      author: str(a.author, ""),
      settings: settings,
      blocks: blocks
    };
  }

  function serialize(article) {
    var a = normalizeArticle(article);
    return JSON.stringify({
      format: FORMAT,
      version: VERSION,
      savedAt: new Date().toISOString(),
      title: a.title,
      subtitle: a.subtitle,
      author: a.author,
      settings: a.settings,
      blocks: a.blocks
    }, null, 2);
  }

  function deserialize(text) {
    var data;
    try {
      data = JSON.parse(text);
    } catch (e) {
      throw new Error("This file is not valid JSON, so it cannot be a Chessfolio article (" + e.message + ").");
    }
    if (!data || data.format !== FORMAT) {
      throw new Error("This JSON file is not a Chessfolio article (missing \"format\": \"" + FORMAT + "\").");
    }
    if (typeof data.version === "number" && data.version > VERSION) {
      throw new Error("This article was saved by a newer version of Chessfolio (file version " + data.version + ").");
    }
    return normalizeArticle(data);
  }

  var api = {
    FORMAT: FORMAT,
    VERSION: VERSION,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    newId: newId,
    createBlock: createBlock,
    createArticle: createArticle,
    normalizeArticle: normalizeArticle,
    serialize: serialize,
    deserialize: deserialize
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ArticleModel = api;
})(this);
