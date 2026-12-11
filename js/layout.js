/*
 * Page layout engine: flows article blocks into A4 pages with two columns.
 *
 * Text and move paragraphs may break between words (and continue in the next
 * column or page); diagrams are never split. Headings are kept with the
 * following block, and single-line orphans/widows are avoided.
 *
 * Layout is done with real DOM measurement inside a host element that has the
 * same CSS as the printed pages, so the preview and the PDF match.
 */
(function (root) {
  "use strict";

  var N = root.ChessNotation, B = root.ChessBoard, F = root.ChessFEN;
  var esc = N.escapeHtml;

  /** Turn the article into a flat list of layout items. */
  function buildItems(article) {
    var s = article.settings;
    var opts = { figurines: s.figurines, boldMainLine: s.boldMainLine };
    var items = [];
    article.blocks.forEach(function (block) {
      if (block.type === "text") {
        var paras = N.textToParagraphs(block.text, opts);
        paras.forEach(function (words, idx) {
          items.push({
            kind: "para", blockId: block.id, words: words,
            cls: block.style === "heading" ? "a-heading" : "a-text" + (idx === 0 ? " first" : ""),
            keepWithNext: block.style === "heading"
          });
        });
      } else if (block.type === "moves") {
        var res = N.movetextToWords(block.text, opts);
        if (res.words.length) items.push({ kind: "para", blockId: block.id, words: res.words, cls: "a-moves" });
      } else if (block.type === "diagram") {
        items.push({ kind: "box", blockId: block.id, html: diagramHTML(block, s), cls: "a-diagram" });
      }
    });
    return items;
  }

  function diagramHTML(block, settings) {
    var v = F.validateFEN(block.fen);
    var inner;
    if (v.ok) {
      inner = B.renderBoardSVG(v.position, {
        orientation: block.orientation,
        arrows: block.arrows,
        style: settings.boardStyle,
        coordinates: settings.coordinates,
        showTurn: block.showTurn
      });
    } else {
      inner = '<div class="diagram-error">Invalid FEN: ' + esc(v.error) + "</div>";
    }
    var caption = block.caption ? '<figcaption>' + N.inlineToHTML(block.caption, { figurines: settings.figurines }) + "</figcaption>" : "";
    return '<div class="diagram-inner" style="width:' + block.size + '%">' + inner + caption + "</div>";
  }

  function headHTML(article) {
    var h = '<header class="article-head">';
    if (article.title) h += '<h1 class="a-title">' + N.inlineToHTML(article.title, { figurines: false }) + "</h1>";
    if (article.subtitle) h += '<p class="a-subtitle">' + N.inlineToHTML(article.subtitle, { figurines: false }) + "</p>";
    if (article.author) h += '<p class="a-author">' + esc(article.author) + "</p>";
    h += "</header>";
    return h;
  }

  function createPage(article, pageNo) {
    var s = article.settings;
    var page = document.createElement("section");
    page.className = "page";
    var html = "";
    if (s.runningHead && pageNo > 1 && article.title) {
      html += '<div class="running-head">' + N.inlineToHTML(article.title, { figurines: false }) + "</div>";
    }
    html += '<div class="page-body">';
    if (pageNo === 1 && (article.title || article.subtitle || article.author)) html += headHTML(article);
    html += '<div class="columns"><div class="col"><div class="col-inner"></div></div><div class="col"><div class="col-inner"></div></div></div>';
    html += "</div>";
    if (s.pageNumbers) html += '<div class="folio">' + pageNo + "</div>";
    page.innerHTML = html;
    return page;
  }

  /**
   * Lay out the article into `host` (an element styled as .article-root).
   * Returns { pages: [HTMLElement], count }.
   */
  function layoutArticle(article, host) {
    host.innerHTML = "";
    host.style.setProperty("--body-size", article.settings.fontSize + "pt");
    var items = buildItems(article);
    var pages = [];
    var page, cols, colIdx, inner, colHeight;

    function newPage() {
      page = createPage(article, pages.length + 1);
      host.appendChild(page);
      pages.push(page);
      cols = page.querySelectorAll(".col");
      colIdx = 0;
      setColumn();
    }
    function setColumn() {
      inner = cols[colIdx].firstChild;
      colHeight = cols[colIdx].getBoundingClientRect().height;
    }
    function nextColumn() {
      if (colIdx === 0) { colIdx = 1; setColumn(); } else newPage();
    }
    function usedHeight() {
      var last = inner.lastElementChild;
      if (!last) return 0;
      return last.getBoundingClientRect().bottom - inner.getBoundingClientRect().top;
    }
    function fits() { return usedHeight() <= colHeight + 0.5; }
    function columnEmpty(except) {
      return !inner.firstElementChild || inner.firstElementChild === except;
    }
    // Move the trailing keep-with-next element(s) of the current column to the next one.
    function carryOver(el) {
      var carried = [];
      var prev = el ? el.previousElementSibling : inner.lastElementChild;
      while (prev && prev.dataset.keep === "1" && prev !== inner.firstElementChild) {
        carried.unshift(prev);
        prev = prev.previousElementSibling;
      }
      if (el) el.remove();
      carried.forEach(function (c) { c.remove(); });
      nextColumn();
      carried.forEach(function (c) { inner.appendChild(c); });
      if (el) inner.appendChild(el);
    }

    function makeEl(item, tag) {
      var el = document.createElement(tag);
      el.className = item.cls;
      el.dataset.block = item.blockId;
      if (item.keepWithNext) el.dataset.keep = "1";
      return el;
    }

    function placeBox(item) {
      var el = makeEl(item, "figure");
      el.innerHTML = item.html;
      inner.appendChild(el);
      if (fits() || columnEmpty(el)) return;
      carryOver(el);
    }

    function lineHeightOf(el) {
      var lh = parseFloat(getComputedStyle(el).lineHeight);
      return lh > 0 ? lh : parseFloat(getComputedStyle(el).fontSize) * 1.3;
    }

    function placePara(item) {
      var words = item.words;
      var start = 0;
      var continued = false;
      var guard = 0;
      while (start < words.length && guard++ < 1000) {
        var el = makeEl(item, "p");
        if (continued) el.classList.add("cont-prev");
        el.innerHTML = N.wordsToHTML(words, start);
        inner.appendChild(el);
        if (fits()) return;

        var lh = lineHeightOf(el);
        var top = el.getBoundingClientRect().top - inner.getBoundingClientRect().top;
        var avail = colHeight + 0.5 - top;
        el.classList.add("cont-next");
        var k = maxWords(el, words, start, avail);
        var fragLines = k > start ? Math.round(el.getBoundingClientRect().height / lh) : 0;
        var totalLines = measureLines(el, words, start, lh);

        // Orphan: never leave a lone first line at the bottom of a column.
        if (k <= start || (fragLines < 2 && totalLines > 1)) {
          if (columnEmpty(el)) {
            // Nothing else in this column: we must break here anyway.
            k = Math.max(k, start + 1);
          } else {
            el.remove();
            carryOver(null);
            continue;
          }
        }
        // Widow: avoid a single line at the top of the next column.
        if (totalLines - fragLines === 1 && fragLines > 2) {
          var k2 = maxWords(el, words, start, (fragLines - 1) * lh + 0.5);
          if (k2 > start) k = k2;
        }
        el.innerHTML = N.wordsToHTML(words, start, k);
        start = k;
        continued = true;
        nextColumn();
      }
    }

    function measureLines(el, words, start, lh) {
      var saved = el.innerHTML;
      var cls = el.className;
      el.classList.remove("cont-next");
      el.innerHTML = N.wordsToHTML(words, start);
      var lines = Math.round(el.getBoundingClientRect().height / lh);
      el.innerHTML = saved;
      el.className = cls;
      return lines;
    }

    // Largest k such that words[start..k) fits into maxHeight (leaves el filled with that fragment).
    function maxWords(el, words, start, maxHeight) {
      var lo = start, hi = words.length; // invariant: words[start..lo) fits
      while (lo < hi) {
        var mid = Math.ceil((lo + hi) / 2);
        el.innerHTML = N.wordsToHTML(words, start, mid);
        if (el.getBoundingClientRect().height <= maxHeight) lo = mid;
        else hi = mid - 1;
      }
      el.innerHTML = N.wordsToHTML(words, start, lo);
      return lo;
    }

    newPage();
    items.forEach(function (item) {
      if (item.kind === "box") placeBox(item);
      else placePara(item);
    });
    return { pages: pages, count: pages.length };
  }

  var api = { buildItems: buildItems, layoutArticle: layoutArticle, diagramHTML: diagramHTML };
  root.ArticleLayout = api;
})(this);
