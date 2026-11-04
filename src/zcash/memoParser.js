// Parses `zcash-devtool wallet list-tx` text output (fixtures: tests/fixtures/list-tx*.txt).
// Observed format: a bare 64-hex txid line, then "Mined: <h> (...)" or "Unmined (...)", then
// "Output <i> (<Pool>)" blocks with "Value:", "Received by account:" / "Sent from account:" and
// "Memo: Memo::Text("<raw text>")" (inner quotes NOT escaped) or "Memo: Memo::Empty".
// Memos only appear after `wallet enhance`; before that the output block has no Memo line.

const TXID_LINE = /^([0-9a-f]{64})$/;
const MINED = /^Mined: (\d+)/;
const OUTPUT = /^Output (\d+) \((\w+)\)$/;
const VALUE = /^Value:\s+(\d+)\.(\d{8}) TAZ( \(Change\))?$/;
const MEMO_TEXT_OPEN = 'Memo: Memo::Text("';
const MEMO_TEXT_CLOSE = '")';

export function tazToZats(whole, frac) {
  return Number(whole) * 100_000_000 + Number(frac);
}

export function parseListTx(text) {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const txs = [];
  let tx = null;
  let out = null;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    let m;
    if ((m = line.match(TXID_LINE))) {
      tx = { txid: m[1], height: null, mined: false, outputs: [] };
      out = null;
      txs.push(tx);
    } else if (!tx) {
      continue;
    } else if ((m = line.match(MINED))) {
      tx.height = Number(m[1]);
      tx.mined = true;
    } else if ((m = line.match(OUTPUT))) {
      out = { index: Number(m[1]), pool: m[2], valueZats: null, change: false, received: false, memoKind: null, memo: null };
      tx.outputs.push(out);
    } else if (!out) {
      continue;
    } else if ((m = line.match(VALUE))) {
      out.valueZats = tazToZats(m[1], m[2]);
      out.change = Boolean(m[3]);
    } else if (line.startsWith("Received by account:")) {
      out.received = true;
    } else if (line.startsWith(MEMO_TEXT_OPEN)) {
      // A text memo may contain newlines; keep reading until a line ends with `")`.
      let body = lines[i].slice(lines[i].indexOf(MEMO_TEXT_OPEN) + MEMO_TEXT_OPEN.length);
      while (!body.trimEnd().endsWith(MEMO_TEXT_CLOSE) && i + 1 < lines.length) body += "\n" + lines[++i];
      body = body.trimEnd();
      out.memoKind = "text";
      out.memo = body.endsWith(MEMO_TEXT_CLOSE) ? body.slice(0, -MEMO_TEXT_CLOSE.length) : body;
    } else if (line.startsWith("Memo: Memo::")) {
      out.memoKind = line.slice("Memo: Memo::".length).split("(")[0].toLowerCase();
    }
  }
  return txs;
}

// Text memos on outputs this wallet received (excluding change). One entry per output.
export function incomingMemos(text) {
  const result = [];
  for (const tx of parseListTx(text)) {
    for (const o of tx.outputs) {
      if (o.received && !o.change && o.memoKind === "text") {
        result.push({ txid: tx.txid, height: tx.height, mined: tx.mined, output: o.index, pool: o.pool, valueZats: o.valueZats, memo: o.memo });
      }
    }
  }
  return result;
}
