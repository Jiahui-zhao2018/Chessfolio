#!/usr/bin/env node
/*
 * End-to-end check in a real browser (optional; needs Playwright:
 *   npm install --no-save playwright && npx playwright install chromium).
 *
 * Starts the local server, loads the sample article and verifies that
 *  - the page loads without console errors and lays out several A4 pages,
 *  - no diagram is split or clipped and no text overflows a column,
 *  - editing works (add blocks, FEN validation, arrows, move, delete/undo),
 *  - saving produces a file that reopens with identical content,
 *  - print-to-PDF produces A4 pages.
 * Writes screenshots and a PDF to ./check-output/ (or the folder given as argument).
 */
"use strict";
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");

let chromium;
try {
  ({ chromium } = require("playwright"));
} catch (e) {
  console.error("Playwright is not installed. Run: npm install --no-save playwright && npx playwright install chromium");
  process.exit(2);
}

const root = path.resolve(__dirname, "..");
const outDir = path.resolve(process.argv[2] || path.join(root, "check-output"));
const port = 8000 + Math.floor(Math.random() * 900);
const url = "http://localhost:" + port + "/";

let failures = 0;
function check(cond, msg) {
  if (cond) console.log("  ok  " + msg);
  else { failures++; console.log("  FAIL " + msg); }
}

async function main() {
  fs.mkdirSync(outDir, { recursive: true });
  const server = spawn(process.execPath, [path.join(root, "scripts/serve.js"), String(port)], { stdio: "ignore" });
  await new Promise(r => setTimeout(r, 600));
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ viewport: { width: 1500, height: 950 }, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [];
    page.on("console", m => { if (m.type() === "error") errors.push(m.text()); });
    page.on("pageerror", e => errors.push(String(e)));

    await page.goto(url);
    await page.waitForFunction(() => document.documentElement.dataset.fontsReady === "1");
    await page.waitForTimeout(300);

    console.log("Layout");
    const info = await page.evaluate(() => {
      const pages = [...document.querySelectorAll("#pages .page")];
      const problems = [];
      document.querySelectorAll("#pages .col").forEach((col, i) => {
        const cr = col.getBoundingClientRect();
        col.querySelectorAll(".col-inner > *").forEach(el => {
          const r = el.getBoundingClientRect();
          if (r.bottom > cr.bottom + 1) problems.push("column " + i + ": " + el.className + " overflows by " + (r.bottom - cr.bottom).toFixed(1) + "px");
        });
      });
      const ids = [...document.querySelectorAll("#pages figure[data-block]")].map(f => f.dataset.block);
      return {
        pageCount: pages.length,
        pageSize: pages[0].getBoundingClientRect().width / parseFloat(getComputedStyle(document.getElementById("preview-zoom")).zoom || 1),
        figures: ids.length,
        uniqueFigures: new Set(ids).size,
        problems,
        fontOk: document.fonts.check('12px "EB Garamond"'),
        figurines: document.querySelectorAll("#pages svg.fig").length,
        bold: document.querySelectorAll("#pages .a-moves b").length
      };
    });
    check(info.pageCount >= 2, "sample article spans " + info.pageCount + " pages");
    check(info.figures === 3 && info.uniqueFigures === 3, "each diagram appears exactly once (not split)");
    check(info.problems.length === 0, "no content overflows a column" + (info.problems.length ? ": " + info.problems.join("; ") : ""));
    check(info.fontOk, "EB Garamond font loaded");
    check(info.figurines > 10, "figurine notation rendered (" + info.figurines + " figurines)");
    check(info.bold > 10, "main-line moves are bold");
    await page.screenshot({ path: path.join(outDir, "editor.png") });

    console.log("Editing");
    // Invalid FEN shows a helpful error.
    const fenInput = page.locator("#blocks input.fen").first();
    const originalFen = await fenInput.inputValue();
    await fenInput.fill("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBN");
    const errText = await page.locator("#blocks .msg-error").first().textContent();
    check(/Rank 1.*7 squares/.test(errText), "invalid FEN explained: \"" + errText + "\"");
    await fenInput.fill(originalFen);
    check(await page.locator("#blocks .msg-error").first().isHidden(), "error clears when FEN is fixed");

    // Arrows: click two squares.
    const card = page.locator("#blocks .block").filter({ has: page.locator("input.fen") }).first();
    const before = await card.locator(".arrow-chip").count();
    await card.locator('[data-square="e4"]').click();
    await card.locator('[data-square="e6"]').click();
    check(await card.locator(".arrow-chip").count() === before + 1, "clicking two squares adds an arrow");
    await card.locator('[data-square="e4"]').click();
    await card.locator('[data-square="e6"]').click();
    check(await card.locator(".arrow-chip").count() === before, "repeating the arrow removes it");

    // Orientation flip changes the coordinates.
    await card.locator("button", { hasText: "Flip" }).click();
    const firstFile = await card.locator(".board-svg .coords text").first().textContent();
    check(firstFile === "h", "flipping puts Black at the bottom");
    await card.locator("button", { hasText: "Flip" }).click();

    // Add a text block at the end, bold it, move it up, delete, undo.
    const blockCount = await page.locator("#blocks .block").count();
    await page.locator(".inserter.always button", { hasText: "+ Text" }).click();
    const ta = page.locator("#blocks .block").last().locator("textarea");
    await ta.fill("Final words with 1.e4 and ♞.");
    await ta.evaluate(el => el.setSelectionRange(0, 5));
    await page.keyboard.press("Control+b");
    check((await ta.inputValue()).startsWith("**Final**"), "Ctrl+B wraps the selection in bold markers");
    await page.locator("#blocks .block").last().locator('button[title="Move up"]').click();
    const lastTwo = await page.evaluate(() => [...document.querySelectorAll("#blocks .block textarea")].slice(-2).map(t => t.value));
    check(lastTwo[0].startsWith("**Final**"), "move up reorders blocks");
    await page.waitForTimeout(400);
    check(await page.locator("#pages b", { hasText: "Final" }).count() === 1, "new text appears in the preview, in bold");
    await page.locator("#blocks .block").nth(blockCount - 1).locator('button[title="Delete"]').click();
    check(await page.locator("#blocks .block").count() === blockCount, "delete removes the block");
    await page.locator("#status button", { hasText: "Undo" }).click();
    check(await page.locator("#blocks .block").count() === blockCount + 1, "undo restores the block");

    // Add a diagram block.
    await page.locator(".inserter.always button", { hasText: "+ Diagram" }).click();
    await page.locator("#blocks .block").last().locator("input.fen").fill("8/8/8/4k3/8/8/4K3/8 w - - 0 1");
    await page.waitForTimeout(400);
    check(await page.locator("#pages figure").count() === 4, "new diagram appears in the preview");

    console.log("Save and reopen");
    // Use the download fallback (the native save dialog cannot be automated).
    await page.evaluate(() => { delete window.showSaveFilePicker; delete window.showOpenFilePicker; });
    const [download] = await Promise.all([page.waitForEvent("download"), page.click("#btn-save")]);
    const savedPath = path.join(outDir, "saved-article.chessfolio.json");
    await download.saveAs(savedPath);
    const saved = JSON.parse(fs.readFileSync(savedPath, "utf8"));
    check(saved.format === "chessfolio-article" && saved.blocks.length === blockCount + 2, "saved file contains all blocks");
    const exportedState = await page.evaluate(() => JSON.stringify(window.ArticleModel.normalizeArticle(JSON.parse(localStorage.getItem("chessfolio.autosave.v1")).article)));

    await page.click("#btn-sample"); // dialog-free because there are no unsaved changes
    await page.setInputFiles("#file-input", savedPath);
    await page.waitForTimeout(500);
    const reopened = await page.evaluate(() => JSON.stringify(window.ArticleModel.normalizeArticle(JSON.parse(localStorage.getItem("chessfolio.autosave.v1")).article)));
    check(reopened === exportedState, "reopened article is identical (order, formatting, FEN, orientation, arrows)");

    console.log("PDF");
    await page.click("#btn-sample");
    await page.waitForTimeout(500);
    await page.emulateMedia({ media: "print" });
    const printProblems = await page.evaluate(() => {
      const zoom = getComputedStyle(document.getElementById("preview-zoom")).zoom;
      const hidden = getComputedStyle(document.getElementById("editor")).display === "none";
      return { zoom, hidden };
    });
    check(printProblems.hidden && String(printProblems.zoom) === "1", "print view hides the editor and uses 100% scale");
    await page.screenshot({ path: path.join(outDir, "print-view.png"), fullPage: true });
    const pdfPath = path.join(outDir, "sample-article.pdf");
    await page.pdf({ path: pdfPath, preferCSSPageSize: true, printBackground: true });
    const pdf = fs.readFileSync(pdfPath, "latin1");
    const pdfPages = (pdf.match(/\/Type\s*\/Page[^s]/g) || []).length;
    check(pdfPages === info.pageCount, "PDF has " + pdfPages + " pages, same as the preview (" + info.pageCount + ")");
    const box = /\/MediaBox\s*\[\s*0 0 ([\d.]+) ([\d.]+)\s*\]/.exec(pdf);
    check(box && Math.abs(Number(box[1]) - 595.3) < 2 && Math.abs(Number(box[2]) - 841.9) < 2, "PDF pages are A4 (" + (box ? box[1] + "×" + box[2] : "?") + " pt)");

    check(errors.length === 0, "no console errors" + (errors.length ? ": " + errors.join(" | ") : ""));
  } finally {
    await browser.close();
    server.kill();
  }
  console.log(failures ? "\n" + failures + " check(s) failed." : "\nAll browser checks passed. Output in " + outDir);
  process.exit(failures ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
