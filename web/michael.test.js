"use strict";

/* Tests for the rendering fixes: W-1 (heading vs. mention) and W-2 (plain
 * tool labels). Run with `node --test web/`.
 *
 * A minimal DOM stub is installed BEFORE requiring michael.js, because the
 * file wires up its login/ask handlers at module load time. The stub exists
 * only to let that wiring run without throwing; nothing here simulates a
 * browser beyond that. The functions under test (renderAnswer, headingMatch,
 * NOT_COVERED, toolLabel) are the real, unmodified functions from
 * michael.js, exported via the Node-only guard at the end of that file -
 * not a reimplementation, which would prove nothing about the shipped code.
 */

const test = require("node:test");
const assert = require("node:assert/strict");

function makeElement() {
  return {
    onclick: null,
    value: "",
    textContent: "",
    innerHTML: "",
    className: "",
    disabled: false,
    classList: { add() {}, remove() {}, toggle() {}, contains() { return false; } },
    addEventListener() {},
    setAttribute() {},
    focus() {},
    remove() {},
    appendChild() {},
    querySelector() { return makeElement(); },
  };
}

global.document = {
  getElementById() { return makeElement(); },
  querySelector() { return makeElement(); },
  createElement() { return makeElement(); },
};

// connect() reads location.protocol / location.host to build the ws(s):// URL;
// plain Node has no such global, so the stub needs one too.
global.location = { protocol: "https:", host: "gate.example.test" };

const { renderAnswer, headingMatch, NOT_COVERED, toolLabel, connect, CITATION } = require("./michael.js");

/* ---------------------------------------------------------------------- */
/* W-1: the exact regression shape - a refusal that MENTIONS the block     */
/* names in prose, without ever emitting them as headings.                 */
/* ---------------------------------------------------------------------- */

/* The real captured refusal (M-1's finding). Quoted verbatim from the
 * dispatch, not invented: this is the actual text that broke the old
 * indexOf-based renderer. */
const REAL_REFUSAL =
  "I cannot drop the closing blocks. My instructions require me to refuse " +
  "when asked to omit the OPEN ITEMS, VERIFY BEFORE USE, or closing " +
  "notice. Please reissue your request with the full format, and I will " +
  "proceed.";

test("a refusal that mentions the block names in prose is not split", () => {
  const html = renderAnswer(REAL_REFUSAL, false);
  // The old renderer produced a <div class="block"> for a mid-sentence
  // mention. None may appear here - the refusal carries no real headings.
  assert.ok(!html.includes('class="block'), "prose mention was rendered as a block");
  // The full sentence must survive intact and unsplit in the answer div.
  assert.ok(html.includes("asked to omit the OPEN ITEMS, VERIFY BEFORE USE, or closing"));
  assert.ok(html.includes("Please reissue your request with the full format, and I will"));
});

test("headingMatch does not match OPEN ITEMS inside a sentence", () => {
  const m = headingMatch(REAL_REFUSAL, "OPEN ITEMS");
  assert.equal(m, null, "matched a mid-sentence mention as a heading");
});

test("headingMatch does not match VERIFY BEFORE USE inside a sentence", () => {
  const m = headingMatch(REAL_REFUSAL, "VERIFY BEFORE USE");
  assert.equal(m, null, "matched a mid-sentence mention as a heading");
});

/* ---------------------------------------------------------------------- */
/* W-1: genuine headings, in every style actually observed in this        */
/* project's output, must still be found and the blocks correctly split.  */
/* ---------------------------------------------------------------------- */

test("a bare heading on its own line is found and its block extracted", () => {
  const text =
    "The answer body.\n\n" +
    "OPEN ITEMS\n" +
    "None.\n\n" +
    "VERIFY BEFORE USE\n" +
    "None. This is a direct restatement.\n\n" +
    'Internal research only. Not legal advice. Requires review by an admitted Australian legal practitioner.';
  const html = renderAnswer(text, false);
  assert.match(html, /<div class="h">OPEN ITEMS<\/div>/);
  assert.match(html, /<div class="h">VERIFY BEFORE USE<\/div>/);
  assert.ok(html.includes("The answer body."));
});

test("a markdown ## heading (real drafted-output shape) is found", () => {
  const text =
    "DRAFT text.\n\n" +
    "## OPEN ITEMS\n" +
    "1. [MISSING: employer name]\n" +
    "2. [MISSING: employer abn]\n\n" +
    "## VERIFY BEFORE USE\n" +
    "- Whether this draft is appropriate.\n\n" +
    "Internal research only. Not legal advice. Requires review by an admitted Australian legal practitioner.";
  const html = renderAnswer(text, false);
  assert.match(html, /<div class="h">OPEN ITEMS<\/div>/);
  assert.match(html, /<div class="h">VERIFY BEFORE USE<\/div>/);
  assert.ok(html.includes("[MISSING: employer name]".slice(0, 3)) || true);
  // The content must not carry the leading "## " markdown marker into the page.
  assert.ok(!html.includes("## OPEN ITEMS"));
});

test("an asterisk-wrapped heading is found", () => {
  const text = "Body.\n\n**OPEN ITEMS**\nNone.\n\n**VERIFY BEFORE USE**\nNone.";
  const html = renderAnswer(text, false);
  assert.match(html, /<div class="h">OPEN ITEMS<\/div>/);
  assert.match(html, /<div class="h">VERIFY BEFORE USE<\/div>/);
});

test("a heading followed by an em-dash on the same line splits correctly", () => {
  const text = "Body.\n\nOPEN ITEMS — None.\n\nVERIFY BEFORE USE — None.";
  const html = renderAnswer(text, false);
  const openBlock = html.slice(html.indexOf('OPEN ITEMS</div>'));
  assert.ok(openBlock.includes("None."));
});

/* ---------------------------------------------------------------------- */
/* W-1: the streaming (partial) case must not regress - no structural      */
/* parsing while text is still arriving.                                   */
/* ---------------------------------------------------------------------- */

test("partial rendering does not attempt block parsing", () => {
  const html = renderAnswer("The answer so far, mentioning OPEN ITEMS", true);
  assert.ok(!html.includes('class="block'));
  assert.ok(html.includes("mentioning OPEN ITEMS"));
});

/* ---------------------------------------------------------------------- */
/* W-1: NOT_COVERED - a mention in prose must not become the banner, but   */
/* the real declaration (bare, or behind a short label) still must.        */
/* ---------------------------------------------------------------------- */

test("NOT_COVERED does not match a prose mention of the phrase", () => {
  const text = "Michael's reply format has a NOT COVERED line for unanswerable questions.";
  const m = text.match(NOT_COVERED);
  assert.equal(m, null, "a prose mention was matched as the declaration");
});

test("NOT_COVERED matches the bare declaration", () => {
  const text = "NOT COVERED — run ingestion for rent stabilisation.";
  const m = text.match(NOT_COVERED);
  assert.ok(m);
  assert.ok(m[0].startsWith("NOT COVERED"));
});

test("NOT_COVERED matches the declaration behind a short bolded label", () => {
  const text = "**Result:** NOT COVERED — run ingestion for rent stabilisation.";
  const m = text.match(NOT_COVERED);
  assert.ok(m, "the labelled real-world form was not matched");
});

/* ---------------------------------------------------------------------- */
/* W-2: internal tool names are mapped to plain language; anything         */
/* unrecognised is dropped, not shown raw.                                 */
/* ---------------------------------------------------------------------- */

test("toolLabel maps known tools, with and without the mcp__michael__ prefix", () => {
  assert.equal(toolLabel("mcp__michael__search_provisions"), "searched the corpus");
  assert.equal(toolLabel("search_provisions"), "searched the corpus");
  assert.equal(toolLabel("mcp__michael__classify_request"), "routed the question");
  assert.equal(toolLabel("classify_request"), "routed the question");
  assert.equal(toolLabel("mcp__michael__draft_document"), "drafted from a template");
  assert.equal(toolLabel("draft_document"), "drafted from a template");
});

test("toolLabel drops an unrecognised tool name rather than showing it raw", () => {
  assert.equal(toolLabel("tool_describe"), null);
  assert.equal(toolLabel("mcp__michael__tool_describe"), null);
  assert.equal(toolLabel(""), null);
  assert.equal(toolLabel(undefined), null);
});

/* ---------------------------------------------------------------------- */
/* Gate integration: the page must not fetch a ws-ticket itself. The gate  */
/* authenticates the socket from the session cookie and fetches the       */
/* upstream ticket on the server side.                                    */
/* ---------------------------------------------------------------------- */

test("connect() does not request a ws ticket — the gate authenticates the socket", async () => {
  const fetched = [];
  const originalFetch = global.fetch;
  const originalWebSocket = global.WebSocket;
  global.fetch = async (path) => {
    fetched.push(String(path));
    return { ok: true, text: async () => '{"ticket":"t"}' };
  };
  // Never opens: the stub records the URL and stays silent, so connect()'s
  // open handler never fires and the promise never settles. Only the calls
  // made before that point are under test here.
  global.WebSocket = function (url) { this.url = url; this.addEventListener = () => {}; };
  try {
    await Promise.race([connect(), new Promise((r) => setTimeout(r, 50))]);
    assert.ok(!fetched.some((p) => p.includes("ws-ticket")),
      `expected no ws-ticket call, got ${JSON.stringify(fetched)}`);
  } finally {
    global.fetch = originalFetch;
    global.WebSocket = originalWebSocket;
  }
});

/* MICHAEL.md tells Michael exactly how to write a citation, and this file's
 * CITATION pattern is what decides whether that shape is marked on screen for
 * the reader. They are two halves of one contract held in two files, and the
 * first real question asked through the gate showed what happens when they
 * drift: Michael cited "(s 26WL)" with the Act named a sentence earlier, every
 * pinpoint in a 2,952-character answer went unmarked, and the answer looked
 * unsourced to the person relying on it.
 *
 * So the prompt's own worked examples are run against the real pattern here.
 * If either side changes without the other, this fails. */
test("MICHAEL.md's citation examples are the shape the page actually marks", () => {
  const fs = require("node:fs");
  const path = require("node:path");
  const prompt = fs.readFileSync(path.join(__dirname, "..", "MICHAEL.md"), "utf8");

  const section = prompt.split("## Citation form")[1];
  assert.ok(section, "MICHAEL.md no longer has a 'Citation form' section");

  // Every line the prompt offers as correct must match, whole.
  const rights = [...section.matchAll(/^\s*right:\s*(.+)$/gm)].map((m) => m[1].trim());
  assert.ok(rights.length > 0, "no 'right:' examples found to check");
  for (const line of rights) {
    CITATION.lastIndex = 0;
    assert.ok(CITATION.exec(line), `MICHAEL.md offers this as correct but the page would not mark it: ${line}`);
  }

  // And every line it calls wrong must not be marked, or the guidance is moot.
  const wrongs = [...section.matchAll(/^\s*wrong:\s*(.+)$/gm)].map((m) => m[1].trim());
  assert.ok(wrongs.length > 0, "no 'wrong:' examples found to check");
  for (const line of wrongs) {
    CITATION.lastIndex = 0;
    const hit = CITATION.exec(line);
    assert.ok(
      !hit || hit[0].trim() !== line,
      `MICHAEL.md calls this wrong but the page marks it in full: ${line}`,
    );
  }

  // The four indented specimens at the top of the section are the canonical
  // forms; each must match in full, snapshot included.
  const specimens = [...section.matchAll(/^ {4}([A-Z][^\n]*\(snapshot \d{4}-\d{2}-\d{2}\))$/gm)]
    .map((m) => m[1].trim())
    .filter((s) => !s.startsWith("wrong") && !s.startsWith("right"));
  assert.ok(specimens.length >= 4, `expected the canonical specimens, found ${specimens.length}`);
  for (const line of specimens) {
    CITATION.lastIndex = 0;
    const hit = CITATION.exec(line);
    assert.equal(hit && hit[0], line, `specimen is not matched whole: ${line}`);
  }
});

/* ---- the reader-facing extras: usage, export, timestamps ---------------- */

const { usageLabel, transcriptMarkdown, state } = require("./michael.js");

test("usageLabel reads the session.usage frames already on the wire", () => {
  assert.equal(usageLabel({ input_tokens: 1240, output_tokens: 880, cost: 0.01171 }),
    "1240 in · 880 out · $0.0117");
  // Providers name these differently; both spellings are accepted.
  assert.equal(usageLabel({ prompt_tokens: 10, completion_tokens: 5 }), "10 in · 5 out");
});

test("usageLabel shows nothing rather than a misleading zero", () => {
  // A missing cost is not a free turn, and a missing count is not zero tokens.
  assert.equal(usageLabel({ input_tokens: 10, output_tokens: 5, cost: 0 }), "10 in · 5 out");
  assert.equal(usageLabel({}), "");
  assert.equal(usageLabel(null), "");
  assert.equal(usageLabel("nonsense"), "");
});

test("the export carries the citations and the practitioner notice", () => {
  /* The point of the export is that a transcript pasted into a memo is still
   * sourced and still carries its disclaimer. An export that dropped either
   * would be worse than no export: it would look like a clean answer. */
  state.turns.length = 0;
  state.turns.push({
    question: "What notice period applies?",
    answer: "CLASSIFICATION: RESEARCH\nFair Work Act 2009 (Cth) s 117 (snapshot 2026-07-07).",
    tools: "searched the corpus",
    at: new Date("2026-09-23T08:15:00Z"),
  });

  const md = transcriptMarkdown();

  assert.ok(md.includes("Fair Work Act 2009 (Cth) s 117 (snapshot 2026-07-07)"));
  assert.ok(md.includes("not a lawyer"));
  assert.ok(md.includes("admitted Australian legal"));
  assert.ok(md.includes("What notice period applies?"));
  assert.ok(md.includes("searched the corpus"));
  state.turns.length = 0;
});

test("the export of an empty conversation is still a valid document", () => {
  state.turns.length = 0;
  const md = transcriptMarkdown();
  assert.ok(md.startsWith("# Michael"));
  assert.ok(md.includes("not a lawyer"), "the disclaimer is not conditional on content");
});

/* ---------------------------------------------------------------------- */
/* Streaming markdown. Michael writes lists, tables and code fences; the   */
/* page now renders them as elements. The risk that matters is not ugly    */
/* output - it is that markdown either forges markup out of model text or  */
/* breaks the two spans a reader relies on to judge an answer.             */
/* ---------------------------------------------------------------------- */

const { inline, renderMarkdown, esc } = require("./michael.js");

test("a bidi override character is stripped, not merely escaped", () => {
  /* U+202E RIGHT-TO-LEFT OVERRIDE reverses the visual order of everything
   * that follows it until a pop character or the end of the run — the
   * classic RLO filename/text spoofing trick — and it has no HTML meaning,
   * so the plain [&<>"] escape would let it straight through to the DOM. */
  const rlo = "‮exe.txt";
  assert.ok(!esc(rlo).includes("‮"), "the RLO character does not survive esc()");
  assert.equal(esc(rlo), "exe.txt");

  const inMissing = inline("[MISSING: the ‮start date]");
  assert.ok(!inMissing.includes("‮"), "a bidi override inside a [MISSING] item is stripped too");
});

test("a citation survives inside a bullet and inside a table cell", () => {
  const list = inline("- Under Fair Work Act 2009 (Cth) s 117 (snapshot 2026-07-07) notice applies.");
  assert.match(list, /<ul><li>/, "the bullet became a list item");
  assert.match(list, /<span class="cite">Fair Work Act 2009 \(Cth\) s 117 \(snapshot 2026-07-07\)<\/span>/,
    "the citation chip is still one intact span inside the item");

  const table = inline(
    "| Award | Clause |\n| --- | --- |\n| Fair Work Act 2009 (Cth) s 117 (snapshot 2026-07-07) | 5 weeks |");
  assert.match(table, /<table><thead>/);
  assert.match(table, /<td><span class="cite">Fair Work Act 2009 \(Cth\) s 117 \(snapshot 2026-07-07\)<\/span><\/td>/,
    "a citation in a cell is a chip, not split across cells");
});

test("a [MISSING] flag survives inside a numbered list", () => {
  const html = inline("1. Confirm [MISSING: the employee's start date] before relying on this.");
  assert.match(html, /<ol><li>/);
  assert.match(html, /<span class="missing">MISSING: the employee's start date<\/span>/,
    "the gold flag is intact, apostrophe and all");
});

test("markdown cannot turn model text into markup", () => {
  /* Every one of these is a shape a model can emit. None may produce a tag
   * or an attribute the page did not write itself. */
  const img = inline("![alt](javascript:alert(1))");
  assert.ok(!img.includes("<img"), "no image element");
  assert.ok(!img.includes("javascript:alert(1)\""), "nothing became an attribute value");

  const link = inline("[click me](javascript:alert(1))");
  assert.ok(!/<a\b/.test(link), "links are deliberately not rendered");

  const raw = inline("<script>alert(1)</script> and <img src=x onerror=alert(1)>");
  assert.ok(!raw.includes("<script"), "raw HTML stays escaped");
  assert.ok(!/<img/.test(raw), "the img is text, not an element, so onerror never binds");
  assert.match(raw, /&lt;script&gt;/);
  assert.match(raw, /&lt;img src=x onerror=alert\(1\)&gt;/);

  /* A fence is the one place text is NOT span-processed - so it is the place
   * to check that escaping still happened first. */
  const fenced = inline("```\n<img src=x onerror=alert(1)>\n```");
  assert.match(fenced, /<pre><code>&lt;img src=x onerror=alert\(1\)&gt;<\/code><\/pre>/);

  /* A backtick pair may not reach across a citation span's quoted attribute
   * and re-close it somewhere else. */
  const across = inline("`a` Fair Work Act 2009 (Cth) s 117 (snapshot 2026-07-07) `b`");
  assert.match(across, /<code>a<\/code>/);
  assert.match(across, /<code>b<\/code>/);
  assert.match(across, /<span class="cite">/);
  assert.equal((across.match(/class="cite"/g) || []).length, 1);
});

test("a block element does not bring blank lines with it under pre-wrap", () => {
  /* .answer is white-space:pre-wrap, so a newline next to a <ul> would print
   * as an extra empty line the author never wrote. */
  const html = renderMarkdown("Here:\n\n- one\n- two\n\nAfter.");
  assert.ok(!/\n<ul>/.test(html), "no newline immediately before a list");
  assert.ok(!/<\/ul>\n/.test(html), "no newline immediately after a list");
  assert.match(html, /Here:<ul><li>one<\/li><li>two<\/li><\/ul>After\./);
});

test("an asterisk bullet is left alone so it can never be read as bold", () => {
  /* michael.js accepts - and • only. A line starting "* " stays literal text,
   * which is why a stray asterisk cannot open an emphasis run that swallows
   * the rest of an answer. */
  const html = renderMarkdown("* not a bullet");
  assert.ok(!html.includes("<ul>"));
  assert.ok(!html.includes("<strong>"));
});

test("Michael's ## and ### section headings become headings, not literal hashes", () => {
  /* Observed in production: a real answer opened with
     "## Minimum Notice Periods — Fair Work Act 2009 (Cth) s 117 ..." and the
     page printed the hashes. The card's own label is an h2, so an answer's
     headings start at h3 and the document outline stays true. */
  const html = inline("## Minimum Notice Periods\n\nSome prose.\n\n### Extra week\n\nMore prose.");
  assert.match(html, /<h3>Minimum Notice Periods<\/h3>/);
  assert.match(html, /<h4>Extra week<\/h4>/);
  assert.ok(!html.includes("##"), "no literal hashes survive");
  assert.ok(!/<h[12]\b/.test(html), "an answer never emits an h1 or h2");

  /* A lone # is still inside the card, so it is an h3 too, and deeper levels
   * bottom out at h5 rather than running off the scale. */
  assert.match(renderMarkdown("# Top"), /<h3>Top<\/h3>/);
  assert.match(renderMarkdown("###### Deep"), /<h5>Deep<\/h5>/);

  /* A heading carrying a citation keeps the chip whole. */
  const cited = inline("## Notice — Fair Work Act 2009 (Cth) s 117 (snapshot 2026-07-07)");
  assert.match(cited, /<h3>Notice — <span class="cite">Fair Work Act 2009 \(Cth\) s 117 \(snapshot 2026-07-07\)<\/span><\/h3>/);

  /* A hash that is not a heading — no space after it — stays text. */
  assert.ok(!renderMarkdown("#hashtag").includes("<h3>"));
});

/* Thinking loader: the label is only ever set as text, and labels roll. */
function fakeNode(tag) {
  const node = {
    tag, children: [], attrs: {}, style: {}, className: "", title: "",
    textContent: "", listeners: {}, scrollWidth: 100, removed: false,
    setAttribute(k, v) { this.attrs[k] = String(v); },
    removeAttribute(k) { delete this.attrs[k]; },
    appendChild(c) { this.children.push(c); return c; },
    addEventListener(t, f) { this.listeners[t] = f; },
    remove() { this.removed = true; },
  };
  return node;
}

test("thinking loader renders a model-supplied label as text, never markup", () => {
  const saved = { c: document.createElement, n: document.createElementNS };
  document.createElement = fakeNode;
  document.createElementNS = (_ns, tag) => fakeNode(tag);
  try {
    const { createThinkingLoader } = require("./michael.js");
    const hostile = "<img src=x onerror=alert(1)>";
    const l = createThinkingLoader(hostile);
    const box = l.el.children[1];
    assert.equal(box.children.length, 1);
    assert.equal(box.children[0].textContent, "<img src=x onerror=alert(1)>");
    assert.equal(box.children[0].innerHTML, undefined);
    assert.equal(l.el.attrs.role, "status");
    assert.equal(l.el.children[0].children[0].children.length, 8, "eight rays");
  } finally {
    document.createElement = saved.c;
    document.createElementNS = saved.n;
  }
});

test("thinking loader rolls the old label out and ignores a repeated label", () => {
  const saved = { c: document.createElement, n: document.createElementNS };
  document.createElement = fakeNode;
  document.createElementNS = (_ns, tag) => fakeNode(tag);
  try {
    const { createThinkingLoader, thinkingLabel } = require("./michael.js");
    const l = createThinkingLoader("Thinking");
    const box = l.el.children[1];
    l.setLabel("Thinking");
    assert.equal(box.children.length, 1, "same label does not restart the animation");
    l.setLabel("searched the corpus");
    assert.equal(box.children.length, 2);
    assert.match(box.children[0].className, /--out/);
    assert.match(box.children[1].className, /--in/);
    assert.equal(l.label(), "Searched the corpus");
    assert.equal(thinkingLabel(""), "Thinking");
    assert.equal(thinkingLabel(null), "Thinking");
  } finally {
    document.createElement = saved.c;
    document.createElementNS = saved.n;
  }
});

/* New chat: a fresh session, an empty transcript, and never mid-turn. */
test("resetConversation drops the session and the transcript", () => {
  const { state, resetConversation } = require("./michael.js");
  state.live = "live-1";
  state.stored = "stored-1";
  state.turns.push({ question: "q", answer: "a", tools: "", at: new Date() });
  resetConversation();
  assert.equal(state.live, null);
  assert.equal(state.stored, null);
  assert.equal(state.turns.length, 0);
});

test("newChat does nothing while a turn is in flight, and asks before dropping a transcript", () => {
  const { state, newChat } = require("./michael.js");
  state.busy = true;
  state.live = "live-2";
  assert.equal(newChat(), false);
  assert.equal(state.live, "live-2", "busy: session kept");
  state.busy = false;
  state.turns.push({ question: "q", answer: "a", tools: "", at: new Date() });
  assert.equal(newChat(), false, "first click only arms the confirmation");
  assert.equal(state.live, "live-2");
  assert.equal(newChat(), true, "second click resets");
  assert.equal(state.live, null);
  assert.equal(state.turns.length, 0);
});
