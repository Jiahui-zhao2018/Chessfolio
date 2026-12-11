/*
 * Sample article shown on first start ("Load sample" restores it).
 * Works in the browser (window.SAMPLE_ARTICLE) and in Node (module.exports).
 */
(function (root) {
  "use strict";

  var SAMPLE_ARTICLE = {
    format: "chessfolio-article",
    version: 1,
    title: "A Night at the Opera",
    subtitle: "Paul Morphy and the art of rapid development",
    author: "Chessfolio sample article",
    settings: {
      figurines: true,
      boldMainLine: true,
      boardStyle: "gray",
      coordinates: true,
      fontSize: 10.5,
      pageNumbers: true,
      runningHead: true
    },
    blocks: [
      {
        id: "s01", type: "text", style: "paragraph",
        text: "Few games have been reprinted as often as the one Paul Morphy played in 1858 in a box at the Paris Opera, against the Duke of Brunswick and Count Isouard, who consulted together. It is short, it is brilliant, and above all it is *instructive*: every move illustrates a principle that club players still need today."
      },
      {
        id: "s02", type: "text", style: "paragraph",
        text: "In this article the main line is printed in **bold** and the analysis in ordinary type. Moves use figurine notation, so Nf3 is printed with a knight symbol; you can also type piece symbols such as ♘ or ♛ directly into the text."
      },
      { id: "s03", type: "text", style: "heading", text: "The opening" },
      {
        id: "s04", type: "moves",
        text: "1.e4 e5 2.Nf3 d6 {The Philidor Defence, solid but somewhat passive.} 3.d4 Bg4?! {Pinning the knight looks active, but the bishop will soon be exchanged and Black falls behind in development.} (3...exd4 {is the main line today.}) 4.dxe5 Bxf3 (4...dxe5? 5.Qxd8+ Kxd8 6.Nxe5 {wins a pawn and attacks f7.}) 5.Qxf3 dxe5 6.Bc4 Nf6 7.Qb3!"
      },
      {
        id: "s05", type: "diagram",
        fen: "rn1qkb1r/ppp2ppp/5n2/4p3/2B1P3/1Q6/PPP2PPP/RNB1K2R b KQkq - 3 7",
        orientation: "white",
        arrows: [
          { from: "b3", to: "f7", color: "black" },
          { from: "b3", to: "b7", color: "black" }
        ],
        caption: "Position after 7.Qb3! — a double attack on f7 and b7.",
        size: 100,
        showTurn: true
      },
      {
        id: "s06", type: "text", style: "paragraph",
        text: "The queen and bishop combine against the weak point f7, while the pawn on b7 is also attacked. Black can only defend one of them comfortably."
      },
      {
        id: "s07", type: "moves",
        text: "7...Qe7 8.Nc3 {Morphy prefers development to material.} (8.Qxb7 Qb4+ {would force the exchange of queens, after which White's lead in development counts for much less.}) 8...c6 9.Bg5 b5? {Trying to drive away the bishop, but this only opens lines towards the black king.} 10.Nxb5! cxb5 11.Bxb5+ Nbd7 12.O-O-O Rd8"
      },
      { id: "s08", type: "text", style: "heading", text: "The decisive combination" },
      {
        id: "s09", type: "diagram",
        fen: "3rkb1r/p2nqppp/5n2/1B2p1B1/4P3/1Q6/PPP2PPP/2KR3R w k - 3 13",
        orientation: "white",
        arrows: [
          { from: "d1", to: "d7", color: "black" },
          { from: "b5", to: "d7", color: "gray" },
          { from: "g5", to: "f6", color: "gray" }
        ],
        caption: "White to move. Every white piece is in play; the knight on d7 is pinned twice.",
        size: 100,
        showTurn: true
      },
      {
        id: "s10", type: "text", style: "paragraph",
        text: "Count the pieces that take part in the attack: White has *all* of them, Black's kingside is still asleep. In such positions a sacrifice is rarely a gamble — it is simply the fastest way to cash in on the lead in development."
      },
      {
        id: "s11", type: "moves",
        text: "13.Rxd7! Rxd7 14.Rd1 Qe6 {Unpinning the knight, but too late.} 15.Bxd7+ Nxd7 16.Qb8+!! {The famous queen sacrifice.} Nxb8 17.Rd8# 1-0"
      },
      {
        id: "s12", type: "diagram",
        fen: "1n1Rkb1r/p4ppp/4q3/4p1B1/4P3/8/PPP2PPP/2K5 b k - 1 17",
        orientation: "black",
        arrows: [
          { from: "d1", to: "d8", color: "red" },
          { from: "g5", to: "d8", color: "gray" }
        ],
        caption: "The final position, seen from Black's side: the rook, protected by the bishop, gives mate.",
        size: 90,
        showTurn: false
      },
      { id: "s13", type: "text", style: "heading", text: "Lessons" },
      {
        id: "s14", type: "text", style: "paragraph",
        text: "**1. Develop with tempo.** Each of Morphy's developing moves created a threat: 6.Bc4 and 7.Qb3 against f7, 9.Bg5 against the pinned knight."
      },
      {
        id: "s15", type: "text", style: "paragraph",
        text: "**2. Open lines when you are ahead in development.** The sacrifice 10.Nxb5! made sense only because White's rooks could reach the open d-file immediately after 12.O-O-O."
      },
      {
        id: "s16", type: "text", style: "paragraph",
        text: "**3. Calculate forcing moves first.** Checks, captures and threats — 13.Rxd7!, 15.Bxd7+ and 16.Qb8+!! — leave the opponent no time to bring the rook on h8 or the bishop on f8 into the game."
      },
      {
        id: "s17", type: "text", style: "paragraph",
        text: "*Try it yourself:* edit any block on the left, add a diagram by pasting a FEN, click two squares on the board editor to draw an arrow, and use **Export PDF** to print the article."
      }
    ]
  };

  if (typeof module !== "undefined" && module.exports) module.exports = SAMPLE_ARTICLE;
  else root.SAMPLE_ARTICLE = SAMPLE_ARTICLE;
})(this);
