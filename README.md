# Chessfolio

Chessfolio is a browser app for writing chess articles that look like a printed chess book: A4 pages, two justified columns, a serif typeface, figurine notation, and diagrams placed between paragraphs. You can export the result to PDF with the browser's print dialog.

It runs entirely on your computer. There's no account, no backend and no internet connection, and the font and piece artwork are bundled.

![The editor on the left and the A4 preview on the right](examples/screenshot.png)

See [`examples/sample-article.pdf`](examples/sample-article.pdf) for a PDF exported from the built-in sample article.

---

## Starting the app

You need a desktop browser. Chrome, Edge, Firefox and Safari all work, and Chrome or Edge give the best PDF results.

**Option A: open the file directly.** Double-click `index.html`, or drag it into a browser window. You don't need to install anything.

**Option B: run the local server** (needs [Node.js](https://nodejs.org) 18 or newer):

```bash
npm start
```

Then open <http://localhost:8080/>. To use a different port, run `npm start -- 8081`. The server has no dependencies, so you don't need `npm install`.

The first time you start the app, it opens a sample article ("A Night at the Opera") that uses every feature. Click **Load sample** at any time to bring it back.

---

## Writing an article

The screen has two halves. On the left you edit the article as a list of blocks. On the right you see a live preview of the A4 pages.

### Article settings
The **Article** panel at the top holds the title, subtitle and author, which appear across both columns on page 1. It also has these settings:

- text size
- board style: grey squares, classic hatched squares, or light wood
- figurine notation on or off
- main line in bold on or off
- board coordinates on or off
- page numbers on or off
- running title at the top of pages 2 and later on or off

### Blocks
- **Add** a block with the **+ Text / + Moves / + Diagram** buttons at the end of the list. To insert a block between two others, hover over the gap between them.
- **Reorder** a block with ↑ and ↓. Use ⧉ to **duplicate** it and ✕ to **delete** it. After a delete, an **Undo** button appears for a few seconds in the toolbar.
- Click any paragraph or diagram in the preview to jump to its block in the editor.

### Text blocks
- Choose **Paragraph** or **Heading** in the block header.
- Formatting:
  - `**bold**`, or select text and press the **B** button or Ctrl/⌘+B
  - `*italic*`, or the **I** button or Ctrl/⌘+I
  - Write `\*` for a literal asterisk.
- Each new line starts a new paragraph.
- Chess notation:
  - Moves typed in text, such as `12.Nf3`, `Qxd7+` or `e8=Q`, print with figurines (♘f3) automatically.
  - The toolbar inserts piece symbols (♔ ♕ ♖ ♗ ♘ ♙ ♚ ♛ ♜ ♝ ♞ ♟), which print as figurines.
  - It also inserts move and evaluation symbols: `! ? !! ?? !? ?! ± ∓ ⩲ ⩱ = ∞ +− −+`.

### Moves blocks
Type the moves in standard PGN-style algebraic notation:

```
1.e4 e5 2.Nf3 d6 {The Philidor Defence.} 3.d4 Bg4?! (3...exd4 {is the main line.}) 4.dxe5 $1 +=
```

| You type | Printed as |
|---|---|
| `1.e4 e5 2.Nf3` | main-line moves in **bold**, with figurines |
| `{text}` | a comment in ordinary type (bold and italic markup work here too) |
| `( … )` | a variation in brackets, not bold. Nested variations use `[ … ]` |
| `!`, `?!`, `$1`…`$146` | move and position annotations (NAGs) |
| `+=` `=+` `+/-` `-/+` `+-` `-+` `~` | ⩲ ⩱ ± ∓ +− −+ ∞ |
| `0-0`, `O-O-O` | castling |
| `1-0`, `0-1`, `1/2-1/2` | the result |

The app numbers moves itself. A black move that follows a comment or variation automatically gets `12…`. Anything it doesn't recognise is printed as written and listed as a warning under the block. Moves are not checked for legality.

### Diagram blocks
- **FEN:** paste a FEN string, or click **Start position**. You can omit the fields after the piece placement. An invalid FEN is outlined in red, with a message that says exactly what is wrong, for example: *Rank 1 ("RNBQKBN") describes 7 squares; every rank must describe exactly 8.*
- **Orientation:** choose *White at bottom* or *Black at bottom*, or click **⇅ Flip**. The coordinates follow the orientation.
- **Arrows:**
  - To add an arrow, click a start square, then an end square on the board in the editor. The start square is outlined in red while you choose the end square.
  - To remove an arrow, draw it again, or click ✕ on its chip.
  - **Clear all arrows** removes every arrow on the board.
  - Pick a colour first: black (the default and best for printing), grey, red, blue or green. Arrows have a white edge, so they stay visible on dark pieces and squares in black-and-white print.
- **Size:** 60–100% of the column width.
- **Side-to-move marker:** an optional small white or black square next to the board.
- **Caption:** printed in italics under the diagram. Bold, italic and figurines work here too.

### Layout rules
- Content flows down the left column, then the right column, then onto the next page.
- Paragraphs and move blocks can break between words across columns and pages. The app avoids leaving a single line on its own at the bottom or top of a column.
- Diagrams are **never split**. If a diagram doesn't fit, it moves to the top of the next column, so some white space can be left behind.
- A heading always stays with the block that follows it.

---

## Exporting a PDF

1. Click **Export PDF**, or press Ctrl/⌘+P.
2. In the print dialog, choose **Save as PDF** (in Chrome or Edge, *Destination → Save as PDF*; in Safari, the *PDF* menu).
3. Check these settings:
   - Paper size **A4**
   - Scale **100%** / *Default*
   - Margins **Default** or **None**. The page margins are built into the layout, so don't add more.
   - In Chrome, *Headers and footers* has no effect because the pages have no printer margin.
4. Save.

Only the pages print, at full size, exactly as the preview shows them. The browser checks found no difference in line breaks between the screen and the PDF.

---

## Saving and reopening

- **Save** (Ctrl/⌘+S) writes the whole article to a `.chessfolio.json` file. The file includes:
  - the block order
  - text with its formatting
  - FEN positions, orientation, arrows, captions and sizes
  - all settings
- In Chrome and Edge you choose where to save, and later saves update the same file. Other browsers download the file to your Downloads folder.
- **Save as…** always asks for a new name.
- **Open…** (Ctrl/⌘+O) reopens a saved file. You can also drag a saved file onto the window.
- The app also keeps an automatic copy of your work in the browser (local storage), so reloading the page doesn't lose anything. This copy isn't a backup, so save your file regularly.

An example file is in [`examples/sample-article.chessfolio.json`](examples/sample-article.chessfolio.json).

### File format (version 1)

```json
{
  "format": "chessfolio-article",
  "version": 1,
  "title": "…", "subtitle": "…", "author": "…",
  "settings": { "figurines": true, "boldMainLine": true, "boardStyle": "gray",
                "coordinates": true, "fontSize": 10.5, "pageNumbers": true, "runningHead": true },
  "blocks": [
    { "id": "…", "type": "text", "style": "paragraph", "text": "Some **bold** text" },
    { "id": "…", "type": "moves", "text": "1.e4 e5 {comment} (1...c5)" },
    { "id": "…", "type": "diagram", "fen": "…", "orientation": "white",
      "arrows": [{ "from": "e2", "to": "e4", "color": "black" }],
      "caption": "…", "size": 100, "showTurn": true }
  ]
}
```

---

## Checks

```bash
npm test
```

This runs the unit tests (Node's built-in test runner), which cover:

- FEN validation and error messages
- inline formatting, figurines and typographic quotes
- movetext parsing and move numbering
- board rendering and orientation
- saving and loading files
- the sample article

The optional browser check needs Playwright:

```bash
npm install --no-save playwright && npx playwright install chromium
```

```bash
npm run test:browser
```

It drives the real app in headless Chromium and checks that:

- the layout has no overflow and no split diagrams
- FEN errors, arrows, flip, bold, move, delete and undo all work
- a saved file reopens identically
- the printed PDF has the same number of A4 pages as the preview

It writes screenshots and a PDF to `check-output/`.

---

## Project layout

```
index.html              the app
css/article.css         page and print typography (shared by preview and PDF)
css/app.css             editor interface and print rules
css/fonts.css           EB Garamond embedded as data URIs (generated)
js/fen.js               FEN parsing and validation
js/notation.js          bold/italic markup, figurines, movetext parsing
js/board.js             SVG diagram rendering and arrows
js/pieces.js            piece artwork
js/model.js             article data model and file format
js/layout.js            two-column A4 pagination engine
js/app.js               the editor
js/sample.js            the sample article
scripts/serve.js        dependency-free local web server
scripts/build-fonts.js  regenerates css/fonts.css from fonts/
scripts/browser-check.js end-to-end check (Playwright)
tests/                  unit tests
```

## Credits and licences

- **Chess pieces:** the "cburnett" set by Colin M.L. Burnett, as distributed by lichess.org, licensed under [GPLv2+](https://www.gnu.org/licenses/gpl-2.0.txt). The artwork is in `js/pieces.js`.
- **Typeface:** [EB Garamond](https://github.com/octaviopardo/EBGaramond12), licensed under the SIL Open Font License 1.1 (see `fonts/OFL-EB-Garamond.txt`).
