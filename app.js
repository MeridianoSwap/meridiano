/* Meridiano · módulo real (bridge CCTP vía Circle Bridge Kit + swap vía LI.FI). Sin servidor, sin compilar. */
'use strict';
const CFG = Object.assign({
  network: 'testnet', feeRecipient: '', feePct: 0.001, swapLive: false, lifiIntegrator: '', lifiFee: 0, lifiApiKey: '', walletConnectId: '', solanaLive: false, solRpc: 'https://solana-rpc.publicnode.com', feeExempt: [],
  // Primero las copias alojadas en este dominio (/vendor, versiones fijas; se generan con vendor.ps1). Si no existen, CDN como respaldo.
  kitUrls: ['/vendor/bridge-kit.js'],
  adapterUrls: ['/vendor/adapter-viem-v2.js'],
  solanaUrls: ['/vendor/solana-web3.js'],
  lifiBase: 'https://li.quest/v1'
}, window.MER_CONFIG || {});
const UI = window.UI, $ = UI.$, TEST = CFG.network !== 'mainnet';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const isAddr = a => /^0x[0-9a-fA-F]{40}$/.test(a || '');
// Keccak-256 (para validar el checksum EIP-55 de las direcciones que se pegan)
const keccak256 = (() => { const M = (1n << 64n) - 1n, RC = [], R = [[0, 36, 3, 41, 18], [1, 44, 10, 45, 2], [62, 6, 43, 15, 61], [28, 55, 25, 21, 56], [27, 20, 39, 8, 14]];
  { let r = 1n; for (let i = 0; i < 24; i++) { let c = 0n; for (let j = 0; j < 7; j++) { if (r & 1n) c |= 1n << BigInt((1 << j) - 1); r = r & 0x80n ? (r << 1n) ^ 0x71n : r << 1n; r &= 0xffn; } RC.push(c); } }
  const rol = (x, n) => n ? ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M : x;
  const f = A => { for (let r = 0; r < 24; r++) { const C = [], B = []; for (let x = 0; x < 5; x++) C[x] = A[x] ^ A[x + 5] ^ A[x + 10] ^ A[x + 15] ^ A[x + 20];
    for (let x = 0; x < 5; x++) { const D = C[(x + 4) % 5] ^ rol(C[(x + 1) % 5], 1); for (let y = 0; y < 25; y += 5) A[y + x] ^= D; }
    for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) B[y + 5 * ((2 * x + 3 * y) % 5)] = rol(A[x + 5 * y], R[x][y]);
    for (let y = 0; y < 25; y += 5) for (let x = 0; x < 5; x++) A[y + x] = B[y + x] ^ (~B[y + (x + 1) % 5] & M & B[y + (x + 2) % 5]);
    A[0] ^= RC[r]; } };
  return bytes => { const rate = 136, p = [...bytes]; p.push(1); while (p.length % rate) p.push(0); p[p.length - 1] |= 0x80; const A = Array(25).fill(0n);
    for (let o = 0; o < p.length; o += rate) { for (let i = 0; i < rate / 8; i++) { let v = 0n; for (let k = 7; k >= 0; k--) v = (v << 8n) | BigInt(p[o + i * 8 + k]); A[i] ^= v; } f(A); }
    let h = ''; for (let i = 0; i < 4; i++) for (let k = 0; k < 8; k++) h += ((A[i] >> BigInt(8 * k)) & 0xffn).toString(16).padStart(2, '0'); return h; }; })();
// Dirección EVM válida: formato correcto, no nula y, si mezcla mayúsculas y minúsculas, con checksum EIP-55 correcto
const evmAddrOk = v => { if (!/^0x[0-9a-fA-F]{40}$/.test(v) || /^0x0{40}$/i.test(v)) return false; const b = v.slice(2); if (b === b.toLowerCase() || b === b.toUpperCase()) return true;
  const h = keccak256(new TextEncoder().encode(b.toLowerCase())); for (let i = 0; i < 40; i++) { const c = b[i]; if (/[a-f]/i.test(c) && (parseInt(h[i], 16) >= 8) !== (c === c.toUpperCase())) return false; } return true; };

// SHA-256 síncrono (UTF-8): la lista de direcciones exentas se guarda en config.js solo como hashes
const sha256 = (m => { const K = []; for (let n = 2, c = 0; c < 64; n++) { let p = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; } if (p) { K[c++] = (Math.cbrt(n) % 1) * 4294967296 | 0; } }
  const rr = (x, n) => (x >>> n) | (x << (32 - n));
  return str => { const b = [...new TextEncoder().encode(str)], l = b.length * 8; b.push(0x80); while (b.length % 64 !== 56) b.push(0); for (let i = 7; i >= 0; i--) b.push(i > 3 ? 0 : (l >>> (i * 8)) & 255);
    let H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    for (let o = 0; o < b.length; o += 64) { const w = []; for (let i = 0; i < 16; i++) w[i] = (b[o + 4 * i] << 24) | (b[o + 4 * i + 1] << 16) | (b[o + 4 * i + 2] << 8) | b[o + 4 * i + 3];
      for (let i = 16; i < 64; i++) { const s0 = rr(w[i - 15], 7) ^ rr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rr(w[i - 2], 17) ^ rr(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
      let [a, c, d, e, f, g, h, j] = H;
      for (let i = 0; i < 64; i++) { const t1 = (j + (rr(f, 6) ^ rr(f, 11) ^ rr(f, 25)) + ((f & g) ^ (~f & h)) + K[i] + w[i]) | 0, t2 = ((rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & c) ^ (a & d) ^ (c & d))) | 0; j = h; h = g; g = f; f = (e + t1) | 0; e = d; d = c; c = a; a = (t1 + t2) | 0; }
      H = [a, c, d, e, f, g, h, j].map((x, i) => (H[i] + x) | 0); }
    return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join(''); }; })();
const EXEMPT = new Set((CFG.feeExemptHash || []).map(a => String(a).toLowerCase()));
const isExempt = a => !!a && EXEMPT.has(sha256(String(a).toLowerCase()));
const FEE_CFG = isAddr(CFG.feeRecipient) && CFG.feePct > 0;
let FEE_ON = FEE_CFG;                       // se recalcula al conectar: false si la wallet está exenta
let WAIVED_ = false;
let SWFEE = CFG.lifiIntegrator && CFG.lifiFee > 0 ? CFG.lifiFee : 0;
function syncFee(a) { const ex = isExempt(a); FEE_ON = FEE_CFG && !ex; SWFEE = ex ? 0 : (CFG.lifiIntegrator && CFG.lifiFee > 0 ? CFG.lifiFee : 0); UI.setFee(FEE_ON ? CFG.feePct : 0); WAIVED_ = ex && (FEE_CFG || (CFG.lifiIntegrator && CFG.lifiFee > 0)); UI.setWaived(WAIVED_); }
syncFee(null);

/* ---------- textos ---------- */
const L = { en: {
    wNone2: 'No wallet detected here. Install one below, or open this page inside your wallet app.',
    wNeedSol: 'Connect a Solana wallet (top right) to sell on Solana.', wNeedEvm: 'Connect an EVM wallet (top right) to sell on this network.', wNeedDSol: 'Connect a Solana wallet, or tick “Send to another wallet” and paste a Solana address.', wNeedDEvm: 'Connect an EVM wallet, or tick “Send to another wallet” and paste an 0x address.', solTokNo: 'On Solana you can trade SOL, USDC, USDT or a token from your wallet.', rcPhSol: 'Solana address…', wSolH: 'Solana', wSolNone: 'No Solana wallet detected. Install Phantom, Solflare or Backpack.',
    wAcct: 'Connected wallet', wCopy: 'Copy address', wCopied: 'Copied', wDisc: 'Disconnect', wSwitch: 'Connect another wallet',
    wTitle: 'Connect a wallet', wDet: 'Detected on this device', wMore: 'More wallets', wNone: 'No wallet detected here. Install one below, or open this page inside your wallet app.', wInstall: 'Install', wOpen: 'Open app', wBrowser: 'Browser wallet', wClose: 'Close', wWc: 'WalletConnect', wWcD: 'Scan a QR code with a mobile wallet',
    wtYour: 'Your tokens', wtScan: 'Detecting your tokens…', wtAll: 'All tokens',
    fxU: 'USDC transfer',
    fxS: 'Swap & bridge',
    fxL: 'Limit orders',
    fxMerL: 'of the amount you receive, only when the order fills. Nothing is charged if it never fills.',
    fxGasLV: 'Included',
    fxGasLD: 'The fill is paid for by the network’s solvers. You only pay gas for the one-time token approval.',
    fxCanc: 'Cancelling an order',
    fxCancD: 'Meridiano charges nothing to cancel.',
    fxExL: 'Sell tokens worth {a} USD at your limit price → when it fills, the Meridiano fee of {f} USD is taken from what you receive.',
    fxMer: 'Meridiano fee',
    fxMerU: 'of the amount. Added on top: the recipient gets the full amount.',
    fxMerS: 'of the amount you send. Already reflected in the quote you see.',
    fxCirS: 'Circle fee · Standard',
    fxFree: 'Free',
    fxCirSd: 'Waits for source-chain confirmations.',
    fxCirF: 'Circle fee · Fast',
    fxCirFv: 'From 0.01 %',
    fxCirFd: 'Set by Circle for each network. Shown before you sign.',
    fxRoute: 'Route costs (DEX and bridge)',
    fxRouteV: 'In the quote',
    fxRouteD: 'Already included in the amount you receive.',
    fxGas: 'Network gas',
    fxGasV: 'Variable',
    fxGasD: 'Paid to the network. Estimated by your wallet when you sign.',
    fxEx: 'Example',
    fxExU: 'Send {a} USDC → Meridiano fee {f} USDC → you sign {t} USDC. The recipient gets {r} USDC.',
    fxExS: 'Swap {a} USD of tokens → Meridiano fee {f} USD, already inside the quote.',
    rcLabel: 'Send to another wallet?', rcPh: '0x… destination wallet', rcNote: 'USDC will be minted to this address on {n}. Check it carefully: transfers cannot be reversed. Do not use an exchange address unless it supports USDC on that network.', rcBad: 'Paste a valid destination address (0x followed by 40 characters).', rcTo: 'To: {a}',
    rcNoteS: 'The tokens will be sent to this address on {n}. Check it carefully: transfers cannot be reversed. Do not use an exchange address unless it supports that token on that network.',
    gasSpd:'Gas speed', gMkt:'Market', gMktD:'Standard speed', gAgg:'Aggressive', gAggD:'Faster inclusion', gCus:'Custom settings', gMax:'Max fee (Gwei)', gTip:'Priority fee (Gwei)', gGas:'Gas price (Gwei)', gLow:'Max fee is below the current network fee: the transaction may not confirm.', gHigh:'Very high fee: you would pay far more than needed.', gNA:'Set speed in your wallet', gAuto:'Wallet', priceL: 'Price', gasL: 'Network gas', gasEst: '{v}', slipAuto: 'Auto', slipC: 'Custom %', slipHigh: 'High slippage: you may receive much less than quoted.', refreshQ: 'Refresh quote',
    onNet: 'on {n}', mpNet: 'Network', mpTok: 'Token',
    thDark: 'Dark mode', thLight: 'Light mode',
    tokList: 'Loading tokens from LI.FI…', tokMore: 'Showing {n} of {m}. Type to search the rest.',
    hAll: 'All', hUsdc: 'USDC', hSw: 'Swaps and bridges', hKU: 'USDC transfer', hKS: 'Swap', hKX: 'Swap and bridge', hKB: 'Bridge', hPend: 'In progress', hFail: 'Failed', hEmpty: 'No operations yet. Your USDC transfers, swaps and bridges will appear here.', hNote: 'Transfers, swaps and bridges made from this browser, plus your wallet’s LI.FI transfers when available.', hView: 'View', hTo: 'To {a}',
    addTok: 'Add token {a}', tokLoad: 'Looking up the token…', tokNone: 'Token not found on this network', tokCustom: 'Custom token {s} ({a}) on {n}. Anyone can create a token with any name: verify the contract before swapping.', tokWrongNet: 'The selected token belongs to {n}. Choose the matching network or another token.',
    balLowT: 'Not enough {s} on {n}: you have {b}.',
    balLow: 'Not enough USDC on {n}: you have {b}.',
    noWallet: 'No wallet found. Install MetaMask (or another EVM wallet) and reload.',
    rejected: 'You rejected the request in your wallet. Nothing was sent.',
    sol: 'Solana is not enabled in this prototype yet (needs a Solana wallet). Choose an EVM network.',
    noChain: '{c} is not available on {n} in the Circle kit.',
    load: 'Could not load the Circle module from the CDN. Check your connection and try again.',
    fail: 'The transfer stopped: {m}',
    failRetry: 'Funds already burned are safe: retry resumes from the failed step.',
    retry: 'Retry transfer', done: 'Transfer completed.', txs: 'Transactions: {t}',
    s1: 'Waiting for your signatures…', s2: 'Waiting for Circle’s attestation…', s3: 'Minting on destination…',
    qNeed: 'Connect your wallet to get a live quote.', qLoad: 'Getting the best route…',
    qLimit: 'LI.FI’s free request limit was reached. Quotes resume in about {m} min. Your USDC bridge is not affected.',
    qNoRoute: 'No route found for this pair and amount. Try another amount or token.',
    qErr: 'Could not get a quote right now ({m}). Try again in a moment.',
    qSol: 'Solana swaps are not enabled in this prototype yet. Choose an EVM network.',
    qOnly: 'Quote only (execution off)',
    pegUsdc: "USDC on {n} is not issued by Circle: it is a version issued by a third party or a bridge.",
    swSwitch: 'Add that network to your wallet and try again.',
    stApT:'Approve {a}', stApD:'Lets the router use exactly this amount, once.', stSwT:'Swap {a} for {b}', stSwD:'On {c}, through {t}.', stBrT:'Bridge {a} to {c}', stBrD:'From {f} to {c}, through {t}. Can take a few minutes.', stSameT:'Swap {a} for {b}', stArT:'Receive {b} on {c}', stArD:'Delivered to {w}.', stMine:'your address', stThat:'the address you entered', swApprove: 'Approving the token in your wallet…', swSign: 'Confirm the swap in your wallet…', swWait: 'Waiting for confirmation on the network…', swBridge: 'Funds are on their way to the destination network…',
    swFail: 'The operation failed: {m}', swVet: 'The route returned by the provider failed a safety check (unexpected contract, network or amount). Nothing was signed. Refresh the quote and try again.', swOk: 'Swap completed.', swOld: 'The quote expired. We refreshed it: review it and confirm again.',
    ovr: {
      demo: 'Testnet prototype: moves test USDC with no value. Get some free at faucet.circle.com. Not affiliated with Circle.',
      histD: 'Your transfers made from this browser.',
      findOk: 'Resuming by hash arrives in the next phase. While this tab stays open, use “Retry transfer” on the progress screen.',
      swNote: 'Live quotes from LI.FI on real networks. In this prototype, execution is off unless enabled in config.js.',
      done: 'Transfer completed.', swDone: 'Swap completed.'
    }
  } };
['es','ru','zh','pt','fr','de','it','tr','vi','id','ja','ko','hi'].forEach(l => { L[l] = {}; });/*/I18N+*/
// Diccionarios por idioma: se cargan bajo demanda desde i18n/<idioma>.js (ver index.html)
/* LM-I18N-BEGIN */Object.assign(L.en, {"lmChart": "Chart", "lmPriceChart": "Price chart", "lmTimeRange": "Time range", "lmHigh": "High", "lmLow": "Low", "lmYourLimit": "Your limit", "lmClickChart": "Click the chart to set your limit price there. Prices: CoW Protocol · history: CoinGecko.", "lmSell": "Sell", "lmBuy": "Buy", "lmAmtAria": "Amount to sell", "lmLimitPrice1": "Limit price: 1", "lmMarket": "Market", "lmPriceAria": "Limit price", "lmShortcuts": "Price shortcuts", "lmRecvWhen": "You receive when filled", "lmExpiry": "Expiry", "lmMarketPrice": "Market price", "lmFee": "Meridiano fee", "lmFeeP": "Meridiano fee ({a} %)", "lmNetFee": "Network fee", "lmIncluded": "Included in the fill", "lmAtLeast": "You receive at least", "lmPlace": "Place limit order", "lmYourOrders": "Your orders", "lmNote": "Orders are signed with your wallet and filled by CoW Protocol solvers when the market reaches your price or better. A fill can happen a little after the price is touched. You can cancel at any time. To sell ETH, wrap it to WETH first.", "lmConnect": "Get started", "lm1d": "1 day", "lm1w": "1 week", "lm1m": "1 month", "lm1y": "1 year", "lmMax": "Max", "lmBalance": "Balance {a} {b} ·", "lmAtMkt": "At market price", "lmVs": "{a}% vs market", "lmNoOrders": "No orders yet.", "lmConnOrders": "Connect your wallet to see your orders.", "lmOpen": "Open", "lmFilled": "Filled", "lmCancelled": "Cancelled", "lmExpired": "Expired", "lmExpiredL": "expired", "lmOrderRow": "Sell {a} {b} for {c}", "lmAtRow": "{a} · at {b} {c} · {d}", "lmLeftD": "{a} days left", "lmLeftH": "{a} hours left", "lmLeftM": "{a} min left", "lmCancel": "Cancel", "lmCancelling": "Cancelling…", "lmCancelledW": "Cancelled in your wallet.", "lmCouldNot": "Could not cancel: {a}", "lmConfirmNet": "Confirm network in wallet…", "lmApprove": "Approve {a} in wallet…", "lmSign": "Sign the order in wallet…", "lmSending": "Sending order…", "lmPlaced": "Order placed. It fills when the market reaches your price, and you can cancel it below at any time.", "lmRejected": "Order rejected ({a})", "lmTooSmall": "Amount too small.", "lmTooHigh": "Amount is higher than your balance.", "lmEnter": "Enter an amount and a price.", "lmBelow": "This price is below the market: the order can fill right away at the market price.", "lmNoPrice": "No price available for this pair right now. Try another pair or amount.", "lmWrong": "Something went wrong.", "lmYouCancelled": "You cancelled in your wallet. Nothing was sent.", "lmChartUnavail": "Chart unavailable right now", "lmLoadingChart": "Loading chart…", "lmSearch": "Search name or paste address", "lmSearchTok": "Search token", "lmNoTokens": "No tokens found", "lmLooking": "Looking up token…", "lmTokNF": "Token not found on this network", "lmNetwork": "Network", "lmLimitTab": "Limit", "lmVia": "via", "tradeL": "Trade", "esbTag": "⚽ Notice for users in Spain", "esbTitle": "Operators are blocking this site by force and unilaterally", "esbP": "On match days, Spanish operators block IP addresses at LaLiga’s request. It is an imposed block, without notice or consent from Meridiano or from you, and because the IPs are shared, thousands of legitimate sites are cut off too. It is not a fault of ours or of your wallet.", "esbOps": "Operators applying the block", "esbL1": "Your funds are in your wallet; nobody else controls them.", "esbL2": "If a bridge transfer was left half-done, it is not lost: complete it later with the Find tab.", "esbL3a": "Try another DNS, such as", "esbL3b": ", another connection, or wait until the match ends.", "esbOk": "Got it", "lmOn": "on {a}"});/* LM-I18N-END */
const mergeLang = l => { const d = window.__I18N && window.__I18N[l]; if (!d || d.__m) return; d.__m = 1; if (d.L) Object.assign(L[l] || (L[l] = {}), d.L); };
const tr = (k, v) => { mergeLang(UI.lang()); let s = (L[UI.lang()] || L.en)[k] ?? L.en[k] ?? k; if (v) for (const x in v) s = s.replace('{' + x + '}', v[x]); return s; };
Object.keys(L).forEach(l => Object.assign(UI.T[l], L[l].ovr));
if (!TEST) { UI.T.en.demo = "Mainnet: real USDC and real fees. Check every signature in your wallet. Independent interface, not affiliated with Circle."; }
if (CFG.swapLive) { UI.T.en.swNote = "Live quotes and execution through LI.FI on real networks. Real funds: check every signature in your wallet."; }

/* ---------- wallet ---------- */
let prov = null, acct = null;
const WP = new Map(), HOOKED = new WeakSet();
window.addEventListener('eip6963:announceProvider', e => { const d = e.detail; if (d && d.provider && d.info) WP.set(d.info.uuid || d.info.rdns || d.info.name, d); });
window.dispatchEvent(new Event('eip6963:requestProvider'));
let notice = '';
function setNotice(m) { notice = m || ''; UI.update(); UI.updateSwap(); }
async function useProvider(p) {
  const a = await p.request({ method: 'eth_requestAccounts' });
  if (!a || !a[0]) throw new Error('no account');
  prov = p; acct = a[0]; notice = '';
  if (p.on && !HOOKED.has(p)) { HOOKED.add(p); p.on('accountsChanged', x => { if (p !== prov) return; if (!x.length) { acct = null; if (SOLW.pub) { syncFee(SOLW.pub); UI.setConn(SOLW.pub); } else { syncFee(null); UI.setDisc(); } } else { acct = x[0]; syncFee(acct); UI.setConn(acct); } }); }
  syncFee(acct); UI.setConn(acct);
}
async function wcConnect() {
  const mod = await import('/vendor/walletconnect.js');
  const ids = Object.values(CID).filter(n => typeof n === 'number' && n < 1e9);
  const p = await mod.EthereumProvider.init({ projectId: CFG.walletConnectId, chains: [1], optionalChains: ids, showQrModal: true, metadata: { name: 'Meridiano', description: 'Native USDC bridge and swap', url: location.origin, icons: [location.origin + '/favicon.svg'] } });
  await p.connect(); await useProvider(p);
}
(function () {
  const st = document.createElement('style');
  st.textContent = '.wm-ov{position:fixed;inset:0;z-index:2000;background:rgba(10,10,20,.5);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);display:grid;place-items:center;padding:16px}.wm{width:min(420px,100%);max-height:86vh;overflow:auto;background:var(--surface);color:var(--fg);border:1px solid var(--line);border-radius:22px;box-shadow:0 30px 80px -20px rgba(0,0,0,.45);padding:18px}.wm-h{display:flex;align-items:center;justify-content:space-between;margin:0 2px 4px}.wm-h b{font-size:18px;font-weight:800;letter-spacing:0}.wm-x{border:0;background:var(--surface-2,transparent);color:var(--fg);width:34px;height:34px;border-radius:50%;cursor:pointer;font-size:18px;line-height:1}.wm h4{margin:14px 4px 8px;font-size:11.5px;font-weight:700;letter-spacing:0;text-transform:uppercase;color:var(--muted)}.wm p{margin:6px 4px 10px;color:var(--muted);font-size:14px;line-height:1.5}.wopt{display:flex;align-items:center;gap:12px;width:100%;box-sizing:border-box;padding:11px 12px;margin-bottom:8px;border-radius:14px;border:1px solid var(--line);background:var(--surface-2,var(--surface));color:var(--fg);font:inherit;font-weight:600;font-size:15px;cursor:pointer;text-decoration:none;text-align:left}.wopt:hover,.wopt:focus-visible{border-color:var(--accent)}.wopt img,.wopt i{width:32px;height:32px;border-radius:9px;flex:none;object-fit:cover}.wopt i{font-style:normal;display:grid;place-items:center;background:var(--line);font-weight:800;font-size:14px}.wopt small{margin-left:auto;color:var(--muted);font-weight:500;font-size:12px}.wchips{margin-left:auto;display:flex;gap:6px}.wchip{font-style:normal;font-size:11px;font-weight:700;letter-spacing:0;color:var(--muted);border:1px solid var(--line);border-radius:999px;padding:2px 8px}.wopt span small{display:block;margin:0;font-size:12px}@media (prefers-reduced-motion:no-preference){.wm{animation:wmIn .28s cubic-bezier(.2,.7,.2,1)}.wm-ov{animation:wmFade .2s ease}@keyframes wmIn{from{opacity:0;transform:translateY(14px) scale(.98)}to{opacity:1;transform:none}}@keyframes wmFade{from{opacity:0}to{opacity:1}}}';
  document.head.appendChild(st);
})();
const WDOM = { metamask: 'metamask.io', rabby: 'rabby.io', coinbase: 'coinbase.com', trust: 'trustwallet.com', okx: 'okx.com', phantom: 'phantom.app', rainbow: 'rainbow.me', brave: 'brave.com', walletconnect: 'walletconnect.com', zerion: 'zerion.io', ledger: 'ledger.com', safe: 'safe.global', frame: 'frame.sh', taho: 'taho.xyz', bitget: 'bitget.com', binance: 'binance.com', 'crypto.com': 'crypto.com', exodus: 'exodus.com', tokenpocket: 'tokenpocket.pro', imtoken: 'token.im', opera: 'opera.com', solflare: 'solflare.com', backpack: 'backpack.app' };
const wdom = n => { n = String(n).toLowerCase(); for (const k in WDOM) if (n.indexOf(k) >= 0) return WDOM[k]; return ''; };
function wIcon(src, name) {
  const dom = wdom(name), letter = () => { const i = document.createElement('i'); i.textContent = String(name).slice(0, 1).toUpperCase(); return i; };
  const url = src || (dom ? 'https://www.google.com/s2/favicons?sz=64&domain=' + dom : '');
  if (!url) return letter();
  const img = document.createElement('img'); img.src = url; img.alt = ''; img.loading = 'lazy'; img.referrerPolicy = 'no-referrer';
  img.onerror = () => { if (img.parentNode) img.replaceWith(letter()); };
  return img;
}
function wName(p) { return p.isPhantom ? 'Phantom' : p.isRabby ? 'Rabby' : p.isCoinbaseWallet ? 'Coinbase Wallet' : p.isTrust || p.isTrustWallet ? 'Trust Wallet' : p.isOkxWallet || p.isOKExWallet ? 'OKX Wallet' : p.isBraveWallet ? 'Brave Wallet' : p.isRainbow ? 'Rainbow' : p.isMetaMask ? 'MetaMask' : ''; }
function walletModal() {
  window.dispatchEvent(new Event('eip6963:requestProvider'));
  const old = document.getElementById('wmod'); if (old) old.remove();
  const mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent), url = location.href.split('#')[0];
  const norm = n => String(n).toLowerCase().replace(/wallet/g, '').replace(/[^a-z0-9]/g, '');
  const M = new Map(), ent = (n, ic) => { const k = norm(n) || 'wallet'; if (!M.has(k)) M.set(k, { name: String(n), icon: '', evm: null, sol: null }); const e = M.get(k); if (ic && !e.icon && /^data:image\//.test(ic)) e.icon = ic; return e; };
  [...WP.values()].forEach(d => { const e = ent(d.info.name || 'Wallet', d.info.icon); e.evm = e.evm || d.provider; });
  if (window.ethereum && ![...M.values()].some(e => e.evm === window.ethereum)) { const n = wName(window.ethereum); if (n) ent(n).evm = ent(n).evm || window.ethereum; else if (!M.size) ent(tr('wBrowser')).evm = window.ethereum; }
  if (SOL_LIVE) solWallets().forEach(w => { const e = ent(w.name); e.sol = e.sol || w.p; });
  const det = [...M.values()];
  const ov = document.createElement('div'); ov.className = 'wm-ov'; ov.id = 'wmod';
  const box = document.createElement('div'); box.className = 'wm'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'wmt');
  const opener = document.activeElement;
  const close = () => { ov.remove(); document.removeEventListener('keydown', esc); if (opener && opener.focus && document.contains(opener)) opener.focus(); };
  const esc = e => { if (e.key === 'Escape') close(); else if (e.key === 'Tab') { const f = [...box.querySelectorAll('button,a[href],input,select,[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null); if (!f.length) return; const a = document.activeElement, first = f[0], last = f[f.length - 1];
    if (!box.contains(a)) { e.preventDefault(); first.focus(); } else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); } } };
  const hd = document.createElement('div'); hd.className = 'wm-h'; hd.innerHTML = '<b id="wmt"></b>'; hd.firstChild.textContent = tr('wTitle');
  const x = document.createElement('button'); x.type = 'button'; x.className = 'wm-x'; x.textContent = '×'; x.setAttribute('aria-label', tr('wClose')); x.onclick = close; hd.appendChild(x); box.appendChild(hd);
  const ic = wIcon;
  const run = async f => { close(); try { await f(); } catch (e) { if (e && e.code === 4001) setNotice(tr('rejected')); else setNotice((e && (e.shortMessage || e.message)) || String(e)); } };
  const sec = t => { const h = document.createElement('h4'); h.textContent = t; box.appendChild(h); };
  const chip = t => { const c = document.createElement('em'); c.className = 'wchip'; c.textContent = t; return c; };
  if (det.length) {
    sec(tr('wDet'));
    det.forEach(w => {
      const b = document.createElement('button'); b.type = 'button'; b.className = 'wopt'; b.append(ic(w.icon, w.name), document.createTextNode(w.name));
      const cs = document.createElement('span'); cs.className = 'wchips'; if (w.evm) cs.appendChild(chip('EVM')); if (w.sol) cs.appendChild(chip('Solana')); b.appendChild(cs);
      b.onclick = () => run(async () => {
        let ok = 0, last = null;
        if (w.evm) { try { await useProvider(w.evm); ok++; } catch (e) { last = e; } }
        if (w.sol) { try { await solUse({ name: w.name, p: w.sol }); ok++; } catch (e) { last = e; } }
        if (!ok && last) throw last;
      });
      box.appendChild(b);
    });
  } else { const p = document.createElement('p'); p.textContent = tr(SOL_LIVE ? 'wNone2' : 'wNone'); box.appendChild(p); }
  sec(tr('wMore'));
  if (CFG.walletConnectId) { const b = document.createElement('button'); b.type = 'button'; b.className = 'wopt'; const sp = document.createElement('span'); sp.textContent = tr('wWc'); const sm = document.createElement('small'); sm.textContent = tr('wWcD'); sp.appendChild(sm); b.append(ic('', 'WalletConnect'), sp); b.onclick = () => run(wcConnect); box.appendChild(b); }
  const MORE = [
    ['MetaMask', 'https://metamask.io/download/', 'https://metamask.app.link/dapp/' + url.replace(/^https?:\/\//, '')],
    ['Rabby', 'https://rabby.io/', null],
    ['Coinbase Wallet', 'https://www.coinbase.com/wallet/downloads', 'https://go.cb-w.com/dapp?cb_url=' + encodeURIComponent(url)],
    ['Trust Wallet', 'https://trustwallet.com/download', 'https://link.trustwallet.com/open_url?coin_id=60&url=' + encodeURIComponent(url)],
    ['OKX Wallet', 'https://www.okx.com/web3', 'okx://wallet/dapp/url?dappUrl=' + encodeURIComponent(url)],
    ['Phantom', 'https://phantom.app/download', 'https://phantom.app/ul/browse/' + encodeURIComponent(url) + '?ref=' + encodeURIComponent(location.origin)],
    ['Rainbow', 'https://rainbow.me/download', null]
  ].concat(SOL_LIVE ? [['Solflare', 'https://solflare.com/download', null], ['Backpack', 'https://backpack.app/downloads', null]] : []);
  MORE.filter(m => !det.some(d => d.name.toLowerCase().indexOf(m[0].split(' ')[0].toLowerCase()) >= 0)).forEach(m => {
    const a = document.createElement('a'); a.className = 'wopt'; a.target = '_blank'; a.rel = 'noopener noreferrer'; const deep = mobile && m[2];
    a.href = deep ? m[2] : m[1]; const sm = document.createElement('small'); sm.textContent = tr(deep ? 'wOpen' : 'wInstall'); a.append(ic('', m[0]), document.createTextNode(m[0]), sm); box.appendChild(a);
  });
  ov.appendChild(box); ov.addEventListener('mousedown', e => { if (e.target === ov) close(); }); document.addEventListener('keydown', esc);
  document.body.appendChild(ov); const f = box.querySelector('.wopt'); (f || x).focus();
}
/* ---------- Solana (solo Swap, via LI.FI) ---------- */
const SOLID = 1151111081099710, SOLNAT = '11111111111111111111111111111111';
const SOLW = { p: null, pub: '', name: '' };
const SOL_LIVE = !!CFG.solanaLive; if (SOL_LIVE) UI.solOn(true);
const b58ok = a => /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a || '');
function solWallets() {
  const L = [], seen = new Set(), add = (n, p) => { if (p && typeof p.connect === 'function' && !seen.has(p)) { seen.add(p); L.push({ name: n, p }); } };
  add('Phantom', window.phantom && window.phantom.solana);
  add('Solflare', window.solflare && window.solflare.isSolflare ? window.solflare : null);
  add('Backpack', window.backpack && window.backpack.solana ? window.backpack.solana : window.backpack);
  const x = window.solana; if (x) add(x.isPhantom ? 'Phantom' : x.isSolflare ? 'Solflare' : x.isBackpack ? 'Backpack' : 'Solana wallet', x);
  return L;
}
function solClear() { SOLW.p = null; SOLW.pub = ''; SOLW.name = ''; if (!acct) { syncFee(null); UI.setDisc(); } UI.update(); UI.updateSwap(); }
async function solUse(w) {
  const r = await w.p.connect();
  const pk = (r && r.publicKey) || w.p.publicKey; if (!pk) throw new Error('no account');
  SOLW.p = w.p; SOLW.pub = pk.toString(); SOLW.name = w.name; notice = '';
  if (w.p.on && !HOOKED.has(w.p)) { HOOKED.add(w.p); w.p.on('disconnect', () => { if (SOLW.p === w.p) solClear(); }); w.p.on('accountChanged', k => { if (SOLW.p !== w.p) return; if (k) { SOLW.pub = k.toString(); UI.updateSwap(); } else solClear(); }); }
  syncFee(acct || SOLW.pub); UI.setConn(acct || SOLW.pub); UI.updateSwap();
}
const SOLMINT = { SOL: [SOLNAT, 9], USDC: ['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 6], USDT: ['Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', 6] };
const SOLRPCS = [...new Set([CFG.solRpc, 'https://solana-rpc.publicnode.com', 'https://api.mainnet-beta.solana.com'].filter(Boolean))];
let solRpcI = 0;
async function solRpc(m, p) {
  const errs = [];
  for (let k = 0; k < SOLRPCS.length; k++) {
    const i = (solRpcI + k) % SOLRPCS.length;
    try { const r = await Promise.race([rpcCall(SOLRPCS[i], m, p), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 8000))]); solRpcI = i; return r; }
    catch (e) { errs.push(SOLRPCS[i].replace(/^https?:\/\//, '').split('/')[0] + ': ' + ((e && e.message) || e)); console.warn('Solana RPC', SOLRPCS[i], m, e && e.message); if (/could not find account/i.test((e && e.message) || '')) throw e; }
  }
  throw new Error(m + ' · ' + errs.join(' | '));
}
async function solSend(tr0) {
  const w3 = await tryImport(CFG.solanaUrls);
  const bin = atob(tr0.data), raw = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
  const vtx = w3.VersionedTransaction.deserialize(raw), P = SOLW.p;
  if (typeof P.signAndSendTransaction === 'function') { const r = await P.signAndSendTransaction(vtx); return String(r && r.signature ? r.signature : r); }
  const sg = await P.signTransaction(vtx), u = sg.serialize(); let b = ''; for (let i = 0; i < u.length; i++) b += String.fromCharCode(u[i]);
  return await solRpc('sendTransaction', [btoa(b), { encoding: 'base64', maxRetries: 5 }]);
}
async function solWait(sig) {
  for (let i = 0; i < 150; i++) {
    const r = await solRpc('getSignatureStatuses', [[sig], { searchTransactionHistory: true }]).catch(() => null), v = r && r.value && r.value[0];
    if (v) { if (v.err) throw new Error('Solana: transaction failed'); if (v.confirmationStatus === 'confirmed' || v.confirmationStatus === 'finalized') return; }
    await sleep(2000);
  }
  throw new Error('timeout');
}
const B58A = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const b58d = s => { let n = 0n; for (const c of s) { const i = B58A.indexOf(c); if (i < 0) throw new Error('base58'); n = n * 58n + BigInt(i); } const o = []; while (n > 0n) { o.unshift(Number(n & 255n)); n >>= 8n; } for (const c of s) { if (c === '1') o.unshift(0); else break; } return new Uint8Array(o); };
const b58e = u => { let n = 0n; for (const b of u) n = n * 256n + BigInt(b); let s = ''; while (n > 0n) { s = B58A[Number(n % 58n)] + s; n /= 58n; } for (const b of u) { if (b === 0) s = '1' + s; else break; } return s; };
const P25519 = (1n << 255n) - 19n, mpow = (b, e, m) => { let r = 1n; b %= m; while (e > 0n) { if (e & 1n) r = r * b % m; b = b * b % m; e >>= 1n; } return r; };
const D25519 = ((P25519 - 121665n) * mpow(121666n, P25519 - 2n, P25519)) % P25519;
function onCurve(u) { let y = 0n; for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? u[i] & 127 : u[i]); if (y >= P25519) return false; const y2 = y * y % P25519, a = (y2 - 1n + P25519) % P25519, v = (D25519 * y2 + 1n) % P25519; if (a === 0n) return true; return mpow(a * mpow(v, P25519 - 2n, P25519) % P25519, (P25519 - 1n) / 2n, P25519) === 1n; }
async function solAta(owner, prog, mint) {
  const AT = b58d('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL'), seeds = [b58d(owner), b58d(prog), b58d(mint)], tail = new TextEncoder().encode('ProgramDerivedAddress');
  for (let bump = 255; bump >= 0; bump--) {
    const parts = [...seeds, Uint8Array.of(bump), AT, tail], buf = new Uint8Array(parts.reduce((n, x) => n + x.length, 0)); let o = 0; for (const x of parts) { buf.set(x, o); o += x.length; }
    const h = new Uint8Array(await crypto.subtle.digest('SHA-256', buf)); if (!onCurve(h)) return b58e(h);
  }
  throw new Error('ATA');
}
async function solBal(sym) {
  const ti = await tokenInfo(SOLID, sym);
  if (ti.a === SOLNAT) { const r = await solRpc('getBalance', [SOLW.pub]); return { v: r.value / 1e9, nat: true }; }
  let v = 0, ok = false, err = null;
  for (const prog of ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPSxb']) {
    try {
      const ata = await solAta(SOLW.pub, prog, ti.a);
      const r = await solRpc('getAccountInfo', [ata, { encoding: 'base64' }]);
      if (r && r.value && r.value.data && r.value.data[0]) {
        const bin = atob(r.value.data[0]); if (bin.length >= 72) { let amt = 0n; for (let i = 71; i >= 64; i--) amt = (amt << 8n) | BigInt(bin.charCodeAt(i)); v += Number(amt) / Math.pow(10, ti.d); }
      }
      ok = true;
    } catch (e) { err = e; console.warn('Solana ATA balance', prog, e && e.message); }
  }
  if (ok) return { v, nat: false };
  try {
    const r = await solRpc('getTokenAccountsByOwner', [SOLW.pub, { mint: ti.a }, { encoding: 'jsonParsed' }]);
    v = 0; ((r && r.value) || []).forEach(a => { const t = a.account.data.parsed.info.tokenAmount; v += Number(t.uiAmountString || t.uiAmount || 0); });
    return { v, nat: false };
  } catch (e) { console.warn('Solana getTokenAccountsByOwner', e && e.message); throw err || e; }
}
async function disconnect() {
  const p = prov;
  try { if (p && p.disconnect && p.isWalletConnect) await p.disconnect(); else if (p && p.request) await p.request({ method: 'wallet_revokePermissions', params: [{ eth_accounts: {} }] }); } catch (e) { }
  try { if (SOLW.p && SOLW.p.disconnect) await SOLW.p.disconnect(); } catch (e) { }
  SOLW.p = null; SOLW.pub = ''; SOLW.name = '';
  acct = null; prov = null; notice = ''; syncFee(null); UI.setDisc(); UI.update(); UI.updateSwap();
}
function accountModal() {
  const old = document.getElementById('wmod'); if (old) old.remove();
  const ov = document.createElement('div'); ov.className = 'wm-ov'; ov.id = 'wmod';
  const box = document.createElement('div'); box.className = 'wm wm-acct'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'wmt');
  const opener = document.activeElement;
  const close = () => { ov.remove(); document.removeEventListener('keydown', esc); if (opener && opener.focus && document.contains(opener)) opener.focus(); };
  const esc = e => { if (e.key === 'Escape') close(); else if (e.key === 'Tab') { const f = [...box.querySelectorAll('button,a[href],input,select,[tabindex]:not([tabindex="-1"])')].filter(x => !x.disabled && x.offsetParent !== null); if (!f.length) return; const a = document.activeElement, first = f[0], last = f[f.length - 1];
    if (!box.contains(a)) { e.preventDefault(); first.focus(); } else if (e.shiftKey && a === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && a === last) { e.preventDefault(); first.focus(); } } };
  const hd = document.createElement('div'); hd.className = 'wm-h'; hd.innerHTML = '<b id="wmt"></b>'; hd.firstChild.textContent = tr('wAcct');
  const x = document.createElement('button'); x.type = 'button'; x.className = 'wm-x'; x.textContent = '×'; x.setAttribute('aria-label', tr('wClose')); x.onclick = close; hd.appendChild(x); box.appendChild(hd);
  [['EVM', acct], ['Solana', SOLW.pub]].forEach(a => { if (!a[1]) return; const tile = document.createElement('div'); tile.className = 'wm-ad'; const lb = document.createElement('span'); lb.className = 'wm-adl'; lb.textContent = a[0]; const ad = document.createElement('p'); ad.className = 'wm-addr'; ad.style.cssText = 'font-family:var(--mono);white-space:nowrap;overflow:hidden;color:var(--fg);font-weight:600;font-size:15px;margin:0'; ad.textContent = a[1]; tile.append(lb, ad); box.appendChild(tile); });
  const mk = (label, f) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'wopt'; b.textContent = label; b.onclick = f; box.appendChild(b); return b; };
  const cp = mk(tr('wCopy'), async () => { try { await navigator.clipboard.writeText(acct || SOLW.pub); cp.textContent = tr('wCopied'); setTimeout(() => { cp.textContent = tr('wCopy'); }, 1200); } catch (e) { } });
  cp.dataset.i = 'copy';
  if (prov && !prov.isWalletConnect) {
    const hint = document.createElement('p'); hint.hidden = true; hint.textContent = tr('wSwHint');
    const sw = mk(tr('wSwAcc'), async () => {
      const before = acct, p = prov; sw.textContent = tr('wSwWait'); hint.hidden = true;
      try { await p.request({ method: 'wallet_requestPermissions', params: [{ eth_accounts: {} }] }); } catch (e) { if (e && e.code === 4001) { sw.textContent = tr('wSwAcc'); return; } }
      try { const a = await p.request({ method: 'eth_requestAccounts' }); if (a && a[0]) { acct = a[0]; syncFee(acct); UI.setConn(acct); } } catch (e) { }
      if (acct && acct !== before) close(); else { sw.textContent = tr('wSwAcc'); hint.hidden = false; }
    });
    sw.dataset.i = 'swap'; hint.className = 'wm-hint';
    box.appendChild(hint); box.insertBefore(hint, sw.nextSibling);
  }
  mk(tr('wSwitch'), () => { close(); walletModal(); }).dataset.i = 'plus';
  const d = mk(tr('wDisc'), async () => { close(); await disconnect(); }); d.style.color = '#e5484d'; d.dataset.i = 'out';
  ov.appendChild(box); ov.addEventListener('mousedown', e => { if (e.target === ov) close(); }); document.addEventListener('keydown', esc);
  document.body.appendChild(ov); cp.focus();
  box.querySelectorAll('.wm-addr').forEach(el => { let fs = 15; while (el.scrollWidth > el.clientWidth && fs > 10) { fs -= 0.5; el.style.fontSize = fs + 'px'; } if (el.scrollWidth > el.clientWidth) { el.style.fontSize = '12px'; el.style.whiteSpace = 'normal'; el.style.wordBreak = 'break-all'; el.style.textWrap = 'balance'; el.style.lineHeight = '1.4'; } });
}
async function connect() { walletModal(); }
const hexChain = id => '0x' + id.toString(16);
async function ensureChain(id) {
  const cur = await prov.request({ method: 'eth_chainId' });
  if (String(cur).toLowerCase() === hexChain(id)) return;
  try { await prov.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hexChain(id) }] }); }
  catch (e) {
    const oc = e && e.data && e.data.originalError && e.data.originalError.code, nm = CNAME[id], x = NETX[nm];
    if (!e || (e.code !== 4902 && oc !== 4902 && !/unrecognized chain|not been added|4902/i.test(e.message || ''))) throw e;
    if (!x) throw Object.assign(new Error(tr('swSwitch')), { soft: true });
    /* la wallet no conoce la red: se le propone añadirla (el usuario lo aprueba en su wallet) */
    try { await prov.request({ method: 'wallet_addEthereumChain', params: [{ chainId: hexChain(id), chainName: nm, rpcUrls: [x[0]], blockExplorerUrls: [new URL(x[1]).origin], nativeCurrency: { name: x[2], symbol: x[2], decimals: 18 } }] }); }
    catch (e2) { if (isReject(e2)) throw e2; throw Object.assign(new Error(tr('swSwitch')), { soft: true }); }
    let now = await prov.request({ method: 'eth_chainId' });
    if (String(now).toLowerCase() !== hexChain(id)) { await prov.request({ method: 'wallet_switchEthereumChain', params: [{ chainId: hexChain(id) }] }); now = await prov.request({ method: 'eth_chainId' }); }
    if (String(now).toLowerCase() !== hexChain(id)) throw Object.assign(new Error(tr('swSwitch')), { soft: true });
  }
}
const isReject = e => e && (e.code === 4001 || e.code === 'ACTION_REJECTED' || /reject|denied|cancel/i.test((e.shortMessage || e.message || '')));
const short = h => h ? h.slice(0, 8) + '…' + h.slice(-6) : '';

/* ---------- bridge: Circle Bridge Kit ---------- */
const BK = {
  'Ethereum': ['Ethereum_Sepolia', 'Ethereum'], 'Base': ['Base_Sepolia', 'Base'], 'Arbitrum': ['Arbitrum_Sepolia', 'Arbitrum'],
  'OP Mainnet': ['Optimism_Sepolia', 'OP_Sepolia', 'Optimism', 'OP_Mainnet'], 'Avalanche': ['Avalanche_Fuji', 'Avalanche'],
  'Polygon PoS': ['Polygon_Amoy_Testnet', 'Polygon_Amoy', 'Polygon', 'Polygon_PoS'], 'Linea': ['Linea_Sepolia', 'Linea'],
  'Unichain': ['Unichain_Sepolia', 'Unichain'], 'Sonic': ['Sonic_Testnet', 'Sonic'], 'World Chain': ['World_Chain_Sepolia', 'WorldChain_Sepolia', 'World_Chain', 'WorldChain'],
  'Sei': ['Sei_Testnet', 'Sei'], 'Codex': ['Codex_Testnet', 'Codex'],
  'HyperEVM': ['HyperEVM'], 'Monad': ['Monad'], 'Plasma': ['Plasma'], 'Ink': ['Ink'], 'X Layer': ['X_Layer'], 'Cronos': ['Cronos'], 'Arc': ['Arc'], 'Injective': ['Injective'], 'XDC': ['XDC'], 'Plume': ['Plume'], 'Morph': ['Morph'], 'Pharos': ['Pharos']
};
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const isSol = n => n === 'Solana';
async function tryImport(urls) { let last; for (const u of urls) { try { return await import(u); } catch (e) { last = e; console.warn('CDN', u, e); } } throw last || new Error('import'); }
// Kit y adaptador salen siempre del mismo origen (local con local, CDN con CDN) para no mezclar copias de las dependencias
async function importPair() {
  const kit = CFG.kitUrls, ad = CFG.adapterUrls, local = u => u.startsWith('/'), sets = [[kit.filter(local), ad.filter(local)], [kit.filter(u => !local(u)), ad.filter(u => !local(u))]], errs = [];
  for (const [ks, as] of sets) { if (!ks.length || !as.length) continue; try { const km = await tryImport(ks), am = await tryImport(as); if ((km.BridgeKit || (km.default && km.default.BridgeKit)) && (am.createViemAdapterFromProvider || am.createAdapterFromProvider)) return [km, am]; errs.push('API'); } catch (e) { errs.push(e); } }
  throw errs[errs.length - 1] || new Error('import');
}
let kitP = null;
function loadKit() {
  if (kitP) return kitP;
  kitP = (async () => {
    const [km, am] = await importPair();
    const BridgeKit = km.BridgeKit || (km.default && km.default.BridgeKit);
    const mk = am.createViemAdapterFromProvider || am.createAdapterFromProvider;
    if (!BridgeKit || !mk) throw new Error('API');
    const kit = new BridgeKit();
    return { kit, mk };
  })();
  kitP.catch(() => { kitP = null; });
  return kitP;
}
async function chainId(kit, name) {
  const cands = (BK[name] || [name]).filter(c => TEST ? /sepolia|fuji|amoy|testnet/i.test(c) : !/sepolia|fuji|amoy|testnet/i.test(c));
  let list = [];
  try { list = (kit.getSupportedChains && kit.getSupportedChains()) || []; } catch (e) { }
  if (list && list.length) {
    const keys = c => [c.chain, c.name, c.id, c.title].map(norm);
    for (const cand of cands) { const f = list.find(c => keys(c).includes(norm(cand))); if (f) return f.chain || f.name || cand; }
    return null;
  }
  return cands[0] || null;
}
const store = { get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { } } };
UI.HIST.length = 0;
let job = null, lastRun = null;
function bridgeErr(msg, canRetry) {
  $('perr').hidden = false; $('perr').textContent = msg;
  $('retry').hidden = !canRetry; $('retry').textContent = tr('retry');
  $('back').hidden = false;
}
function setLog(txt) { $('plog').textContent = txt; }
async function bridge(retryOf) {
  const a = UI.parse(), CH = UI.CHAINS, fromN = CH[+$('from').value][0], toN = CH[+$('to').value][0];
  const sp = UI.speed();
  $('perr').hidden = true; $('retry').hidden = true; setLog('');
  try {
    if (isSol(fromN) || isSol(toN)) throw Object.assign(new Error(tr('sol')), { soft: true });
    let lib; try { lib = await loadKit(); } catch (e) { console.error(e); throw Object.assign(new Error(tr('load')), { soft: true }); }
    const { kit, mk } = lib;
    const fromC = await chainId(kit, fromN), toC = await chainId(kit, toN);
    if (!fromC) throw Object.assign(new Error(tr('noChain', { c: 'USDC', n: fromN })), { soft: true });
    if (!toC) throw Object.assign(new Error(tr('noChain', { c: 'USDC', n: toN })), { soft: true });
    const adapter = await mk({ provider: prov, capabilities: { addressContext: 'user-controlled' } });
    const hashes = [];
    job = { step: 1 };
    if (!kit.__merOn) {
      kit.__merOn = true;
      kit.on('*', ev => {
        const m = ev && ev.method, h = ev && ev.values && ev.values.txHash;
        if (h) { hashes.push(short(h)); setLog(tr('txs', { t: hashes.join(' · ') })); }
        if (m === 'approve' || m === 'burn') UI.setStep(1);
        if (m === 'fetchAttestation') UI.setStep(2);
        if (m === 'mint') UI.setStep(3);
      });
    }
    UI.setStep(1); setLog(tr('s1') + (recip().on ? ' ' + tr('rcTo', { a: short(recip().val) }) : ''));
    let res;
    if (retryOf) res = await kit.retry(retryOf, { from: adapter, to: adapter });
    else {
      const config = { transferSpeed: sp === 'fast' ? 'FAST' : 'SLOW' };
      if (FEE_ON) config.customFee = { value: String(+(a * CFG.feePct).toFixed(6)), recipientAddress: CFG.feeRecipient };
      const R = recip();
      if (R.on && !R.valid) throw Object.assign(new Error(tr('rcBad')), { soft: true });
      const dest = { adapter, chain: toC }; if (R.on) dest.recipientAddress = R.val;
      res = await kit.bridge({ from: { adapter, chain: fromC }, to: dest, amount: String(a), config });
    }
    lastRun = { res, from: fromN, to: toN, a };
    if (res && res.state === 'error') {
      const bad = (res.steps || []).find(s => s.state === 'error');
      bridgeErr(tr('fail', { m: (bad && (bad.errorMessage || bad.error && bad.error.message || bad.name)) || 'error' }) + ' ' + tr('failRetry'), true);
      return;
    }
    UI.setStep(4); $('bar').style.width = '100%'; $('done').hidden = false; $('back').hidden = false;
    const tx = ((res.steps || []).filter(s => s.txHash).map(s => short(s.txHash)).join(' · '));
    if (tx) setLog(tr('txs', { t: tx }));
    { const stp = (res.steps || []).filter(z => z.txHash), burn = stp.find(z => /burn/i.test(z.name || '')) || stp[0], R2 = recip();
      addHist({ k: 'usdc', a, s: 'USDC', f: fromN, t: toN, h: burn ? burn.txHash : '', cid: CID[fromN] || 0, st: 'done', links: stp.map(z => ({ n: z.name || '', u: z.explorerUrl || '' })).filter(l => l.u), to: R2.on && R2.valid ? R2.val : '' }); }
  } catch (e) {
    console.error(e);
    const m = isReject(e) ? tr('rejected') : e.soft ? e.message : tr('fail', { m: (e.shortMessage || e.message || String(e)).slice(0, 220) });
    bridgeErr(m, !!lastRun && lastRun.res && lastRun.res.state === 'error');
  }
}
$('retry').addEventListener('click', () => { if (lastRun) { $('retry').hidden = true; $('back').hidden = true; bridge(lastRun.res); } });
$('back').addEventListener('click', () => { $('perr').hidden = true; $('retry').hidden = true; setLog(''); });

/* ---------- swap: LI.FI (REST desde el navegador, sin clave) ---------- */
const CID = { 'Ethereum': 1, 'Base': 8453, 'Arbitrum': 42161, 'OP Mainnet': 10, 'Avalanche': 43114, 'Polygon PoS': 137, 'Linea': 59144, 'Unichain': 130, 'Sonic': 146, 'World Chain': 480, 'Sei': 1329, 'Codex': 81224, 'Solana': 1151111081099710,
  'BNB Chain': 56, 'HyperEVM': 999, 'Monad': 143, 'Plasma': 9745, 'Ink': 57073, 'X Layer': 196, 'Cronos': 25, 'Arc': 5042, 'Injective': 1776, 'XDC': 50, 'Plume': 98866, 'Morph': 2818, 'Pharos': 1672, 'Mantle': 5000, 'Gnosis': 100, 'Berachain': 80094, 'Scroll': 534352, 'ZKsync': 324, 'Celo': 42220, 'Abstract': 2741, 'Soneium': 1868, 'MegaETH': 4326, 'Robinhood Chain': 4663 };
/* Redes añadidas: [RPC público, explorador, moneda nativa]. Datos de Circle Bridge Kit 1.15.2 y @lifi/data-types. Sirve para saldos, gas y para añadir la red a la wallet. */
const NETX = {
  'BNB Chain': ['https://bsc-rpc.publicnode.com', 'https://bscscan.com/tx/', 'BNB'],
  'HyperEVM': ['https://rpc.hyperliquid.xyz/evm', 'https://hyperevmscan.io/tx/', 'HYPE'],
  'Monad': ['https://rpc.monad.xyz', 'https://monadscan.com/tx/', 'MON'],
  'Plasma': ['https://rpc.plasma.to', 'https://plasmascan.to/tx/', 'XPL'],
  'Ink': ['https://rpc-gel.inkonchain.com', 'https://explorer.inkonchain.com/tx/', 'ETH'],
  'X Layer': ['https://xlayerrpc.okx.com', 'https://www.oklink.com/xlayer/tx/', 'OKB'],
  'Cronos': ['https://evm.cronos.org', 'https://cronoscan.com/tx/', 'CRO'],
  'Arc': ['https://rpc.mainnet.arc.io', 'https://explorer.arc.io/tx/', 'USDC'],
  'Injective': ['https://sentry.evm-rpc.injective.network', 'https://injscan.com/transaction/', 'INJ'],
  'XDC': ['https://erpc.xinfin.network', 'https://xdcscan.io/tx/', 'XDC'],
  'Plume': ['https://rpc.plume.org', 'https://explorer.plume.org/tx/', 'PLUME'],
  'Morph': ['https://rpc.morphl2.io', 'https://explorer.morph.network/tx/', 'ETH'],
  'Pharos': ['https://rpc.pharos.xyz', 'https://pharos.socialscan.io/tx/', 'PROS'],
  'Mantle': ['https://mantle-rpc.publicnode.com', 'https://explorer.mantle.xyz/tx/', 'MNT'],
  'Gnosis': ['https://gnosis-rpc.publicnode.com', 'https://gnosis.blockscout.com/tx/', 'xDAI'],
  'Berachain': ['https://rpc.berachain.com', 'https://berascan.com/tx/', 'BERA'],
  'Scroll': ['https://rpc.scroll.io', 'https://scrollscan.com/tx/', 'ETH'],
  'ZKsync': ['https://mainnet.era.zksync.io', 'https://explorer.zksync.io/tx/', 'ETH'],
  'Celo': ['https://forno.celo.org', 'https://celoscan.io/tx/', 'CELO'],
  'Abstract': ['https://api.mainnet.abs.xyz', 'https://abscan.org/tx/', 'ETH'],
  'Soneium': ['https://rpc.soneium.org', 'https://soneium.blockscout.com/tx/', 'ETH'],
  'MegaETH': ['https://mainnet.megaeth.com/rpc', 'https://megaeth.blockscout.com/tx/', 'ETH'],
  'Robinhood Chain': ['https://rpc.mainnet.chain.robinhood.com', 'https://robin.etherscan.io/tx/', 'ETH']
};
/* Redes donde el USDC no lo emite Circle (versión puenteada o de terceros) */
const PEG_USDC = ['BNB Chain', 'Mantle', 'Gnosis', 'Berachain', 'Scroll', 'Abstract', 'Soneium', 'MegaETH', 'Robinhood Chain'];
const DEC = { USDC: 6, USDT: 6, WBTC: 8 };
const ORDER = { best: 'RECOMMENDED', fast: 'FASTEST', cheap: 'CHEAPEST' };
const NATIVE = ['0x0000000000000000000000000000000000000000', '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee'];
const toWei = (a, d) => { const [i, f = ''] = String(a).split('.'); return (BigInt(i || '0') * 10n ** BigInt(d) + BigInt((f + '0'.repeat(d)).slice(0, d) || '0')).toString(); };
const fromWei = (w, d) => Number(BigInt(w)) / 10 ** d;
const SW = { key: '', q: {}, errs: {}, loading: false, seq: 0, timer: null, blocked: 0, cache: new Map() };
const RL = { get: () => store.get('mer-lq', []).filter(t => Date.now() - t < 7200e3), add() { const l = this.get(); l.push(Date.now()); store.set('mer-lq', l); } };
function swParams() {
  const x = UI.sctx(), a = UI.sp();
  const R = srecip();
  return { x, a, slip: slipVal(), raw: ($('samt').value || '').replace(',', '.'), to: R.on && R.valid ? R.val : '', fromChain: CID[x.fc], toChain: CID[x.tc], svF: isSol(x.fc), svT: isSol(x.tc), sol: !SOL_LIVE && (isSol(x.fc) || isSol(x.tc) || x.fs === 'SOL' || x.ts === 'SOL') };
}
async function lifiFetch(path, params) {
  const used = RL.get();
  if (used.length >= 72) { const m = Math.ceil((7200e3 - (Date.now() - used[0])) / 60e3); throw { code: 'limit', m }; }
  if (SW.blocked > Date.now()) throw { code: 'limit', m: Math.ceil((SW.blocked - Date.now()) / 60e3) };
  RL.add();
  const res = await fetch(CFG.lifiBase + path + '?' + new URLSearchParams(params), CFG.lifiApiKey ? { headers: { 'x-lifi-api-key': CFG.lifiApiKey } } : undefined);
  if (res.status === 429) { const ra = +res.headers.get('retry-after') || 600; SW.blocked = Date.now() + ra * 1e3; throw { code: 'limit', m: Math.ceil(ra / 60) }; }
  let data = null; try { data = await res.json(); } catch (e) { }
  if (!res.ok) throw { code: res.status === 404 || /no available quotes|no route/i.test((data && data.message) || '') ? 'noroute' : 'err', m: (data && data.message) || ('HTTP ' + res.status) };
  return data;
}
async function getQuote(p, route, force) {
  const x = p.x, k = [p.fromChain, p.toChain, x.fs, x.ts, p.a, acct, SOLW.pub, route, p.to, p.slip, x.fa, x.ta].join('|');
  const c = SW.cache.get(k); if (!force && c && Date.now() - c.t < 45e3) return c.d;
  let fT = x.fa || x.fs, fDec = x.fd != null ? x.fd : (TOKI[p.fromChain + ':' + x.fs] ? TOKI[p.fromChain + ':' + x.fs].d : (DEC[x.fs] || 18)), tT = x.ta || x.ts;
  if (p.svF) { const ti = await tokenInfo(SOLID, x.fa || x.fs); fT = ti.a; fDec = ti.d; }
  /* los decimales cambian según la red (USDC y USDT: 6 en Ethereum, 18 en BNB Chain): siempre los que publica LI.FI, nunca supuestos */
  else if (!x.fa) { const ti = await tokenInfo(p.fromChain, x.fs); if (!ti.a || !(ti.d >= 0)) throw { code: 'err', m: 'token' }; fT = ti.a; fDec = ti.d; }
  if (p.svT && !x.ta) tT = (await tokenInfo(SOLID, x.ts)).a;
  const q = { fromChain: p.fromChain, toChain: p.toChain, fromToken: fT, toToken: tT, fromAmount: toWei(p.raw, fDec), fromAddress: p.svF ? SOLW.pub : acct, order: ORDER[route] };
  if (p.slip) q.slippage = p.slip;
  const dest = p.to || (p.svT ? SOLW.pub : (p.svF ? acct : ''));
  if (dest) q.toAddress = dest;
  if (CFG.lifiIntegrator) { q.integrator = CFG.lifiIntegrator; if (SWFEE > 0) q.fee = String(SWFEE); }
  const d = await lifiFetch('/quote', q);
  SW.cache.set(k, { t: Date.now(), d }); return d;
}
function errText(e) {
  if (!e) return '';
  if (e.code === 'limit') return tr('qLimit', { m: Math.max(1, e.m) });
  if (e.code === 'noroute') return tr('qNoRoute');
  return tr('qErr', { m: String(e.m || e.message || 'error').slice(0, 120) });
}
function schedule(p) {
  const key = [p.fromChain, p.toChain, p.x.fs, p.x.ts, p.a, acct, p.to, p.slip, p.x.fa, p.x.ta].join('|');
  if (key === SW.key) { const r = UI.route(); if (!SW.q[r] && !SW.errs[r] && !SW.loading) runQuotes(p, [r], false); return; }
  SW.key = key; SW.q = {}; SW.errs = {}; SW.loading = true; clearTimeout(SW.timer);
  const seq = ++SW.seq;
  SW.timer = setTimeout(() => {
    const all = RL.get().length <= 40;
    runQuotes(p, all ? ['best', 'fast', 'cheap'] : [UI.route()], seq);
  }, 900);
}
async function runQuotes(p, routes, seq) {
  const my = seq || SW.seq; SW.loading = true; UI.updateSwap();
  await Promise.all(routes.map(r => getQuote(p, r).then(d => { if (my === SW.seq) SW.q[r] = d; }).catch(e => { if (my === SW.seq) SW.errs[r] = e; })));
  if (my === SW.seq) { SW.loading = false; UI.updateSwap(); }
}
const dur = s => { const m = (s || 0) / 60; return m < 1 ? '<1' : String(Math.round(m)); };
/* ---------- Divisa de visualizacion: solo presentacion; las operaciones siguen en USDC/USD ---------- */
const CURS = ['USD', 'ARS', 'AUD', 'BRL', 'CAD', 'CHF', 'CNY', 'COP', 'EUR', 'GBP', 'HKD', 'IDR', 'INR', 'JPY', 'KRW', 'MXN', 'NGN', 'NZD', 'PKR', 'PLN', 'RUB', 'SEK', 'SGD', 'TRY', 'UAH', 'VND'];
const FX = { code: (c => CURS.includes(c) ? c : 'USD')(store.get('mer-cur', 'USD')), rate: 1, err: false, rates: null };
let FXnf = null, FXk = '';
function fxApply() { const r = FX.rates && FX.rates[FX.code]; FX.rate = FX.code === 'USD' ? 1 : (r > 0 ? r : 0); }
function fiat(v) {
  if (FX.code === 'USD' || !(FX.rate > 0)) return '$' + UI.f2(v);
  try { const k = FX.code + UI.lang(); if (k !== FXk) { FXnf = new Intl.NumberFormat(UI.LOC[UI.lang()], { style: 'currency', currency: FX.code }); FXk = k; } return FXnf.format(v * FX.rate); } catch (e) { return '$' + UI.f2(v); }
}
async function fxLoad() {
  FX.err = false;
  if (FX.code === 'USD') { fxApply(); return; }
  const c = store.get('mer-fx', null);
  if (c && c.r && c.t && Date.now() - c.t < 7 * 864e5) { FX.rates = c.r; fxApply(); if (FX.rate > 0 && Date.now() - c.t < 6 * 36e5) return; }
  try {
    const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 8000);
    const j = await fetch('https://open.er-api.com/v6/latest/USD', { signal: ctl.signal, cache: 'no-store' }).then(r => r.json()); clearTimeout(tm);
    if (j && j.rates && j.rates[FX.code] > 0) { const r = {}; CURS.forEach(k => { if (j.rates[k] > 0) r[k] = +j.rates[k]; }); FX.rates = r; store.set('mer-fx', { t: Date.now(), r }); }
  } catch (e) { }
  fxApply(); FX.err = !(FX.rate > 0); document.dispatchEvent(new Event('mer-cur'));
}
UI.fiat = fiat; UI.FX = FX;
document.addEventListener('mer-cur', () => { try { afterSwap(); } catch (e) { } try { UI.refreshTok(); } catch (e) { } });
fxLoad();
function usdFees(d) {
  const e = d.estimate || {}; let fee = 0, own = 0;
  (e.feeCosts || []).forEach(f => { const v = +f.amountUSD || 0; if (CFG.lifiIntegrator && /integrator|lifi.*fee|fixed fee/i.test(f.name || '')) own += v; else fee += v; });
  let gas = 0; (e.gasCosts || []).forEach(g => { gas += +g.amountUSD || 0; });
  return { fee, gas, own };
}

/* ---------- Swap: control del gas (Mercado / Agresivo / Personalizado) ---------- */
const GS = { mode: String(store.get('mer-gasm', 'market')), max: String(store.get('mer-gasx', '')), tip: String(store.get('mer-gast', '')), cache: {}, usd: 0, open: false, pend: '' };
const gw = v => { const n = Number(v) / 1e9; return n >= 10 ? n.toFixed(1) : n >= 1 ? n.toFixed(2) : n >= 0.01 ? n.toFixed(3) : n.toFixed(4); };
const gwei = n => BigInt(Math.round(n * 1e9));
const hx = v => '0x' + BigInt(v).toString(16);
async function getFees(name, force) {
  const rpc = RPC_M[name]; if (!rpc) return null;
  const c = GS.cache[name]; if (!force && c && Date.now() - c.t < 15000) return c.v;
  let v = null;
  try {
    const [blk, tp] = await Promise.all([rpcCall(rpc, 'eth_getBlockByNumber', ['latest', false]), rpcCall(rpc, 'eth_maxPriorityFeePerGas', []).catch(() => null)]);
    if (blk && blk.baseFeePerGas) { const base = BigInt(blk.baseFeePerGas); v = { k: '1559', base, tip: tp ? BigInt(tp) : 0n }; }
    else v = { k: 'legacy', gp: BigInt(await rpcCall(rpc, 'eth_gasPrice', [])) };
  } catch (e) { v = null; }
  GS.cache[name] = { v, t: Date.now() }; return v;
}
function gasOpts(f) {
  if (!f) return null;
  if (f.k === 'legacy') { const a = f.gp * 125n / 100n; return { market: { lo: f.gp, hi: f.gp, gp: f.gp }, fast: { lo: a, hi: a, gp: a }, base: f.gp }; }
  const tM = f.tip, tA = tM * 2n > tM + f.base / 10n ? tM * 2n : tM + f.base / 10n;
  return { market: { lo: f.base + tM, hi: f.base * 2n + tM, max: f.base * 2n + tM, tip: tM }, fast: { lo: f.base + tA, hi: f.base * 2n + tA, max: f.base * 2n + tA, tip: tA }, base: f.base };
}
function gasPick(f) {
  const o = gasOpts(f); if (!o) return null;
  if (GS.mode === 'custom') {
    const mx = parseFloat(String(GS.max).replace(',', '.')), tp = parseFloat(String(GS.tip).replace(',', '.'));
    if (f.k === 'legacy') { if (!(mx > 0)) return o.market; const g = gwei(mx); return { lo: g, hi: g, gp: g, c: 1 }; }
    if (!(mx > 0)) return o.market; const m = gwei(mx), t = tp >= 0 ? gwei(tp) : o.market.tip;
    return { lo: f.base + t < m ? f.base + t : m, hi: m, max: m, tip: t < m ? t : m, c: 1 };
  }
  return GS.mode === 'fast' ? o.fast : o.market;
}
function gasTx(f) { const g = gasPick(f); if (!g) return {}; if (g.gp !== undefined) return g.gp > 0n ? { gasPrice: hx(g.gp) } : {}; return g.max > 0n ? { maxFeePerGas: hx(g.max), maxPriorityFeePerGas: hx(g.tip) } : {}; }
function gasPaint() {
  const sg = $('sgas'); if (!sg) return;
  const x = UI.sctx(), f = GS.cache[x.fc] && GS.cache[x.fc].v, o = gasOpts(f), row = $('sgasRow');
  if (!row) {
    const r = document.createElement('div'); r.className = 'r'; r.id = 'sgasRow'; r.style.position = 'relative';
    r.innerHTML = '<span id="sgasL2"></span><span><button type="button" class="gbtn" id="sgasB" aria-haspopup="true"></button></span><div class="gpop" id="sgasP" hidden></div>';
    sg.parentNode.after(r);
    $('sgasB').addEventListener('click', e => { e.stopPropagation(); GS.open = !GS.open; gasPaint(); });
    $('sgasP').addEventListener('click', e => e.stopPropagation());
    document.addEventListener('click', () => { if (GS.open) { GS.open = false; gasPaint(); } });
    const st = document.createElement('style');
    st.textContent = '.gbtn{border:1px solid var(--line);background:var(--surface);color:var(--fg);border-radius:8px;padding:5px 10px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}.gbtn:hover{border-color:var(--accent)}.gpop{position:absolute;right:0;top:100%;z-index:30;min-width:260px;max-width:92vw;background:var(--surface);border:1px solid var(--line);border-radius:12px;box-shadow:0 12px 32px -8px rgba(20,16,60,.25);padding:6px;margin-top:6px}.gpop .go{display:flex;justify-content:space-between;gap:12px;width:100%;border:0;background:none;color:var(--fg);text-align:left;font:inherit;padding:9px 10px;border-radius:8px;cursor:pointer}.gpop .go:hover,.gpop .go[aria-pressed=true]{background:var(--surface-2)}.gpop .go small{display:block;color:var(--muted);font-size:12px;margin-top:2px}.gpop .go b{font-size:13.5px}.gpop .go span.n{font-size:12.5px;color:var(--muted);white-space:nowrap}.gpop .gc{padding:8px 10px;display:grid;gap:8px}.gpop .gc label{font-size:12px;color:var(--muted);display:grid;gap:4px}.gpop .gc input{border:1px solid var(--line);border-radius:8px;padding:7px 9px;font:inherit;font-size:13px;background:var(--surface);color:var(--fg);width:100%;box-sizing:border-box}.gpop .gw{font-size:12px;color:#9a6a00;padding:0 10px 6px;line-height:1.4}';
    document.head.appendChild(st);
  }
  $('sgasL2').textContent = tr('gasSpd');
  const B = $('sgasB'), P = $('sgasP');
  if (x.fc && isSol(x.fc) || !CID[x.fc]) { $('sgasRow').hidden = true; return; }
  $('sgasRow').hidden = false;
  if (!o) { B.textContent = tr('gNA'); B.disabled = true; P.hidden = true; return; }
  B.disabled = false;
  const g = gasPick(f), nm = GS.mode === 'custom' ? tr('gCus') : tr(GS.mode === 'fast' ? 'gAgg' : 'gMkt');
  B.textContent = nm + ' · ' + (g.lo === g.hi ? gw(g.hi) : gw(g.lo) + ' – ' + gw(g.hi)) + ' Gwei ▾';
  // coste estimado en USD segun la velocidad elegida
  if (GS.usd > 0) { const ref = o.market.lo, cur = g.c ? (g.hi < g.lo ? g.hi : g.lo) : g.lo; const k = ref > 0n ? Number(cur) / Number(ref) : 1; $('sgas').textContent = tr('gasEst', { v: (k !== 1 ? '~' : '') + fiat(GS.usd * k) }); }
  P.hidden = !GS.open;
  if (!GS.open) return;
  if (P.dataset.l === UI.lang() + GS.mode && P.dataset.f === String(f.k) && document.activeElement && P.contains(document.activeElement)) { gasPopVals(o); return; }
  P.dataset.l = UI.lang() + GS.mode; P.dataset.f = f.k;
  P.innerHTML = '';
  [['market', 'gMkt', 'gMktD'], ['fast', 'gAgg', 'gAggD']].forEach(([m, a, d]) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'go'; b.dataset.m = m; b.setAttribute('aria-pressed', String(GS.mode === m));
    b.innerHTML = '<div><b></b><small></small></div><span class="n"></span>'; b.querySelector('b').textContent = tr(a); b.querySelector('small').textContent = tr(d);
    b.addEventListener('click', () => { GS.mode = m; store.set('mer-gasm', m); GS.open = false; gasPaint(); }); P.appendChild(b);
  });
  const cb = document.createElement('button'); cb.type = 'button'; cb.className = 'go'; cb.setAttribute('aria-pressed', String(GS.mode === 'custom'));
  cb.innerHTML = '<div><b></b></div>'; cb.querySelector('b').textContent = tr('gCus');
  cb.addEventListener('click', () => { if (GS.mode !== 'custom') { GS.mode = 'custom'; store.set('mer-gasm', 'custom'); if (!GS.max) { const m = gasPick(f); GS.max = gw(o.market.hi); GS.tip = f.k === '1559' ? gw(o.market.tip) : ''; } } gasPaint(); });
  P.appendChild(cb);
  if (GS.mode === 'custom') {
    const c = document.createElement('div'); c.className = 'gc';
    const mk = (id, lab, val) => { const l = document.createElement('label'); l.textContent = lab; const i = document.createElement('input'); i.id = id; i.inputMode = 'decimal'; i.autocomplete = 'off'; i.value = val; l.appendChild(i); c.appendChild(l); return i; };
    const im = mk('sgM', tr(f.k === 'legacy' ? 'gGas' : 'gMax'), GS.max), it = f.k === 'legacy' ? null : mk('sgT', tr('gTip'), GS.tip);
    const save = () => { GS.max = im.value; GS.tip = it ? it.value : ''; store.set('mer-gasx', GS.max); store.set('mer-gast', GS.tip); gasWarn(f); const g2 = gasPick(f); B.textContent = tr('gCus') + ' · ' + (g2.lo === g2.hi ? gw(g2.hi) : gw(g2.lo) + ' – ' + gw(g2.hi)) + ' Gwei ▾'; };
    im.addEventListener('input', save); if (it) it.addEventListener('input', save);
    P.appendChild(c); const w = document.createElement('div'); w.className = 'gw'; w.id = 'sgW'; P.appendChild(w); gasWarn(f);
  }
  gasPopVals(o);
}
function gasPopVals(o) { document.querySelectorAll('#sgasP .go[data-m]').forEach(b => { const g = o[b.dataset.m]; b.querySelector('.n').textContent = (g.lo === g.hi ? gw(g.hi) : gw(g.lo) + ' – ' + gw(g.hi)) + ' Gwei'; }); }
function gasWarn(f) {
  const w = $('sgW'); if (!w) return; const o = gasOpts(f), g = gasPick(f); let m = '';
  if (g && g.c) { const mx = g.hi, ref = f.k === 'legacy' ? o.market.hi : f.base; if (mx < ref) m = tr('gLow'); else if (mx > o.market.hi * 20n) m = tr('gHigh'); }
  w.textContent = m;
}
async function gasLoad(force) {
  try {
    const x = UI.sctx(); if (!CID[x.fc] || isSol(x.fc)) { gasPaint(); return; }
    gasPaint(); await getFees(x.fc, force); gasPaint();
  } catch (e) { /* RPC_M aun no inicializado o red sin RPC */ }
}
var pillPaint = function () { };
function afterSwap() { afterSwap0(); try { paintUsd(); } catch (e) { console.warn('usd', e); } }
function afterSwap0() {
  gasLoad(); try { pillPaint(); } catch (e) { }
  const p = swParams(), b = $('scta'), se = $('serr'), x = p.x;
  const dash = () => { ['best', 'fast', 'cheap'].forEach(r => { $('ro-' + r).textContent = '—'; $('rm-' + r).textContent = ''; }); $('srecv').textContent = '0.00'; $('smin').textContent = '—'; $('sfee').textContent = '$0.00'; $('srfee').textContent = '$0.00'; $('sgas').textContent = '—'; $('spr').textContent = '—'; };
  const msg = t => { se.hidden = !t; se.textContent = t || ''; };
  $('slog').textContent = '';
  const extra = swapExtras(p);
  if (x.same) { dash(); return; }
  dash();
  $('srecv').textContent = '0.00';
  if (!UI.isConn()) { msg(notice || ''); return; }
  if (p.sol) { msg(tr('qSol')); b.disabled = true; b.textContent = UI.t('ctaCheck'); return; }
  if (SOL_LIVE && p.a > 0 && !extra) {
    const hasF = p.svF ? SOLW.pub : acct, hasT = p.to || (p.svT ? SOLW.pub : acct);
    if (!hasF) { msg(tr(p.svF ? 'wNeedSol' : 'wNeedEvm')); b.disabled = true; b.textContent = UI.t('ctaCheck'); return; }
    if (!hasT) { msg(tr(p.svT ? 'wNeedDSol' : 'wNeedDEvm')); b.disabled = true; b.textContent = UI.t('ctaCheck'); return; }
  }
  if (!p.a) { msg(notice); return; }
  if (extra) { msg(extra); b.disabled = true; b.textContent = UI.t('ctaCheck'); return; }
  schedule(p);
  const r = UI.route(), cur = SW.q[r], er = SW.errs[r];
  ['best', 'fast', 'cheap'].forEach(k => {
    const d = SW.q[k]; if (!d || !d.estimate) return;
    const dd = d.action.toToken.decimals;
    $('ro-' + k).textContent = UI.fmtT(fromWei(d.estimate.toAmount, dd)) + ' ' + x.ts;
    $('rm-' + k).textContent = UI.t('rTime').replace('{m}', dur(d.estimate.executionDuration)) + (d.toolDetails && d.toolDetails.name ? ' · ' + d.toolDetails.name : '');
  });
  if (SW.loading && !cur) { msg(''); $('srecv').textContent = '…'; b.disabled = true; return; }
  if (er && !cur) { msg(errText(er)); b.disabled = true; b.textContent = UI.t('ctaCheck'); return; }
  if (!cur) { b.disabled = true; return; }
  const d = cur, e = d.estimate, dd = d.action.toToken.decimals, f = usdFees(d);
  $('srecv').textContent = UI.fmtT(fromWei(e.toAmount, dd));
  $('smin').textContent = UI.fmtT(fromWei(e.toAmountMin, dd)) + ' ' + x.ts;
  const own = (+e.fromAmountUSD || 0) * SWFEE;
  $('sfee').textContent = fiat(own); $('srfee').textContent = fiat(Math.max(0, f.fee));
  GS.usd = f.gas; $('sgas').textContent = tr('gasEst', { v: fiat(f.gas) }); gasPaint();
  const outA = fromWei(e.toAmount, dd), pr = p.a > 0 ? outA / p.a : 0;
  $('spr').textContent = pr > 0 ? (SW.inv ? '1 ' + x.ts + ' = ' + UI.fmtT(1 / pr) + ' ' + x.fs : '1 ' + x.fs + ' = ' + UI.fmtT(pr) + ' ' + x.ts) : '—';
  msg(notice);
  if (!CFG.swapLive) { b.disabled = true; b.textContent = tr('qOnly'); }
}
async function waitReceipt(h) { for (let i = 0; i < 300; i++) { const r = await prov.request({ method: 'eth_getTransactionReceipt', params: [h] }); if (r) { if (r.status === '0x0') throw new Error('reverted'); return r; } await sleep(3000); } throw new Error('timeout'); }
const pad = h => String(h).replace(/^0x/, '').toLowerCase().padStart(64, '0');

/* pasos reales del proceso, segun la ruta que devuelve LI.FI */
const CNAME = Object.fromEntries(Object.entries(CID).map(([k, v]) => [v, k]));
/* ---------- Historial: envios de USDC, swaps y bridges ---------- */
const HK = 'mer-hist2';
let HLIST = store.get(HK, []), RH = [], RHT = 0, hFilter = 'all';
if (!store.get('mer-hist-mig', 0)) { store.get('mer-hist', []).forEach(x => HLIST.push({ id: 'o' + Math.random().toString(36).slice(2, 8), k: 'usdc', a: x.a, s: 'USDC', f: x.f, t: x.t, ts: Date.parse(x.d) || Date.now(), st: 'done', w: '' })); store.set('mer-hist-mig', 1); store.set(HK, HLIST); }
const EXP = { 1: 'https://etherscan.io/tx/', 8453: 'https://basescan.org/tx/', 42161: 'https://arbiscan.io/tx/', 10: 'https://optimistic.etherscan.io/tx/', 43114: 'https://snowtrace.io/tx/', 137: 'https://polygonscan.com/tx/', 59144: 'https://lineascan.build/tx/', 130: 'https://uniscan.xyz/tx/', 146: 'https://sonicscan.org/tx/', 480: 'https://worldscan.org/tx/' };
for (const n in NETX) EXP[CID[n]] = NETX[n][1];
function addHist(e) { e.id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5); e.ts = Date.now(); e.w = (acct || '').toLowerCase(); HLIST.unshift(e); HLIST = HLIST.slice(0, 150); store.set(HK, HLIST); histRender(); return e.id; }
function updHist(id, patch) { const e = HLIST.find(x => x.id === id); if (e) { Object.assign(e, patch); store.set(HK, HLIST); histRender(); } }
const hLink = e => e.rl || (e.links && e.links[0] && e.links[0].u) || (e.h ? (e.k === 'usdc' && EXP[e.cid] ? EXP[e.cid] + e.h : 'https://scan.li.fi/tx/' + e.h) : '');
const hNum = n => UI.fmtT(+n || 0);
function histRender() {
  const box = $('histList'); if (!box) return;
  const me = (acct || '').toLowerCase();
  let rows = HLIST.filter(e => !me || !e.w || e.w === me).concat(RH.filter(r => !HLIST.some(e => e.h && r.h && e.h.toLowerCase() === r.h.toLowerCase())));
  rows.sort((a, b) => b.ts - a.ts);
  if (hFilter === 'usdc') rows = rows.filter(e => e.k === 'usdc'); else if (hFilter === 'sw') rows = rows.filter(e => e.k !== 'usdc');
  rows = rows.slice(0, 100);
  let bar = $('histBar');
  if (!bar) {
    bar = document.createElement('div'); bar.id = 'histBar'; bar.style.cssText = 'display:flex;gap:6px;margin:10px 4px 6px;flex-wrap:wrap';
    [['all', 'hAll'], ['usdc', 'hUsdc'], ['sw', 'hSw']].forEach(([v, k]) => { const b = document.createElement('button'); b.type = 'button'; b.dataset.v = v; b.dataset.k = k; b.style.cssText = 'border:1px solid var(--line);background:var(--surface);color:var(--fg);border-radius:999px;padding:5px 12px;font:inherit;font-size:12.5px;font-weight:700;cursor:pointer'; b.addEventListener('click', () => { hFilter = v; histRender(); }); bar.appendChild(b); });
    box.before(bar);
  }
  bar.querySelectorAll('button').forEach(b => { b.textContent = tr(b.dataset.k); const on = b.dataset.v === hFilter; b.setAttribute('aria-pressed', String(on)); b.style.borderColor = on ? 'var(--accent)' : 'var(--line)'; b.style.background = on ? 'var(--accent-soft)' : 'var(--surface)'; });
  const nt = document.querySelector('#p-hist > .note'); if (nt) nt.textContent = tr('hNote');
  box.innerHTML = '';
  if (!rows.length) { const p = document.createElement('p'); p.className = 'note'; p.style.padding = '14px 8px'; p.textContent = tr('hEmpty'); box.appendChild(p); return; }
  rows.forEach(e => {
    const r = document.createElement('div'); r.className = 'hrow';
    const l = document.createElement('div'); l.className = 'l';
    const t = document.createElement('span'); t.className = 'num';
    t.textContent = e.k === 'usdc' ? hNum(e.a) + ' USDC' : hNum(e.a) + ' ' + e.s + ' → ' + hNum(e.ra) + ' ' + e.rs;
    const kind = tr(e.k === 'usdc' ? 'hKU' : e.k === 'swap' ? 'hKS' : e.k === 'bridge' ? 'hKB' : 'hKX');
    const net = e.k === 'swap' || e.f === e.t ? e.f : e.f + ' → ' + e.t;
    const d = new Date(e.ts), when = d.toLocaleDateString(UI.lang(), { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString(UI.lang(), { hour: '2-digit', minute: '2-digit' });
    const sm = document.createElement('small'); sm.textContent = kind + ' · ' + net + ' · ' + when + (e.to ? ' · ' + tr('hTo', { a: short(e.to) }) : '');
    l.append(t, sm);
    const rt = document.createElement('div'); rt.style.cssText = 'display:flex;flex-direction:column;align-items:flex-end;gap:4px;flex:none';
    const pl = document.createElement('span'); pl.className = 'pill ' + (e.st === 'failed' ? 'warn' : e.st === 'pending' ? '' : 'ok'); pl.textContent = tr(e.st === 'failed' ? 'hFail' : e.st === 'pending' ? 'hPend' : 'completed'); rt.appendChild(pl);
    const u = hLink(e); if (u) { const a = document.createElement('a'); a.href = u; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.textContent = tr('hView') + ' ↗'; a.style.cssText = 'font-size:12px;font-weight:700;color:var(--accent)'; rt.appendChild(a); }
    r.append(l, rt); box.appendChild(r);
  });
}
async function histSync() {
  histRender();
  // operaciones pendientes: consulta su estado
  HLIST.filter(e => e.st === 'pending' && e.h && e.cid).slice(0, 5).forEach(async e => {
    try { const r = await fetch(CFG.lifiBase + '/status?' + new URLSearchParams({ txHash: e.h, fromChain: e.cid, toChain: CID[e.t] || e.cid })); const j = await r.json(); if (j.status === 'DONE') updHist(e.id, { st: 'done', rl: (j.receiving && j.receiving.txLink) || '' }); else if (j.status === 'FAILED') updHist(e.id, { st: 'failed' }); } catch (er) { }
  });
  // operaciones de la wallet hechas via LI.FI (otras webs incluidas), si el servicio lo permite
  if (!acct || Date.now() - RHT < 60000) return; RHT = Date.now();
  try {
    const r = await fetch('https://li.quest/v2/analytics/transfers?' + new URLSearchParams({ wallet: acct, limit: '50' })); if (!r.ok) return;
    const j = await r.json(), me = acct.toLowerCase();
    RH = ((j && j.data) || []).map(z => {
      const sd = z.sending || {}, rc = z.receiving || {}, st = sd.token || {}, rt = rc.token || {}; if (!sd.txHash || !st.symbol) return null;
      const ts = +sd.timestamp || 0, a = +sd.amount / 10 ** (st.decimals || 18), ra = +rc.amount / 10 ** (rt.decimals || 18);
      const f = CNAME[sd.chainId] || String(sd.chainId), t = CNAME[rc.chainId || sd.chainId] || String(rc.chainId || sd.chainId), cross = (rc.chainId || sd.chainId) !== sd.chainId;
      const k = !cross ? 'swap' : (st.symbol === 'USDC' && rt.symbol === 'USDC' ? 'bridge' : 'xswap');
      return { id: 'r' + sd.txHash.slice(2, 10), k, a, s: st.symbol, ra: ra || a, rs: rt.symbol || st.symbol, f, t, h: sd.txHash, cid: sd.chainId, ts: ts < 1e12 ? ts * 1000 : ts, st: z.status === 'DONE' ? 'done' : z.status === 'FAILED' ? 'failed' : 'pending', rl: z.lifiExplorerLink || '', w: me };
    }).filter(Boolean);
    histRender();
  } catch (er) { }
}
$('t-hist').addEventListener('click', histSync);
histRender();

function buildSteps(d, p, needAp) {
  ['ss1', 'ss2', 'ss3'].forEach(i => { $(i).hidden = true; });
  let box = $('sdyn'); if (!box) { box = document.createElement('div'); box.id = 'sdyn'; $('ss3').after(box); }
  box.innerHTML = '';
  const x = p.x, toName = CNAME[p.toChain] || x.tc, fromName = CNAME[p.fromChain] || x.fc;
  const who = tr(p.to && p.to.toLowerCase() !== (acct || '').toLowerCase() ? 'stThat' : 'stMine');
  const inc = (d.includedSteps && d.includedSteps.length ? d.includedSteps : [d]).filter(z => z && z.action);
  const rows = []; // {t,d,ph}  ph: 0 aprobar, 1 origen, 2 transito/destino
  const sym = z => (z.action.fromToken && z.action.fromToken.symbol) || '', sy2 = z => (z.action.toToken && z.action.toToken.symbol) || '';
  const tool = z => (z.toolDetails && z.toolDetails.name) || z.tool || 'LI.FI';
  const A = (d.action.fromToken && d.action.fromToken.symbol) || x.fs;
  if (needAp) rows.push({ t: tr('stApT', { a: A }), d: tr('stApD'), ph: 0 });
  let crossed = false;
  inc.forEach(z => {
    const fcN = CNAME[z.action.fromChainId] || fromName, tcN = CNAME[z.action.toChainId] || toName;
    if (z.type === 'cross' || (z.action.fromChainId && z.action.toChainId && z.action.fromChainId !== z.action.toChainId)) {
      crossed = true; rows.push({ t: tr('stBrT', { a: sym(z), c: tcN }), d: tr('stBrD', { f: fcN, c: tcN, t: tool(z) }), ph: 2 });
    } else rows.push({ t: tr('stSwT', { a: sym(z), b: sy2(z) }), d: tr('stSwD', { c: fcN, t: tool(z) }), ph: crossed ? 2 : 1 });
  });
  const Bs = (d.action.toToken && d.action.toToken.symbol) || x.ts;
  rows.push({ t: tr('stArT', { b: Bs, c: toName }), d: tr('stArD', { w: who }), ph: 2, last: true });
  const els = rows.map((r, i) => {
    const e = document.createElement('div'); e.className = 'step';
    e.innerHTML = '<span class="ic"></span><div><strong></strong><p></p></div>';
    e.querySelector('.ic').textContent = i + 1; e.querySelector('strong').textContent = r.t; e.querySelector('p').textContent = r.d;
    box.appendChild(e); return e;
  });
  // fase 0 = aprobando, 1 = firmando/confirmando en origen, 2 = en transito/destino, 3 = terminado
  const go = ph => {
    els.forEach((e, i) => { const r = rows[i]; let st = '';
      if (ph >= 3) st = 'done';
      else if (r.ph < ph || (r.ph === 0 && ph >= 1)) st = 'done';
      else if (r.ph === ph || (ph === 1 && r.ph === 1)) st = 'on';
      else if (ph === 0 && r.ph === 1) st = '';
      e.className = 'step' + (st ? ' ' + st : ''); });
    // con ph=1 sin aprobacion: todos los pasos de origen en curso
    $('sbar').style.width = ph >= 3 ? '100%' : (8 + ph * 30) + '%';
  };
  return { go };
}

/* Comprobaciones de seguridad sobre la transacción que devuelve LI.FI, antes de firmarla */
const LIFI_DIAMOND = '0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae', LIFI_STD_CHAINS = [1, 10, 137, 42161, 8453, 43114];
/* Contrato de LI.FI en cada red añadida (repositorio oficial lifinance/contracts) */
const LIFI_DIA = { 56: '0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae', 999: '0x0a0758d937d1059c356d4714e57f5df0239bce1a', 143: '0x026f252016a7c47cdef1f05a3fc9e20c92a49c37', 9745: '0x026f252016a7c47cdef1f05a3fc9e20c92a49c37', 57073: '0x864b314d4c5a0399368609581d3e8933a63b9232', 196: '0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae', 25: '0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae', 5042: '0xa4072583658fae592a3506a42431cb6316a8d40b', 1776: '0xecec3970ca674278da8d9b1c484acaf6b20181f5', 50: '0x055d4612ec74ad799c6cb4df72c0ab8dbdbcbafa', 98866: '0x6f5c8bb0c5fe4eceac40ee1c238eab6bbb29761c', 2818: '0xf7ab42d00d2399f8a4fba2f15466be40709fe307', 1672: '0xff70f4a1d11995621854f3692acf286d8acd04b2', 5000: '0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae', 100: '0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae', 80094: '0xf909c4ae16622898b885b89d7f839e0244851c66', 534352: '0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae', 324: '0x341e94069f53234fe6dabef707ad424830525715', 42220: '0x1231deb6f5749ef6ce6943a275a1d3e7486f4eae', 2741: '0x4f8c9056bb8a3616693a76922fa35d53c056e5b3', 1868: '0x864b314d4c5a0399368609581d3e8933a63b9232', 4326: '0x026f252016a7c47cdef1f05a3fc9e20c92a49c37', 4663: '0xb477751b76cf82d00a686a1232f5fcd772414af3' };
/* margen para la comisión del puente en redes de moneda barata (unidades de la moneda nativa) */
const LOWV = { 143: 50, 9745: 20, 25: 20, 5042: 2, 1776: 0.5, 50: 50, 98866: 50, 1672: 5, 5000: 2, 100: 2, 80094: 5, 42220: 5 };
function vetQuote(d, p, from) {
  if (p.svF) return '';
  const t = d.transactionRequest, e = d.estimate || {}, low = x => String(x || '').toLowerCase();
  if (!t || !isAddr(t.to) || /^0x0{40}$/i.test(t.to)) return 'to';
  if (t.chainId != null && Number(t.chainId) !== Number(p.fromChain)) return 'chain';
  if (t.from && low(t.from) !== low(acct)) return 'from';
  try { if (from && from.decimals != null && BigInt(d.action.fromAmount) > BigInt(toWei(p.raw, from.decimals))) return 'amount'; } catch (er) { return 'amount'; }
  if (e.approvalAddress) { if (low(t.to) !== low(e.approvalAddress)) return 'target'; }
  else if (LIFI_STD_CHAINS.includes(Number(p.fromChain)) && low(t.to) !== LIFI_DIAMOND) return 'target';
  else if (LIFI_DIA[p.fromChain] && low(t.to) !== LIFI_DIA[p.fromChain]) return 'target';
  if (NATIVE.includes(low(from && from.address))) { try { const v = BigInt(t.value || 0), a = BigInt(d.action.fromAmount); if (v < a || v > a + a / 20n + (LOWV[p.fromChain] ? BigInt(LOWV[p.fromChain] * 1000) * 10n ** 15n : 5n * 10n ** 15n)) return 'value'; } catch (er) { return 'value'; } }
  return '';
}
async function swap(steps) {
  ['ss1', 'ss2', 'ss3'].forEach(i => { $(i).hidden = true; }); if ($('sdyn')) $('sdyn').innerHTML = '';
  const p = swParams(), x = p.x, log = t => { $('slog').textContent = t; };
  $('sperr').hidden = true;
  try {
    if (!CFG.swapLive) throw Object.assign(new Error(tr('qOnly')), { soft: true });
    let d = await getQuote(p, UI.route());
    if (SW.cache) { const stale = SW.q[UI.route()] && SW.q[UI.route()] !== d; if (stale) { SW.q[UI.route()] = d; throw Object.assign(new Error(tr('swOld')), { soft: true }); } }
    const tr0 = d.transactionRequest, e = d.estimate, from = d.action.fromToken;
    { const why = vetQuote(d, p, from); if (why) { console.warn('vetQuote', why); SW.cache.clear(); throw Object.assign(new Error(tr('swVet')), { soft: true }); } }
    if (!p.svF) await ensureChain(p.fromChain);
    let GF = {}; if (!p.svF) { try { GF = gasTx(await getFees(x.fc, true)); } catch (er) { console.warn('gas', er); } }
    let needAp = false;
    if (!p.svF && !NATIVE.includes((from.address || '').toLowerCase()) && e.approvalAddress) {
      const cur = await prov.request({ method: 'eth_call', params: [{ to: from.address, data: '0xdd62ed3e' + pad(acct) + pad(e.approvalAddress) }, 'latest'] });
      needAp = BigInt(cur || '0x0') < BigInt(d.action.fromAmount);
    }
    const SP = buildSteps(d, p, needAp); SP.go(0);
    if (!p.svF && !NATIVE.includes((from.address || '').toLowerCase()) && e.approvalAddress) {
      if (needAp) {
        log(tr('swApprove'));
        const h = await prov.request({ method: 'eth_sendTransaction', params: [Object.assign({ from: acct, to: from.address, data: '0x095ea7b3' + pad(e.approvalAddress) + BigInt(d.action.fromAmount).toString(16).padStart(64, '0') }, GF)] });
        await waitReceipt(h);
      }
    }
    SP.go(1); log(tr('swSign'));
    let h;
    if (p.svF) {
      if (!tr0 || !tr0.data) throw new Error('No Solana transaction in quote');
      h = await solSend(tr0);
      log(tr('swWait') + ' ' + short(h)); await solWait(h);
    } else {
    const val = tr0.value == null ? '0x0' : (String(tr0.value).startsWith('0x') ? tr0.value : '0x' + BigInt(tr0.value).toString(16));
    const tx = Object.assign({ from: acct, to: tr0.to, data: tr0.data, value: val }, GF);
    if (tr0.gasLimit) tx.gas = String(tr0.gasLimit).startsWith('0x') ? tr0.gasLimit : '0x' + BigInt(tr0.gasLimit).toString(16);
    h = await prov.request({ method: 'eth_sendTransaction', params: [tx] });
    log(tr('swWait') + ' ' + short(h)); await waitReceipt(h);
    }
    const hid = addHist({ k: x.sameC ? 'swap' : (x.fs === 'USDC' && x.ts === 'USDC' ? 'bridge' : 'xswap'), a: p.a, s: x.fs, ra: fromWei(e.toAmount, d.action.toToken.decimals), rs: x.ts, f: x.fc, t: x.tc, h, cid: p.fromChain, st: x.sameC ? 'done' : 'pending', to: p.to || '' });
    if (!x.sameC) {
      SP.go(2);
      log(tr('swBridge') + ' ' + short(h));
      for (let i = 0; i < 360; i++) {
        const st = await lifiFetch('/status', { txHash: h, fromChain: p.fromChain, toChain: p.toChain, bridge: d.tool }).catch(() => null);
        if (st && st.status === 'DONE') { updHist(hid, { st: 'done', rl: (st.receiving && st.receiving.txLink) || '' }); break; }
        if (st && st.status === 'FAILED') { updHist(hid, { st: 'failed' }); throw new Error('FAILED'); }
        await sleep(5000);
      }
    }
    SP.go(3); $('sdone').hidden = false; $('sback').hidden = false; log(short(h));
    SW.key = ''; SW.cache.clear();
  } catch (e) {
    console.error(e);
    const m = isReject(e) ? tr('rejected') : e.soft ? e.message : tr('swFail', { m: (e.shortMessage || e.message || String(e)).slice(0, 220) });
    $('sperr').hidden = false; $('sperr').textContent = m; $('sback').hidden = false;
  }
}
$('sback').addEventListener('click', () => { $('sperr').hidden = true; $('slog').textContent = ''; });

window.MER = {
  connect, account: () => accountModal(), disconnect, bridge: () => bridge(), swap, afterSwap, histRender: () => histRender(), cfg: CFG,
  afterBridge() {
    const a = UI.parse(), CH = UI.CHAINS, f = CH[+$('from').value][0], t = CH[+$('to').value][0], c = $('cta'), e = $('err');
    const key = (TEST ? 't:' : 'm:') + f + ':' + (acct || ''), cur = BAL[key];
    if (UI.isConn() && acct && (!cur || (!cur.p && Date.now() - cur.t > 20000))) fetchBal(f, key);
    $('bal').textContent = UI.isConn() && cur && cur.v != null ? UI.f2(cur.v) : '—';
    document.querySelectorAll('#bridgeCard #p-bridge .pcts button').forEach(b => { b.classList.toggle('off', !(cur && cur.v > 0)); }); document.querySelectorAll('#bridgeCard #p-bridge .pcts').forEach(e => e.classList.toggle('gone', !(UI.isConn() && cur && cur.v > 0)));
    $('rcLab').textContent = tr('rcLabel'); $('rcIn').placeholder = tr('rcPh'); $('rcIn').setAttribute('aria-label', tr('rcPh')); $('rcNt').textContent = tr('rcNote', { n: t });
    const R = recip();
    const total = a + a * (FEE_ON ? CFG.feePct : 0);
    let err = e.hidden ? '' : e.textContent;
    if (!err && (isSol(f) || isSol(t))) err = tr('sol');
    if (!err && UI.isConn() && cur && cur.v != null && a > 0 && total > cur.v) err = tr('balLow', { n: f, b: UI.f2(cur.v) + ' USDC' });
    if (!err && R.on && !R.valid) err = tr('rcBad');
    if (!err && notice) err = notice;
    if (err) { e.hidden = false; e.textContent = err; if (UI.isConn() && a > 0 && err !== notice) { c.disabled = true; c.textContent = UI.t('ctaCheck'); } }
    $('sTotal').textContent = UI.f2(total) + ' USDC';
  }
};

/* ---------- saldo de USDC (lectura directa de la cadena, sin firmar) ---------- */
const USDC_M = {
  'Ethereum': ['0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48', 'https://ethereum-rpc.publicnode.com'],
  'Base': ['0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913', 'https://mainnet.base.org'],
  'Arbitrum': ['0xaf88d065e77c8cC2239327C5EDb3A432268e5831', 'https://arb1.arbitrum.io/rpc'],
  'OP Mainnet': ['0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85', 'https://mainnet.optimism.io'],
  'Avalanche': ['0xB97EF9Ef8734C71904D8002F8b6Bc66Dd9c48a6E', 'https://api.avax.network/ext/bc/C/rpc'],
  'Polygon PoS': ['0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359', 'https://polygon-bor-rpc.publicnode.com'],
  'Linea': ['0x176211869cA2b568f2A7D4EE941E073a821EE1ff', 'https://rpc.linea.build'],
  'Unichain': ['0x078D782b760474a361dDA0AF3839290b0EF57AD6', 'https://mainnet.unichain.org'],
  'HyperEVM': ['0xb88339CB7199b77E23DB6E890353E22632Ba630f', 'https://rpc.hyperliquid.xyz/evm'],
  'Monad': ['0x754704Bc059F8C67012fEd69BC8A327a5aafb603', 'https://rpc.monad.xyz'],
  'Plasma': ['0x2d661C89D812261039AF9764eceaAee884f5F67F', 'https://rpc.plasma.to'],
  'Ink': ['0x2D270e6886d130D724215A266106e6832161EAEd', 'https://rpc-gel.inkonchain.com'],
  'X Layer': ['0xB6CEceAB302E2E4948951eE7843FC24E92933061', 'https://xlayerrpc.okx.com'],
  'Cronos': ['0x3D7F2C478aAfdB65542BCB44bCeeC05849999d2D', 'https://evm.cronos.org'],
  'Arc': ['0x3600000000000000000000000000000000000000', 'https://rpc.mainnet.arc.io'],
  'Injective': ['0xa00C59fF5a080D2b954d0c75e46E22a0c371235a', 'https://sentry.evm-rpc.injective.network'],
  'XDC': ['0xfA2958CB79b0491CC627c1557F441eF849Ca8eb1', 'https://erpc.xinfin.network'],
  'Plume': ['0x222365EF19F7947e5484218551B56bb3965Aa7aF', 'https://rpc.plume.org'],
  'Morph': ['0xCfb1186F4e93D60E60a8bDd997427D1F33bc372B', 'https://rpc.morphl2.io'],
  'Pharos': ['0xC879C018dB60520F4355C26eD1a6D572cdAC1815', 'https://rpc.pharos.xyz']
};
const USDC_T = {
  'Ethereum': ['0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238', 'https://ethereum-sepolia-rpc.publicnode.com'],
  'Base': ['0x036CbD53842c5426634e7929541eC2318f3dCF7e', 'https://sepolia.base.org'],
  'Arbitrum': ['0x75faf114eafb1BDbe2F0316DF893fd58CE46AA4d', 'https://sepolia-rollup.arbitrum.io/rpc'],
  'OP Mainnet': ['0x5fd84259d66Cd46123540766Be93DFE6D43130D7', 'https://sepolia.optimism.io'],
  'Avalanche': ['0x5425890298aed601595a70AB815c96711a31Bc65', 'https://api.avax-test.network/ext/bc/C/rpc'],
  'Polygon PoS': ['0x41E94Eb019C0762f9Bfcf9Fb1E58725BfB0e7582', 'https://rpc-amoy.polygon.technology']
};
const BAL = {};
async function rpcCall(url, method, params) {
  const r = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) });
  const j = await r.json(); if (j.error) throw new Error(j.error.message); return j.result;
}
async function fetchBal(name, key) {
  const old = BAL[key] ? BAL[key].v : null;
  BAL[key] = { v: old, t: Date.now(), p: true };
  const m = (TEST ? USDC_T : USDC_M)[name];
  let v = null;
  if (m && acct) {
    try {
      const sym = await rpcCall(m[1], 'eth_call', [{ to: m[0], data: '0x95d89b41' }, 'latest']);
      if (!/55534443/i.test(sym || '')) throw new Error('token');
      const r = await rpcCall(m[1], 'eth_call', [{ to: m[0], data: '0x70a08231' + pad(acct) }, 'latest']);
      v = Number(BigInt(r)) / 1e6;
    } catch (e) { console.warn('saldo', name, e); }
  }
  BAL[key] = { v, t: Date.now(), p: false };
  if (v !== old) { UI.update(); }
}


/* ---------- atajos de importe: 10 % · 25 % · 50 % · MAX ---------- */
const st = document.createElement('style');
st.textContent = '.pcts{display:flex;gap:8px;margin-top:10px}.pcts button{flex:1;border:1px solid var(--line);background:var(--surface);color:var(--fg);border-radius:8px;padding:7px 0;font:inherit;font-size:13px;font-weight:600;cursor:pointer}.pcts button:hover:not(:disabled){border-color:var(--accent);color:var(--accent)}.pcts button:disabled{opacity:.45;cursor:default}.balbtn{cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px}';
document.head.appendChild(st);
function curBal() {
  const f = UI.CHAINS[+$('from').value][0], c = BAL[(TEST ? 't:' : 'm:') + f + ':' + (acct || '')];
  return c && c.v > 0 ? c.v : 0;
}
function setPct(p) {
  if (!UI.isConn()) { connect(); return; }
  const b = curBal(); if (!b) return;
  let v = b * p; if (p === 1 && UI.CHAINS[+$('from').value][0] === 'Arc') v = Math.max(0, v - 0.1); /* en Arc el gas se paga en USDC */
  if (p === 1 && FEE_ON) v = v / (1 + CFG.feePct);
  v = Math.floor(v * 1e6) / 1e6;
  $('amt').value = v.toFixed(6).replace(/\.?0+$/, '');
  $('amt').dispatchEvent(new Event('input', { bubbles: true }));
}
const pc = document.createElement('div'); pc.className = 'pcts';
[['25%', .25], ['50%', .5], ['75%', .75], ['Max', 1]].forEach(([t, p]) => {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.classList.add('off');
  b.addEventListener('click', () => setPct(p)); pc.appendChild(b);
});
$('amt').closest('.line').after(pc);
const bl = $('bal').parentNode; bl.classList.add('balbtn'); bl.title = '100 %';
bl.addEventListener('click', () => setPct(1));


/* ---------- enviar a otra wallet ---------- */
const st2 = document.createElement('style');
st2.textContent = '.recip>label{display:flex;gap:10px;align-items:center;font-size:13px;font-weight:400;letter-spacing:0;cursor:pointer;color:var(--fg)}.recip input[type=checkbox]{width:18px;height:18px;accent-color:var(--accent);cursor:pointer}.recip .rbox{margin-top:10px}.recip input[type=text]{width:100%;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:12px;font:inherit;font-size:14px;background:var(--surface);color:var(--fg)}.recip input[type=text]:focus{outline:2px solid var(--accent);outline-offset:1px}.recip .rn{font-size:12px;line-height:1.45;color:var(--muted);margin:8px 2px 0}#p-bridge .recip{border:1px solid var(--line);border-radius:12px;background:var(--surface);padding:12px 14px}#p-bridge .recip>label{justify-content:space-between;gap:16px;font-size:14.5px;font-weight:600;letter-spacing:0;position:relative}#p-bridge .recip .rbox{overflow:hidden;max-height:260px;opacity:1;padding:4px;margin:8px -4px -4px;transition:max-height .45s cubic-bezier(.3,0,.2,1),opacity .35s ease .08s,padding .45s,margin .45s}#p-bridge .recip .rbox[hidden]{display:block!important;max-height:0;opacity:0;padding:0 4px;margin:0 -4px;visibility:hidden;transition:max-height .35s cubic-bezier(.3,0,.2,1),opacity .2s ease,padding .35s,margin .35s,visibility 0s .35s}@media(prefers-reduced-motion:reduce){#p-bridge .recip .rbox,#p-bridge .recip .rbox[hidden]{transition:none}}#p-bridge .recip .rvh{position:absolute;opacity:0;width:1px;height:1px;margin:0;pointer-events:none}#p-bridge .rsw{flex:none;width:46px;height:28px;border-radius:14px;background:#cfc9e4;position:relative;transition:background .25s}#p-bridge .rsw::after{content:"";position:absolute;top:3px;left:3px;width:22px;height:22px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.25);transition:transform .25s cubic-bezier(.3,0,.2,1)}#p-bridge .rvh:checked+.rsw{background:#343434}#p-bridge .rvh:checked+.rsw::after{transform:translateX(18px)}#p-bridge .rvh:focus-visible+.rsw{outline:2px solid var(--accent);outline-offset:3px}html[data-theme=dark] #p-bridge .rsw{background:#444}html[data-theme=dark] #p-bridge .rvh:checked+.rsw{background:#343434}@media(prefers-reduced-motion:reduce){#p-bridge .rsw,#p-bridge .rsw::after{transition:none}}';
document.head.appendChild(st2);
const rc = document.createElement('div'); rc.className = 'recip';
rc.innerHTML = '<label><span id="rcLab"></span><input type="checkbox" id="rcOn" role="switch" class="rvh"><span class="rsw" aria-hidden="true"></span></label><div class="rbox" id="rcBox" hidden><input type="text" id="rcIn" autocomplete="off" spellcheck="false"><p class="rn" id="rcNt"></p></div>';
document.querySelector('#p-bridge .speed').after(rc);
const recip = () => { const on = $('rcOn').checked, v = $('rcIn').value.trim(); return { on, val: v, valid: evmAddrOk(v) }; };
$('rcOn').addEventListener('change', () => { $('rcBox').hidden = !$('rcOn').checked; if ($('rcOn').checked) $('rcIn').focus(); UI.update(); });
$('rcIn').addEventListener('input', () => { const r = recip(); $('rcIn').setAttribute('aria-invalid', r.val && !r.valid ? 'true' : 'false'); UI.update(); });


/* ---------- Swap: saldo del token, atajos de importe y otra wallet de destino ---------- */
const st3 = document.createElement('style');
st3.textContent = '.sbalrow{cursor:pointer;text-decoration:underline dotted;text-underline-offset:3px}';
document.head.appendChild(st3);
const RPC_M = { 'Sonic': 'https://rpc.soniclabs.com', 'Sei': 'https://evm-rpc.sei-apis.com' };
Object.keys(USDC_M).forEach(n => { RPC_M[n] = USDC_M[n][1]; });
for (const n in NETX) RPC_M[n] = NETX[n][0];
const TOKI = store.get('mer-tok', {});
async function tokenInfo(cid, sym) {
  if (cid === 1151111081099710 && SOLMINT[sym]) return { a: SOLMINT[sym][0], d: SOLMINT[sym][1] };
  const k = cid + ':' + sym; if (TOKI[k]) return TOKI[k];
  const d = await lifiFetch('/token', { chain: cid, token: sym });
  TOKI[k] = { a: d.address, d: d.decimals }; store.set('mer-tok', TOKI); return TOKI[k];
}
const SBAL = {};
async function fetchSBal(name, sym, key) {
  const old = SBAL[key] ? SBAL[key].v : null;
  SBAL[key] = { v: old, t: Date.now(), p: true, nat: SBAL[key] && SBAL[key].nat };
  let v = null, nat = false, errM = '';
  try {
    const cid = CID[name], rpc = RPC_M[name];
    if (SOL_LIVE && cid === SOLID && SOLW.pub) { const b = await solBal(sym); v = b.v; nat = b.nat; }
    else if (cid && rpc && acct) {
      const ti = await tokenInfo(cid, sym);
      nat = NATIVE.includes(String(ti.a).toLowerCase());
      const arcU = cid === 5042 && /^USDC$/i.test(sym);
      const hex = nat ? await rpcCall(rpc, 'eth_getBalance', [acct, 'latest']) : await rpcCall(rpc, 'eth_call', [{ to: ti.a, data: '0x70a08231' + pad(acct) }, 'latest']);
      v = Number(BigInt(hex)) / 10 ** ti.d;
      if (arcU) nat = true;
    }
  } catch (e) { console.warn('saldo swap', name, sym, e); errM = (e && e.message) || String(e); }
  SBAL[key] = { v, t: Date.now(), p: false, nat, err: v == null ? errM : '' };
  if (v !== old) UI.updateSwap();
}
const faddr = x => (isSol(x.fc) ? SOLW.pub : acct) || '';
const sbk = () => { const x = UI.sctx(); return x.fc + ':' + (x.fa || x.fs) + ':' + faddr(x); };
function setSPct(pc) {
  if (!UI.isConn()) { connect(); return; }
  const c = SBAL[sbk()]; if (!c || !(c.v > 0)) return;
  let v = c.v * pc; if (pc === 1 && c.nat) v *= 0.97;
  v = Math.floor(v * 1e8) / 1e8;
  $('samt').value = v.toFixed(8).replace(/\.?0+$/, '');
  $('samt').dispatchEvent(new Event('input', { bubbles: true }));
}
{
  const lab = $('samt').closest('.leg').querySelector('.lab');
  const sp2 = document.createElement('span'); sp2.className = 'num sbalrow'; sp2.id = 'sbalrow';
  sp2.innerHTML = '<span id="sbalL"></span>: <span id="sbal">—</span>'; sp2.addEventListener('click', () => setSPct(1));
  lab.appendChild(sp2);
  const row = document.createElement('div'); row.className = 'pcts'; row.id = 'spcts';
  [['25%', .25], ['50%', .5], ['75%', .75], ['Max', 1]].forEach(([t, pcv]) => {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.classList.add('off');
    b.addEventListener('click', () => setSPct(pcv)); row.appendChild(b);
  });
  $('samt').closest('.line').after(row);
  const rcS = document.createElement('div'); rcS.className = 'recip';
  rcS.innerHTML = '<label><input type="checkbox" id="srcOn"><span id="srcLab"></span></label><div class="rbox" id="srcBox" hidden><input type="text" id="srcIn" autocomplete="off" spellcheck="false"><p class="rn" id="srcNt"></p></div>';
  $('stt').closest('.leg').after(rcS);
  $('srcOn').addEventListener('change', () => { $('srcBox').hidden = !$('srcOn').checked; if ($('srcOn').checked) $('srcIn').focus(); UI.updateSwap(); });
  $('srcIn').addEventListener('input', () => UI.updateSwap());
}
function srecip() { const on = $('srcOn').checked, v = $('srcIn').value.trim(), sv = SOL_LIVE && isSol(UI.sctx().tc); return { on, val: v, valid: sv ? b58ok(v) : evmAddrOk(v) }; }
$('srcIn').addEventListener('input', () => { const r = srecip(); $('srcIn').setAttribute('aria-invalid', r.val && !r.valid ? 'true' : 'false'); });
function swapExtras(p) {
  const x = p.x, k = sbk(), c = SBAL[k], R = srecip();
  const cu = $('scust'); const cl = []; if (x.fa) cl.push({ s: x.fs, a: x.fa, n: x.fc }); if (x.ta) cl.push({ s: x.ts, a: x.ta, n: x.tc });
  const vs = cl.map(c => ({ c, v: MER.tokVer ? MER.tokVer(c.n, c.a) : 'no' })), cust = (vs.find(o => o.v === 'no') || {}).c || null, okl = vs.filter(o => o.v === 'cg').map(o => o.c);
  cu.hidden = !cust; if (cust) cu.textContent = tr('tokCustom', { s: cust.s, a: cust.a.slice(0, 6) + '…' + cust.a.slice(-4), n: cust.n });
  const vp = $('sver'); if (vp) { const sh = !cust && okl.length > 0; vp.classList.toggle('on', sh); if (sh) { vp.querySelector('.vt').textContent = tr('tokVer', { s: okl.map(c => c.s).join(', '), n: okl[0].n }); } }
  { const pg = $('speg'), n = [[x.fs, x.fc], [x.ts, x.tc]].filter(o => o[0] === 'USDC' && PEG_USDC.includes(o[1])).map(o => o[1]).filter((v, i, l) => l.indexOf(v) === i); if (pg) { pg.hidden = !n.length; pg.textContent = n.length ? tr('pegUsdc', { n: n.join(', ') }) : ''; } }
  if (x.fcx && x.fcx !== x.fc) return tr('tokWrongNet', { n: x.fcx });
  if (x.tcx && x.tcx !== x.tc) return tr('tokWrongNet', { n: x.tcx });
  if (SOL_LIVE) {
    if ((x.fs === 'SOL' && !p.svF && !x.fa) || (x.ts === 'SOL' && !p.svT && !x.ta)) return tr('tokWrongNet', { n: 'Solana' });
    const okS = (sy, a) => a || /^(SOL|USDC|USDT)$/.test(sy);
    if ((p.svF && !okS(x.fs, x.fa)) || (p.svT && !okS(x.ts, x.ta))) return tr('solTokNo');
  }
  slipSync();
  $('sbalL').textContent = UI.t('balance');
  $('srcLab').textContent = tr('rcLabel'); $('srcIn').placeholder = tr(SOL_LIVE && p.svT ? 'rcPhSol' : 'rcPh'); $('srcIn').setAttribute('aria-label', $('srcIn').placeholder); $('srcNt').textContent = tr('rcNoteS', { n: x.tc });
  $('sfeeLbl').textContent = WAIVED_ ? UI.t('feeWaived') : UI.t('feeLabel').replace('{p}', (SWFEE * 100).toLocaleString(UI.LOC[UI.lang()], { minimumFractionDigits: 2 }));
  if (UI.isConn() && faddr(x) && !p.sol && (!c || (!c.p && Date.now() - c.t > 30000))) fetchSBal(x.fc, x.fa || x.fs, k);
  $('sbal').textContent = UI.isConn() && c && c.v != null ? UI.fmtT(c.v) + ' ' + x.fs : (UI.isConn() && c && c.err ? '— ⚠' : '—'); $('sbal').title = (c && c.err) || '';
  document.querySelectorAll('#spcts button').forEach(b => { b.classList.toggle('off', !(c && c.v > 0)); }); document.querySelectorAll('#spcts').forEach(e => e.classList.toggle('gone', !(UI.isConn() && c && c.v > 0)));
  if (UI.isConn() && p.a > 0 && R.on && !R.valid) return tr('rcBad');
  if (UI.isConn() && p.a > 0 && c && c.v != null && p.a > c.v) return tr('balLowT', { s: x.fs, n: x.fc, b: UI.fmtT(c.v) + ' ' + x.fs });
  return '';
}


/* ---------- Swap: slippage, precio, gas y refrescar ---------- */
const st4 = document.createElement('style');
st4.textContent = '.slip{display:flex;gap:6px;align-items:center;flex-wrap:wrap;justify-content:flex-end}.slip button{border:1px solid var(--line);background:var(--surface);color:var(--fg);border-radius:8px;padding:5px 10px;font:inherit;font-size:12.5px;font-weight:600;cursor:pointer}.slip button[aria-pressed=true]{border-color:var(--accent);color:var(--accent);background:var(--surface-2)}.slip input{width:68px;box-sizing:border-box;border:1px solid var(--line);border-radius:8px;padding:5px 8px;font:inherit;font-size:12.5px;background:var(--surface);color:var(--fg)}.slip input:focus{outline:2px solid var(--accent);outline-offset:1px}.sprice{cursor:pointer;text-align:right}.srf{border:0;background:none;color:var(--muted);cursor:pointer;padding:0 6px;font-size:15px;vertical-align:middle}.srf:hover{color:var(--accent)}#sslipW{font-size:12px;line-height:1.4;color:#9a6a00;margin:2px 0 8px}';
document.head.appendChild(st4);
let slip = String(store.get('mer-slip', '0.005'));
const slipVal = () => (slip === 'auto' ? '' : slip);
function setSlip(v) { slip = String(v); store.set('mer-slip', slip); SW.key = ''; SW.q = {}; SW.errs = {}; UI.updateSwap(); }
{
  const sum = $('sfee').closest('.sum');
  const pr = document.createElement('div'); pr.className = 'r';
  pr.innerHTML = '<span><span id="sprL"></span><button type="button" class="srf" id="srefresh">⟳</button></span><b class="num sprice" id="spr">—</b>';
  sum.insertBefore(pr, sum.firstChild);
  $('spr').addEventListener('click', () => { SW.inv = !SW.inv; UI.updateSwap(); });
  $('srefresh').addEventListener('click', () => { SW.cache.clear(); SW.key = ''; SW.q = {}; SW.errs = {}; UI.updateSwap(); });
  const gr = document.createElement('div'); gr.className = 'r';
  gr.innerHTML = '<span id="sgasL"></span><b class="num" id="sgas">—</b>';
  $('srfee').parentNode.after(gr);
  const sr = document.querySelector('#p-swap [data-i18n="slipL"]').parentNode, old = sr.querySelector('b');
  const sl = document.createElement('div'); sl.className = 'slip'; sl.id = 'sslip';
  [['auto', 'Auto'], ['0.001', '0.1 %'], ['0.005', '0.5 %'], ['0.01', '1 %']].forEach(([v, t]) => {
    const b = document.createElement('button'); b.type = 'button'; b.dataset.v = v; b.textContent = t;
    if (v === 'auto') b.id = 'sslipAuto'; b.addEventListener('click', () => setSlip(v)); sl.appendChild(b);
  });
  const ci = document.createElement('input'); ci.id = 'sslipC'; ci.inputMode = 'decimal'; ci.autocomplete = 'off';
  ci.addEventListener('change', () => {
    const n = parseFloat(String(ci.value).replace(',', '.'));
    if (isFinite(n) && n >= 0.01 && n <= 50) setSlip(String(+(n / 100).toFixed(6))); else { ci.value = ''; UI.updateSwap(); }
  });
  sl.appendChild(ci); sr.replaceChild(sl, old);
  const w = document.createElement('p'); w.className = 'rn'; w.id = 'sslipW'; w.hidden = true; sr.after(w);
}
function slipSync() {
  $('sprL').textContent = tr('priceL'); $('sgasL').textContent = tr('gasL'); $('srefresh').title = tr('refreshQ');
  $('sslipAuto').textContent = tr('slipAuto'); $('sslipC').placeholder = tr('slipC'); $('sslipC').setAttribute('aria-label', tr('slipC'));
  let match = false;
  document.querySelectorAll('#sslip button').forEach(b => { const on = b.dataset.v === slip; b.setAttribute('aria-pressed', String(on)); if (on) match = true; });
  if (!match) { $('sslipC').value = String(+(parseFloat(slip) * 100).toFixed(4)); } else if (document.activeElement !== $('sslipC')) { $('sslipC').value = ''; }
  const high = slip !== 'auto' && parseFloat(slip) > 0.03;
  $('sslipW').hidden = !high; $('sslipW').textContent = high ? tr('slipHigh') : '';
}


/* ---------- tokens personalizados por dirección de contrato ---------- */
{
  const cu = document.createElement('p'); cu.className = 'rn'; cu.id = 'scust'; cu.hidden = true;
  cu.style.cssText = 'font-size:12px;line-height:1.45;color:#9a6a00;margin:8px 2px 0';
  $('spath').before(cu);
  const vp = document.createElement('div'); vp.id = 'sver'; vp.setAttribute('role', 'status');
  vp.innerHTML = '<span class="vb"><svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>CoinGecko</span><span class="vt"></span>';
  $('spath').before(vp);
  const pg = document.createElement('p'); pg.id = 'speg'; pg.hidden = true; pg.style.cssText = cu.style.cssText; $('spath').before(pg);
  const vs = document.createElement('style');
  vs.textContent = '#sver{display:flex;align-items:center;gap:8px;margin:8px 2px 0;font-size:12.5px;color:var(--muted);max-height:0;opacity:0;overflow:hidden;transform:translateY(-3px);transition:opacity .3s ease,max-height .3s ease,transform .3s ease}#sver.on{max-height:40px;opacity:1;transform:none}#sver .vb{display:inline-flex;align-items:center;gap:6px;flex:none;background:#dcfce7;color:#166534;border-radius:999px;padding:4px 10px 4px 7px;font-size:12.5px;font-weight:500}#sver .vb svg{color:#16a34a}#sver .vt{min-width:0}[data-mode=dark] #sver .vb{background:rgba(22,163,74,.18);color:#86efac}';
  document.head.appendChild(vs);
}
{ const V = {en:'{s} verified on {n}',es:'{s} verificado en {n}',pt:'{s} verificado em {n}',fr:'{s} vérifié sur {n}',de:'{s} verifiziert auf {n}',it:'{s} verificato su {n}',tr:'{s}, {n} üzerinde doğrulandı',vi:'{s} đã xác minh trên {n}',id:'{s} terverifikasi di {n}',ja:'{n} 上で {s} を確認済み',ko:'{n}의 {s} 확인됨',hi:'{n} पर {s} सत्यापित',ru:'{s} подтверждён в сети {n}',zh:'{s} 已在 {n} 上验证'}; for (const k in V) if (L[k]) L[k].tokVer = V[k]; }
/* logos de los tokens base desde LI.FI (cache 7 dias, sin contar contra el limite de cotizaciones) */
{
  const NAT = '0x0000000000000000000000000000000000000000';
  const BASE = { USDC: [1, '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48'], ETH: [1, NAT], USDT: [1, '0xdAC17F958D2ee523a2206206994597C13D831ec7'], SOL: [1151111081099710, 'So11111111111111111111111111111111111111112'], WBTC: [1, '0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599'], AVAX: [43114, NAT], POL: [137, NAT], ARB: [42161, '0x912CE59144191C1204E64559FE8253a0e49E6548'], OP: [10, '0x4200000000000000000000000000000000000042'] };
  const TL = store.get('mer-tlogo', {}), WEEK = 6048e5;
  const apply = () => { let ch = false; UI.TOKENS.forEach(t => { const c = TL[t[0]]; if (!t[6] && c && c.u && !t[7]) { t[7] = c.u; ch = true; } }); if (ch && UI.refreshDots) { UI.refreshDots(); CS_SYNC(); } };
  const CS_SYNC = () => { try { UI.refreshTok(); } catch (e) { } };
  apply();
  (async () => {
    for (const [sym, [cid, addr]] of Object.entries(BASE)) {
      if (TL[sym] && Date.now() - TL[sym].t < WEEK) continue;
      try {
        const r = await fetch(CFG.lifiBase + '/token?' + new URLSearchParams({ chain: cid, token: addr }));
        if (!r.ok) continue; const d = await r.json();
        if (d && /^https:\/\//.test(d.logoURI || '')) { TL[sym] = { u: d.logoURI, t: Date.now() }; store.set('mer-tlogo', TL); apply(); }
      } catch (e) { }
    }
  })();
}
const CT = store.get('mer-ctok', []);
function addTokEntry(e) { return UI.TOKENS.findIndex(t => t[4] && t[4].toLowerCase() === e[4].toLowerCase() && t[6] === e[6]) >= 0 ? -1 : UI.TOKENS.push(e) - 1; }
CT.forEach(e => addTokEntry(e)); UI.refreshTok();
window.MER.tr = tr;
window.MER.resolveToken = async (selId, addr) => {
  try {
    const name = UI.CHAINS[+$(selId === 'sft' ? 'sfc' : 'stc').value][0], cid = CID[name];
    if (!cid) return -1;
    const ex = UI.TOKENS.findIndex(t => t[4] && t[4].toLowerCase() === addr.toLowerCase() && t[6] === name);
    if (ex >= 0) {
      if (!UI.TOKENS[ex][7]) {
        const d0 = await lifiFetch('/token', { chain: cid, token: addr }).catch(() => null);
        const lg = d0 && /^https:\/\//.test(d0.logoURI || '') ? d0.logoURI : '';
        if (lg) { UI.TOKENS[ex][7] = lg; const k = CT.findIndex(t => t[4] && t[4].toLowerCase() === addr.toLowerCase() && t[6] === name); if (k >= 0) { CT[k][7] = lg; store.set('mer-ctok', CT.slice(-30)); } }
      }
      return ex;
    }
    const d = await lifiFetch('/token', { chain: cid, token: addr });
    if (!d || !d.symbol || d.decimals == null || !d.address) return -1;
    const e = [String(d.symbol).slice(0, 12), '', parseInt(d.address.slice(2, 5), 16) % 360 || 0, 't', d.address, d.decimals, name, /^https:\/\//.test(d.logoURI || '') ? d.logoURI : ''];
    const i = addTokEntry(e);
    if (i >= 0) { CT.push(e); store.set('mer-ctok', CT.slice(-30)); }
    return i;
  } catch (er) { console.warn('token', er); return -1; }
};


/* ---------- Swap: selector unico (token con insignia de red) y porcentajes discretos ---------- */
{
  const css = document.createElement('style');
  css.textContent = '#p-swap .pair{display:none}.mpill{position:relative;flex:none}.mpb{display:flex;align-items:center;gap:10px;background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:9px;cursor:pointer;font:inherit;color:var(--fg);text-align:left}.mpb:hover,.mpill.open .mpb{border-color:var(--accent)}.mpi{position:relative;width:36px;height:36px;flex:none}.mpi>.dot{width:36px;height:36px}.mpi .bd{position:absolute;right:-5px;bottom:-5px;width:19px;height:19px;border-radius:50%;border:2px solid var(--surface);background:var(--surface);display:grid;place-items:center;overflow:hidden;box-sizing:border-box}.mpi .bd .dot{width:100%;height:100%;box-shadow:none}.mpt{display:flex;flex-direction:column;line-height:1.25;min-width:0;margin-right:15px}.mpt b{font-size:18px;font-weight:700}.mpt small{font-size:11.5px;color:var(--muted);font-weight:400;white-space:nowrap}.mpc{color:var(--muted);font-size:10px}.mpp{position:absolute;top:calc(100% + 10px);right:0;z-index:40;width:340px;max-width:calc(100vw - 48px);background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:10px;box-shadow:0 24px 60px -18px var(--glow),0 10px 30px -10px rgba(0,0,0,.35);animation:pop .14s ease-out;transform-origin:top right;text-align:left}.mpp h4{margin:10px 2px 6px;font-size:12px;font-weight:700;color:var(--muted)}.mnb{display:flex;align-items:center;gap:8px;width:100%;margin:8px 0 2px;border:1px solid var(--line);background:var(--surface);color:var(--fg);border-radius:12px;padding:7px 12px 7px 10px;font:inherit;font-size:14px;font-weight:700;cursor:pointer}.mnb:hover,.mnb[aria-expanded=true]{border-color:var(--accent)}.mnl{font-size:12px;font-weight:700;color:var(--muted)}.mnv{display:flex;align-items:center;gap:8px;margin-left:auto}.mnv .dot{width:22px;height:22px}.mpn{margin:6px 0 4px;display:flex;flex-direction:column;gap:2px;max-height:210px;overflow-y:auto;border:1px solid var(--line);border-radius:12px;padding:4px;scrollbar-width:thin;scrollbar-color:var(--line) transparent}.mpn .cs-opt .dot{width:24px;height:24px}.mpn .mpn-q{position:sticky;top:0;z-index:1;flex:none;margin:0 0 4px}.mpn .cs-opt[hidden]{display:none!important}.mpp .cs-list{max-height:220px}.pcts{gap:16px;margin-top:4px}.pcts button{flex:none;border:0;background:none;color:var(--pct,#111);border-radius:0;padding:2px 0;font-size:12.5px;font-weight:700;text-decoration:underline;text-underline-offset:3px}.pcts button:hover:not(:disabled){color:var(--accent)}';
  css.textContent += '.cs-bal{margin-left:auto;text-align:right;display:flex;flex-direction:column;line-height:1.25;padding-left:10px;flex:none}.cs-bal b{font-weight:600;font-size:14px}.cs-bal small{color:var(--muted);font-size:12px}.cs-hd{padding:8px 14px 4px;font-size:11.5px;font-weight:700;letter-spacing:0;text-transform:uppercase;color:var(--muted)}';
  document.head.appendChild(css);
  const LF = {}, LFP = {};
  const loadList = cid => LFP[cid] || (LFP[cid] = fetch(CFG.lifiBase + '/tokens?' + new URLSearchParams({ chains: cid })).then(r => r.json()).then(j => { LF[cid] = ((j && j.tokens && j.tokens[cid]) || []).filter(t => t && t.address && t.symbol && t.decimals != null); }).catch(() => { LF[cid] = []; setTimeout(() => { delete LFP[cid]; delete LF[cid]; }, 30000); }));
  /* verificacion de tokens con CoinGecko (contrato publicado con ranking de mercado). CoinMarketCap no se puede usar desde el navegador (exige clave privada y no admite CORS). */
  const VER = {}, CGP = { 'Ethereum': 'ethereum', 'Base': 'base', 'Arbitrum': 'arbitrum-one', 'OP Mainnet': 'optimistic-ethereum', 'Avalanche': 'avalanche', 'Polygon PoS': 'polygon-pos', 'Linea': 'linea', 'Unichain': 'unichain', 'Sonic': 'sonic', 'World Chain': 'world-chain', 'Sei': 'sei-v2', 'Solana': 'solana', 'BNB Chain': 'binance-smart-chain', 'HyperEVM': 'hyperevm', 'Monad': 'monad', 'Plasma': 'plasma', 'Ink': 'ink', 'X Layer': 'x-layer', 'Cronos': 'cronos', 'Arc': 'arc', 'XDC': 'xdc-network', 'Plume': 'plume-network', 'Morph': 'morph-l2', 'Mantle': 'mantle', 'Gnosis': 'xdai', 'Berachain': 'berachain', 'Scroll': 'scroll', 'ZKsync': 'zksync', 'Celo': 'celo', 'Abstract': 'abstract', 'Soneium': 'soneium', 'MegaETH': 'megaeth' };
  async function verRun(cn, addr, k) {
    let st = 'no';
    try {
      const lo = addr.toLowerCase();
      if (CGP[cn]) {
        const r = await fetch('https://api.coingecko.com/api/v3/coins/' + CGP[cn] + '/contract/' + (cn === 'Solana' ? addr : lo));
        if (r.ok) { const j = await r.json(); if (j && j.id && j.market_cap_rank) st = 'cg'; }
      }
    } catch (e) { }
    VER[k] = { s: st, t: Date.now() };
    UI.updateSwap();
  }
  MER.tokVer = (cn, addr) => {
    const k = cn + ':' + String(addr).toLowerCase(), v = VER[k];
    if (v && (v.s !== 'no' || Date.now() - v.t < 120000 || v.p)) return v.p ? undefined : v.s;
    VER[k] = { s: v ? v.s : undefined, t: Date.now(), p: true };
    verRun(cn, addr, k);
    return undefined;
  };

  /* tokens de la wallet: Multicall3 sobre la lista de LI.FI (solo tokens con precio) */
  const WALL = {}, MC3 = '0xcA11bde05977b3631167028862bE2a173976CA11', MC3X = { 'ZKsync': '0xF9cda624FBC7e059355ce98a31693d299FACd963', 'Abstract': '0xAa4De41dba0Ca5dCBb288b7cC6b708F3aaC759E7' };
  const w32 = n => BigInt(n).toString(16).padStart(64, '0');
  const encMC = addrs => { const n = addrs.length; let h = '82ad56cb' + w32(32) + w32(n); for (let i = 0; i < n; i++) h += w32(n * 32 + i * 192); for (const a of addrs) h += w32(a) + w32(1) + w32(96) + w32(36) + '70a08231' + pad(acct) + '0'.repeat(56); return h; };
  const decMC = (hex, n) => { const h = String(hex).slice(2), W = i => BigInt('0x' + h.slice(i * 64, i * 64 + 64)), out = []; for (let i = 0; i < n; i++) { const st = 2 + Number(W(2 + i)) / 32, ok = W(st) === 1n, bo = Number(W(st + 1)) / 32, len = Number(W(st + bo)); out.push(ok && len === 32 ? W(st + bo + 1) : 0n); } return out; };
  const wkey = cn => (CID[cn] || 0) + ':' + ((isSol(cn) ? SOLW.pub : acct) || '').toLowerCase();
  const isTokAddr = (raw, cn) => isSol(cn) ? b58ok(raw) : /^0x[0-9a-fA-F]{40}$/.test(raw);
  function scanSol(cn) {
    if (!SOL_LIVE || !SOLW.pub) return Promise.resolve([]);
    const key = wkey(cn), c = WALL[key]; if (c && (c.p || Date.now() - c.t < 60000)) return c.p || Promise.resolve(c.items);
    const me = SOLW.pub, ent = WALL[key] = { t: 0, items: (c && c.items) || [], p: null };
    ent.p = (async () => {
      await loadList(SOLID); const by = new Map((LF[SOLID] || []).filter(t => t.priceUSD && +t.priceUSD > 0).map(t => [t.address, t])), found = [];
      const nat = by.get(SOLNAT) || (LF[SOLID] || []).find(t => t.address === SOLNAT);
      if (nat) { try { const v = await solRpc('getBalance', [me]); if (v.value > 0) found.push([nat, v.value / 1e9]); } catch (e) { } }
      let ok = false;
      for (const prog of ['TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA', 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPSxb']) {
        try {
          const r = await solRpc('getTokenAccountsByOwner', [me, { programId: prog }, { encoding: 'jsonParsed' }]); ok = true;
          const acc = {}; ((r && r.value) || []).forEach(a => { const i = a.account.data.parsed.info; acc[i.mint] = (acc[i.mint] || 0) + Number(i.tokenAmount.uiAmountString || i.tokenAmount.uiAmount || 0); });
          for (const m in acc) { const t = by.get(m); if (t && acc[m] > 0) found.push([t, acc[m]]); }
        } catch (e) { console.warn('Solana scan', prog, e && e.message); }
      }
      const items = found.map(([t, bal]) => ({ t, bal, usd: bal * +t.priceUSD })).filter(x => x.usd >= 0.01).sort((a, b) => b.usd - a.usd);
      if (SOLW.pub === me) WALL[key] = { t: Date.now(), items, p: null };
      return items;
    })().catch(() => { WALL[key] = { t: Date.now(), items: [], p: null }; return []; });
    return ent.p;
  }
  function scanWallet(cn) {
    if (isSol(cn)) return scanSol(cn);
    const cid = CID[cn], rpc = RPC_M[cn]; if (!acct || !cid || !rpc) return Promise.resolve([]);
    const key = wkey(cn), c = WALL[key]; if (c && (c.p || Date.now() - c.t < 60000)) return c.p || Promise.resolve(c.items);
    const me = acct, ent = WALL[key] = { t: 0, items: (c && c.items) || [], p: null };
    ent.p = (async () => {
      await loadList(cid); const cand = (LF[cid] || []).filter(t => t.priceUSD && +t.priceUSD > 0).slice(0, 800), found = [];
      const nat = cand.filter(t => NATIVE.includes(String(t.address).toLowerCase())), erc = cand.filter(t => !NATIVE.includes(String(t.address).toLowerCase())), chunks = [];
      for (let i = 0; i < erc.length; i += 200) chunks.push(erc.slice(i, i + 200));
      await Promise.all(chunks.map(async ch => { try { const b = decMC(await rpcCall(rpc, 'eth_call', [{ to: MC3X[cn] || MC3, data: '0x' + encMC(ch.map(t => t.address)) }, 'latest']), ch.length); ch.forEach((t, i) => { if (b[i] > 0n) found.push([t, b[i]]); }); } catch (e) { console.warn('multicall', cn, e); } }));
      if (nat[0]) { try { const v = BigInt(await rpcCall(rpc, 'eth_getBalance', [me, 'latest'])); if (v > 0n) found.push([nat[0], v]); } catch (e) { } }
      const items = found.map(([t, raw]) => { const bal = Number(raw) / 10 ** t.decimals; return { t, bal, usd: bal * +t.priceUSD }; }).filter(x => x.usd >= 0.01).sort((a, b) => b.usd - a.usd);
      if (acct === me) WALL[key] = { t: Date.now(), items, p: null };
      return items;
    })().catch(() => { WALL[key] = { t: Date.now(), items: [], p: null }; return []; });
    return ent.p;
  }
  /* un token base solo se ofrece en una red si LI.FI lo tiene allí (con la lista aún sin cargar, se muestra) */
  const SYMS = {};
  const baseOn = (s, cn) => { if (s === 'SOL' && !isSol(cn)) return false; const L = LF[CID[cn]]; if (!L || !L.length || isSol(cn)) return true; const S = SYMS[cn] && SYMS[cn].n === L.length ? SYMS[cn].s : (SYMS[cn] = { n: L.length, s: new Set(L.map(t => t.symbol)) }).s; return S.has(s); };
  /* si el token elegido no existe en la red nueva, pasa a la moneda nativa de esa red */
  const fixTok = async (cn, selC, selT, done) => { if (isSol(cn) || !NETX[cn]) return; const cid = CID[cn]; await loadList(cid); const cur = UI.TOKENS[+selT.value]; if (UI.CHAINS[+selC.value][0] !== cn || !cur || (cur[6] ? cur[6] === cn : baseOn(cur[0], cn))) return; const nt = (LF[cid] || []).find(t => NATIVE.includes(String(t.address).toLowerCase())); if (!nt) return; const b = UI.TOKENS.findIndex(t => !t[6] && t[0] === nt.symbol); let i = b; if (b < 0) { const e = lfEntry(nt, cn); i = addTokEntry(e); if (i < 0) i = UI.TOKENS.findIndex(y => y[4] && y[4].toLowerCase() === e[4].toLowerCase() && y[6] === cn); UI.refreshTok(); } if (i >= 0) { selT.value = i; selT.dispatchEvent(new Event('change')); done(); } };
  const lfEntry = (t, cn) => [String(t.symbol).slice(0, 12), '', parseInt(String(t.address).slice(2, 5), 16) % 360 || 0, 't', t.address, t.decimals, cn, /^https:\/\//.test(t.logoURI || '') ? t.logoURI : ''];
  const SIDES = { f: ['sfc', 'sft'], t: ['stc', 'stt'] }, pills = {};
  const closeAll = () => { Object.values(pills).forEach(p => p.close()); };
  Object.entries(SIDES).forEach(([k, [cid, tid]]) => {
    const line = (k === 'f' ? $('samt') : $('srecv')).closest('.line');
    const wrap = document.createElement('div'); wrap.className = 'mpill';
    wrap.innerHTML = '<button type="button" class="mpb" aria-haspopup="listbox" aria-expanded="false"><span class="mpi"><span class="dot"></span><span class="bd"><span class="dot"></span></span></span><span class="mpt"><b></b><small></small></span><span class="mpc">▾</span></button><div class="mpp" hidden><input class="cs-search" name="mp-search" autocomplete="off" spellcheck="false"><button type="button" class="mnb" aria-expanded="false"><span class="mnl"></span><span class="mnv"></span><span class="mpc">▾</span></button><div class="mpn" hidden></div><h4 class="hT"></h4><div class="cs-list" role="listbox"></div></div>';
    line.appendChild(wrap);
    const btn = wrap.querySelector('.mpb'), pop = wrap.querySelector('.mpp'), q = wrap.querySelector('.cs-search'), nets = wrap.querySelector('.mpn'), nb = wrap.querySelector('.mnb'), list = wrap.querySelector('.cs-list');
    const selC = $(cid), selT = $(tid);
    const paint = () => {
      const c = UI.CHAINS[+selC.value], t = UI.TOKENS[+selT.value]; if (!c || !t) return;
      const ds = wrap.querySelectorAll('.mpi .dot'); UI.dotStyle(ds[0], t); UI.dotStyle(ds[1], c);
      wrap.querySelector('.mpt b').textContent = t[0]; wrap.querySelector('.mpt small').textContent = tr('onNet', { n: c[0] });
      btn.setAttribute('aria-label', t[0] + ' ' + tr('onNet', { n: c[0] }));
    };
    const fire = el => el.dispatchEvent(new Event('change'));
    const render = () => {
      const raw = q.value.trim(), ql = raw.toLowerCase(), cn = UI.CHAINS[+selC.value][0], isA = isTokAddr(raw, cn);
      wrap.querySelector('.mnl').textContent = tr('mpNet'); { const v = wrap.querySelector('.mnv'); v.innerHTML = ''; const d0 = document.createElement('span'); d0.className = 'dot'; UI.dotStyle(d0, UI.CHAINS[+selC.value]); v.appendChild(d0); v.appendChild(document.createTextNode(cn)); } wrap.querySelector('.hT').textContent = tr('mpTok'); q.placeholder = UI.t('searchTok');
      nets.innerHTML = '';
      /* buscador de redes dentro del desplegable */
      const nq = document.createElement('input'); nq.className = 'cs-search mpn-q'; nq.name = 'mp-net-search-' + k; nq.autocomplete = 'off'; nq.spellcheck = false; nq.placeholder = UI.t('searchPh'); nq.setAttribute('aria-label', UI.t('searchPh'));
      const nf = () => { const v = nq.value.trim().toLowerCase(), al = { 'BNB Chain': 'bsc binance smart chain', 'OP Mainnet': 'optimism', 'Polygon PoS': 'matic', 'World Chain': 'worldcoin', 'HyperEVM': 'hyperliquid', 'Gnosis': 'xdai' }; let any = 0; nets.querySelectorAll('.cs-opt').forEach(o => { const n = o.querySelector('.cs-on').textContent, ok = !v || (n + ' ' + (al[n] || '')).toLowerCase().includes(v); o.hidden = !ok; if (ok) any++; }); nn.hidden = any > 0; };
      const nn = document.createElement('div'); nn.className = 'cs-none'; nn.hidden = true; nn.textContent = UI.t('noRes');
      nq.addEventListener('input', nf); nq.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); const o = nets.querySelector('.cs-opt:not([hidden])'); if (o) o.click(); } else if (e.key === 'Escape') { e.preventDefault(); nb.click(); nb.focus(); } });
      nets.append(nq, nn);
      UI.CHAINS.forEach((c, i) => {
        if (UI.offN(c[0], 's')) return;
        const o = document.createElement('div'); o.className = 'cs-opt'; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', String(i === +selC.value));
        const d = document.createElement('span'); d.className = 'dot'; UI.dotStyle(d, c);
        const nm = document.createElement('span'); nm.className = 'cs-on'; nm.textContent = c[0];
        const ck = document.createElement('span'); ck.className = 'cs-ck'; ck.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
        o.append(d, nm, ck); o.addEventListener('mousedown', e => e.preventDefault());
        o.addEventListener('click', () => { selC.value = i; fire(selC); paint(); nets.hidden = true; nb.setAttribute('aria-expanded', 'false'); render(); fixTok(c[0], selC, selT, () => { paint(); if (!pop.hidden) render(); }); });
        nets.appendChild(o);
      });
      list.innerHTML = ''; let n = 0;
      const WSK = new Set(), cnW = CID[cn];
      if (!isA && cnW && (isSol(cn) ? SOL_LIVE && SOLW.pub : acct && RPC_M[cn])) {
        const wl = WALL[wkey(cn)];
        if (!wl || (!wl.p && Date.now() - wl.t > 60000)) scanWallet(cn).then(() => { if (!pop.hidden && UI.CHAINS[+selC.value][0] === cn) render(); });
        if (!wl || wl.p) { if (!wl || !wl.items.length) { const o = document.createElement('div'); o.className = 'cs-none'; o.textContent = tr('wtScan'); list.appendChild(o); } }
        let its = wl ? wl.items : []; if (ql) its = its.filter(x => String(x.t.symbol).toLowerCase().indexOf(ql) >= 0 || String(x.t.name || '').toLowerCase().indexOf(ql) >= 0);
        if (its.length) {
          const hd = document.createElement('div'); hd.className = 'cs-hd'; hd.textContent = tr('wtYour'); list.appendChild(hd);
          const baseSyms = new Set(UI.TOKENS.filter(t => !t[6] && baseOn(t[0], cn)).map(t => t[0]));
          its.forEach(x => {
            const t = x.t, e = lfEntry(t, cn), isB = baseSyms.has(String(t.symbol).slice(0, 12)); n++;
            WSK.add(isB ? 'b:' + e[0] : 'a:' + String(t.address).toLowerCase());
            const o = document.createElement('div'); o.className = 'cs-opt'; o.setAttribute('role', 'option');
            const d = document.createElement('span'); d.className = 'dot'; UI.dotStyle(d, isB ? (UI.TOKENS.find(y => !y[6] && y[0] === e[0]) || e) : e);
            const nm = document.createElement('span'); nm.className = 'cs-on'; nm.textContent = e[0];
            const bl = document.createElement('span'); bl.className = 'cs-bal'; const b1 = document.createElement('b'); b1.textContent = UI.fmtT(x.bal); const b2 = document.createElement('small'); b2.textContent = fiat(x.usd); bl.append(b1, b2);
            o.append(d, nm, bl); o.addEventListener('mousedown', ev => ev.preventDefault());
            o.addEventListener('click', () => {
              let i;
              if (isB) i = UI.TOKENS.findIndex(y => !y[6] && y[0] === e[0]);
              else { i = addTokEntry(e); if (i < 0) i = UI.TOKENS.findIndex(y => y[4] && y[4].toLowerCase() === e[4].toLowerCase() && y[6] === e[6]); else { CT.push(e); store.set('mer-ctok', CT.slice(-30)); } UI.refreshTok(); }
              selT.value = i; fire(selT); paint(); close(true);
            });
            list.appendChild(o);
          });
          const hd2 = document.createElement('div'); hd2.className = 'cs-hd'; hd2.textContent = tr('wtAll'); list.appendChild(hd2);
        }
      }
      UI.TOKENS.forEach((t, i) => {
        if (UI.offN(t[0], 's')) return; if (t[6] && t[6] !== cn) return; if (!t[6] && !baseOn(t[0], cn)) return; if (WSK.has(t[6] ? 'a:' + String(t[4]).toLowerCase() : 'b:' + t[0])) return; if (ql && !isA && t[0].toLowerCase().indexOf(ql) < 0) return; n++;
        const o = document.createElement('div'); o.className = 'cs-opt'; o.setAttribute('role', 'option'); o.setAttribute('aria-selected', String(i === +selT.value));
        const d = document.createElement('span'); d.className = 'dot'; UI.dotStyle(d, t);
        const nm = document.createElement('span'); nm.className = 'cs-on'; nm.textContent = t[0] + (t[6] ? '  ·  ' + t[4].slice(0, 6) + '…' + t[4].slice(-4) : '');
        const ck = document.createElement('span'); ck.className = 'cs-ck'; ck.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg>';
        o.append(d, nm, ck); o.addEventListener('mousedown', e => e.preventDefault());
        o.addEventListener('click', () => { selT.value = i; fire(selT); paint(); close(true); });
        list.appendChild(o);
      });
      const cnum = CID[cn];
      if (cnum && !isA) {
        const L = LF[cnum];
        if (!L) { const o = document.createElement('div'); o.className = 'cs-none'; o.textContent = tr('tokList'); list.appendChild(o); n++; loadList(cnum).then(() => { if (!pop.hidden && UI.CHAINS[+selC.value][0] === cn) render(); }); }
        else {
          const baseS = new Set(UI.TOKENS.filter(t => !t[6] && baseOn(t[0], cn)).map(t => t[0])), have = new Set(UI.TOKENS.filter(t => t[6] === cn).map(t => String(t[4]).toLowerCase()));
          let arr = L.filter(t => !baseS.has(t.symbol) && !have.has(String(t.address).toLowerCase()) && !WSK.has('a:' + String(t.address).toLowerCase()));
          if (ql) {
            const sc = t => { const y = String(t.symbol).toLowerCase(), m = String(t.name || '').toLowerCase(); return y === ql ? 0 : y.startsWith(ql) ? 1 : y.includes(ql) ? 2 : m.startsWith(ql) ? 3 : m.includes(ql) ? 4 : 9; };
            arr = arr.map(t => [sc(t), t]).filter(x => x[0] < 9).sort((a, b) => a[0] - b[0]).map(x => x[1]);
          } else arr = arr.filter(t => t.logoURI && t.priceUSD).concat(arr.filter(t => !(t.logoURI && t.priceUSD)));
          if (!ql) { const ix = arr.findIndex(t => NATIVE.includes(String(t.address).toLowerCase())); if (ix > 0) arr.unshift(arr.splice(ix, 1)[0]); }
          const tot = arr.length; arr = arr.slice(0, 100); n += arr.length;
          arr.forEach(t => {
            const e = lfEntry(t, cn), o = document.createElement('div'); o.className = 'cs-opt'; o.setAttribute('role', 'option');
            const d = document.createElement('span'); d.className = 'dot'; UI.dotStyle(d, e);
            const nm = document.createElement('span'); nm.className = 'cs-on'; nm.textContent = e[0];
            if (t.name && t.name !== t.symbol) { const sm = document.createElement('small'); sm.textContent = '  ' + String(t.name).slice(0, 28); sm.style.cssText = 'color:var(--muted);font-weight:500;font-size:12px'; nm.appendChild(sm); }
            o.append(d, nm); o.addEventListener('mousedown', ev => ev.preventDefault());
            o.addEventListener('click', () => {
              let i = addTokEntry(e);
              if (i < 0) i = UI.TOKENS.findIndex(x => x[4] && x[4].toLowerCase() === e[4].toLowerCase() && x[6] === e[6]); else { CT.push(e); store.set('mer-ctok', CT.slice(-30)); }
              UI.refreshTok(); selT.value = i; fire(selT); paint(); close(true);
            });
            list.appendChild(o);
          });
          if (tot > arr.length) { const o = document.createElement('div'); o.className = 'cs-none'; o.textContent = tr('tokMore', { n: arr.length, m: tot }); list.appendChild(o); }
        }
      }
      if (isA) {
        const o = document.createElement('div'); o.className = 'cs-opt'; o.setAttribute('role', 'option'); o.textContent = tr('addTok', { a: raw.slice(0, 6) + '…' + raw.slice(-4) });
        o.addEventListener('mousedown', e => e.preventDefault());
        o.addEventListener('click', () => { o.textContent = tr('tokLoad'); MER.resolveToken(tid, raw).then(i => { if (i >= 0) { UI.refreshTok(); selT.value = i; fire(selT); paint(); close(true); } else o.textContent = tr('tokNone'); }); });
        list.appendChild(o);
      } else if (!n) { const o = document.createElement('div'); o.className = 'cs-none'; o.textContent = UI.t('noTok'); list.appendChild(o); }
    };
    const open = () => { closeAll(); pop.hidden = false; wrap.classList.add('open'); btn.setAttribute('aria-expanded', 'true'); nets.hidden = true; nb.setAttribute('aria-expanded', 'false'); q.value = ''; render(); q.focus(); };
    const close = back => { if (pop.hidden) return; pop.hidden = true; wrap.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); if (back) btn.focus(); };
    btn.addEventListener('click', e => { e.stopPropagation(); pop.hidden ? open() : close(); });
    pop.addEventListener('click', e => e.stopPropagation());
    nb.addEventListener('click', () => { nets.hidden = !nets.hidden; nb.setAttribute('aria-expanded', String(!nets.hidden));  if (!nets.hidden) { const i = nets.querySelector('.mpn-q'); if (i) { i.value = ''; i.dispatchEvent(new Event('input')); if (matchMedia('(hover:hover)').matches) i.focus({ preventScroll: true }); } } });
    q.addEventListener('input', render);
    q.addEventListener('keydown', e => { if (e.key === 'Escape') { e.preventDefault(); close(true); } else if (e.key === 'Enter') { e.preventDefault(); const os = list.querySelectorAll('.cs-opt'), o = isTokAddr(q.value.trim(), UI.CHAINS[+selC.value][0]) ? os[os.length - 1] : os[0]; if (o) o.click(); } });
    pills[k] = { close, paint };
    [selC, selT].forEach(s => s.addEventListener('change', paint));
    paint();
  });
  document.addEventListener('click', closeAll);
  pillPaint = () => { Object.values(pills).forEach(p => p.paint()); };
}


/* ---------- modo oscuro (grises y negros) ---------- */
{
  const root = document.documentElement, right = document.querySelector('.right');
  const mq = window.matchMedia ? matchMedia('(prefers-color-scheme: dark)') : null;
  const PL = { en: {"pref": "Global preferences", "theme": "Theme", "lang": "Language", "cur": "Currency", "cnote": "Approximate values for reference only. Your transactions are unaffected.", "cerr": "Exchange rates are unavailable right now. Showing USD.", "auto": "Auto", "light": "Light", "dark": "Dark"} };
  const pl = k => { const d = window.__I18N && window.__I18N[UI.lang()], x = d && d.PL; return x && x[k] != null ? x[k] : PL.en[k]; };
  const mode = () => { let m = store.get('mer-theme', null); if (m !== 'dark' && m !== 'auto') m = 'light'; return m; };
  const apply = () => { const m = mode(); const d = m === 'dark' || (m === 'auto' && mq && mq.matches); if (d) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme'); };
  const I = { auto: '<span class="tx">Auto</span>', light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>', dark: '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8Z"/></svg>' };
  const b = document.createElement('button'); b.type = 'button'; b.id = 'prefBtn'; b.setAttribute('aria-haspopup', 'true'); b.setAttribute('aria-expanded', 'false');
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>';
  const pop = document.createElement('div'); pop.id = 'prefPop'; pop.setAttribute('role', 'dialog');
  pop.innerHTML = '<h3 class="pf-h"></h3><div class="pf-row"><span class="pf-l pf-lt"></span><div class="tseg" role="group"></div></div><button type="button" class="pf-row pf-lang" aria-expanded="false"><span class="pf-l pf-ll"></span><span class="pf-sel"><span class="pf-cur"></span><i class="pf-chev"></i></span></button><div class="pf-list" role="listbox"><div class="pf-in"></div></div><button type="button" class="pf-row pf-lang pf-curr" aria-expanded="false"><span class="pf-l pf-cl"></span><span class="pf-sel"><span class="pf-cv"></span><i class="pf-chev"></i></span></button><div class="pf-list pf-clist" role="listbox"><div class="pf-in"></div></div><p class="pf-note" hidden></p>';
  const seg = pop.querySelector('.tseg');
  ['auto', 'light', 'dark'].forEach(m => { const x = document.createElement('button'); x.type = 'button'; x.dataset.m = m; x.innerHTML = I[m]; x.addEventListener('click', () => { store.set('mer-theme', m); apply(); lab(); }); seg.append(x); });
  const lab = () => { const m = mode(); seg.querySelectorAll('button').forEach(x => { const on = x.dataset.m === m; x.setAttribute('aria-pressed', String(on)); x.setAttribute('aria-label', pl(x.dataset.m)); x.title = pl(x.dataset.m); }); pop.querySelector('.pf-h').textContent = pl('pref'); pop.querySelector('.pf-lt').textContent = pl('theme'); pop.querySelector('.pf-ll').textContent = pl('lang'); pop.querySelector('.pf-cl').textContent = pl('cur'); if (typeof csync === 'function') csync(); b.title = b.dataset.t = pl('pref'); b.setAttribute('aria-label', pl('pref')); };
  const set = o => { pop.classList.toggle('on', o); b.setAttribute('aria-expanded', String(o)); if (!o) { if (typeof lopen === 'function') lopen(false); if (typeof copen === 'function') copen(false); } };
  b.addEventListener('click', e => { e.stopPropagation(); set(!pop.classList.contains('on')); });
  document.addEventListener('click', e => { if (pop.classList.contains('on') && !pop.contains(e.target) && !b.contains(e.target)) set(false); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && pop.classList.contains('on')) { set(false); b.focus(); } });
  if (mq && mq.addEventListener) mq.addEventListener('change', () => { if (mode() === 'auto') apply(); });
  const sel = $('lang'), lrow = pop.querySelector('.pf-lang'), lbox = pop.querySelector('.pf-list'), lin = pop.querySelector('.pf-in'), lcur = pop.querySelector('.pf-cur');
  sel.style.display = 'none'; pop.append(sel);
  [...sel.options].forEach(op => { const x = document.createElement('button'); x.type = 'button'; x.setAttribute('role', 'option'); x.dataset.v = op.value; x.textContent = op.textContent; x.innerHTML += '<i class="pf-ck"></i>'; x.addEventListener('click', () => { sel.value = op.value; sel.dispatchEvent(new Event('change', { bubbles: true })); lopen(false); }); lin.append(x); });
  const lopen = o => { if (o) copen(false); lbox.classList.toggle('on', o); lrow.setAttribute('aria-expanded', String(o)); if (o) { const a = lin.querySelector('[aria-selected=true]'); lin.scrollTop = a ? Math.max(0, a.offsetTop - 60) : 0; } };
  lrow.addEventListener('click', () => lopen(!lbox.classList.contains('on')));
  const lsync = () => { const cur = sel.options[sel.selectedIndex]; lcur.textContent = cur ? cur.textContent : ''; lin.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', String(x.dataset.v === sel.value))); };
  sel.addEventListener('change', () => setTimeout(lsync, 0)); lsync();
  const FLG = {"USD":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#fff\"/><rect x=\"0\" y=\"0.0\" width=\"24\" height=\"3.48\" fill=\"#b22234\"/><rect x=\"0\" y=\"6.86\" width=\"24\" height=\"3.48\" fill=\"#b22234\"/><rect x=\"0\" y=\"13.71\" width=\"24\" height=\"3.48\" fill=\"#b22234\"/><rect x=\"0\" y=\"20.57\" width=\"24\" height=\"3.48\" fill=\"#b22234\"/><rect x=\"0\" y=\"0\" width=\"13\" height=\"13.7\" fill=\"#3c3b6e\"/><circle cx=\"2.6\" cy=\"2.6\" r=\"0.75\" fill=\"#fff\"/><circle cx=\"2.6\" cy=\"6.300000000000001\" r=\"0.75\" fill=\"#fff\"/><circle cx=\"2.6\" cy=\"10.0\" r=\"0.75\" fill=\"#fff\"/><circle cx=\"6.300000000000001\" cy=\"2.6\" r=\"0.75\" fill=\"#fff\"/><circle cx=\"6.300000000000001\" cy=\"6.300000000000001\" r=\"0.75\" fill=\"#fff\"/><circle cx=\"6.300000000000001\" cy=\"10.0\" r=\"0.75\" fill=\"#fff\"/><circle cx=\"10.0\" cy=\"2.6\" r=\"0.75\" fill=\"#fff\"/><circle cx=\"10.0\" cy=\"6.300000000000001\" r=\"0.75\" fill=\"#fff\"/><circle cx=\"10.0\" cy=\"10.0\" r=\"0.75\" fill=\"#fff\"/>","ARS":"<rect x=\"0\" y=\"0.0\" width=\"24\" height=\"8.05\" fill=\"#74acdf\"/><rect x=\"0\" y=\"8.0\" width=\"24\" height=\"8.05\" fill=\"#fff\"/><rect x=\"0\" y=\"16.0\" width=\"24\" height=\"8.05\" fill=\"#74acdf\"/><circle cx=\"12\" cy=\"12\" r=\"2.4\" fill=\"#f6b40e\"/>","AUD":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#00247d\"/><svg x=\"0\" y=\"0\" width=\"12\" height=\"12\" viewBox=\"0 0 60 30\" preserveAspectRatio=\"none\"><rect width=\"60\" height=\"30\" fill=\"#012169\"/><path d=\"M0 0L60 30M60 0L0 30\" stroke=\"#fff\" stroke-width=\"6\"/><path d=\"M0 0L60 30M60 0L0 30\" stroke=\"#c8102e\" stroke-width=\"2\"/><path d=\"M30 0V30M0 15H60\" stroke=\"#fff\" stroke-width=\"10\"/><path d=\"M30 0V30M0 15H60\" stroke=\"#c8102e\" stroke-width=\"6\"/></svg><polygon fill=\"#fff\" points=\"6.0,14.8 6.7,17.0 9.0,17.0 7.2,18.4 7.9,20.6 6.0,19.2 4.1,20.6 4.8,18.4 3.0,17.0 5.3,17.0\"/><polygon fill=\"#fff\" points=\"18.0,5.0 18.3,6.0 19.4,6.0 18.5,6.7 18.9,7.7 18.0,7.1 17.1,7.7 17.5,6.7 16.6,6.0 17.7,6.0\"/><polygon fill=\"#fff\" points=\"21.0,10.5 21.3,11.5 22.4,11.5 21.5,12.2 21.9,13.2 21.0,12.6 20.1,13.2 20.5,12.2 19.6,11.5 20.7,11.5\"/><polygon fill=\"#fff\" points=\"18.0,16.5 18.3,17.5 19.4,17.5 18.5,18.2 18.9,19.2 18.0,18.6 17.1,19.2 17.5,18.2 16.6,17.5 17.7,17.5\"/><polygon fill=\"#fff\" points=\"15.0,10.4 15.2,11.2 16.0,11.2 15.4,11.6 15.6,12.4 15.0,11.9 14.4,12.4 14.6,11.6 14.0,11.2 14.8,11.2\"/>","BRL":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#009b3a\"/><polygon fill=\"#ffdf00\" points=\"12,3.5 22,12 12,20.5 2,12\"/><circle cx=\"12\" cy=\"12\" r=\"4.6\" fill=\"#002776\"/><path d=\"M7.7 11.2Q12 9.6 16.4 13\" stroke=\"#fff\" stroke-width=\"1\" fill=\"none\"/>","CAD":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#fff\"/><rect x=\"0\" y=\"0\" width=\"6\" height=\"24\" fill=\"#d52b1e\"/><rect x=\"18\" y=\"0\" width=\"6\" height=\"24\" fill=\"#d52b1e\"/><polygon fill=\"#d52b1e\" points=\"12,4.5 13.3,7.5 15.6,6.8 14.9,10.6 17,10 16.3,12.4 18.2,13.6 12.7,14.9 12.7,19.5 11.3,19.5 11.3,14.9 5.8,13.6 7.7,12.4 7,10 9.1,10.6 8.4,6.8 10.7,7.5\"/>","CHF":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#d52b1e\"/><rect x=\"10.2\" y=\"5\" width=\"3.6\" height=\"14\" fill=\"#fff\"/><rect x=\"5\" y=\"10.2\" width=\"14\" height=\"3.6\" fill=\"#fff\"/>","CNY":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#de2910\"/><polygon fill=\"#ffde00\" points=\"6.5,3.4 7.3,5.9 9.9,5.9 7.8,7.4 8.6,9.9 6.5,8.4 4.4,9.9 5.2,7.4 3.1,5.9 5.7,5.9\"/><polygon fill=\"#ffde00\" points=\"12.0,2.1 12.2,2.9 13.0,2.9 12.4,3.3 12.6,4.1 12.0,3.6 11.4,4.1 11.6,3.3 11.0,2.9 11.8,2.9\"/><polygon fill=\"#ffde00\" points=\"14.2,4.9 14.4,5.7 15.2,5.7 14.6,6.1 14.8,6.9 14.2,6.4 13.6,6.9 13.8,6.1 13.2,5.7 14.0,5.7\"/><polygon fill=\"#ffde00\" points=\"14.2,8.2 14.4,9.0 15.2,9.0 14.6,9.4 14.8,10.2 14.2,9.7 13.6,10.2 13.8,9.4 13.2,9.0 14.0,9.0\"/><polygon fill=\"#ffde00\" points=\"12.0,10.9 12.2,11.7 13.0,11.7 12.4,12.1 12.6,12.9 12.0,12.4 11.4,12.9 11.6,12.1 11.0,11.7 11.8,11.7\"/>","COP":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"12\" fill=\"#fcd116\"/><rect x=\"0\" y=\"12\" width=\"24\" height=\"6\" fill=\"#003893\"/><rect x=\"0\" y=\"18\" width=\"24\" height=\"6\" fill=\"#ce1126\"/>","EUR":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#039\"/><circle cx=\"19.2\" cy=\"12.0\" r=\"1\" fill=\"#fc0\"/><circle cx=\"18.24\" cy=\"15.6\" r=\"1\" fill=\"#fc0\"/><circle cx=\"15.6\" cy=\"18.24\" r=\"1\" fill=\"#fc0\"/><circle cx=\"12.0\" cy=\"19.2\" r=\"1\" fill=\"#fc0\"/><circle cx=\"8.4\" cy=\"18.24\" r=\"1\" fill=\"#fc0\"/><circle cx=\"5.76\" cy=\"15.6\" r=\"1\" fill=\"#fc0\"/><circle cx=\"4.8\" cy=\"12.0\" r=\"1\" fill=\"#fc0\"/><circle cx=\"5.76\" cy=\"8.4\" r=\"1\" fill=\"#fc0\"/><circle cx=\"8.4\" cy=\"5.76\" r=\"1\" fill=\"#fc0\"/><circle cx=\"12.0\" cy=\"4.8\" r=\"1\" fill=\"#fc0\"/><circle cx=\"15.6\" cy=\"5.76\" r=\"1\" fill=\"#fc0\"/><circle cx=\"18.24\" cy=\"8.4\" r=\"1\" fill=\"#fc0\"/>","GBP":"<svg x=\"0\" y=\"0\" width=\"24\" height=\"24\" viewBox=\"0 0 60 30\" preserveAspectRatio=\"none\"><rect width=\"60\" height=\"30\" fill=\"#012169\"/><path d=\"M0 0L60 30M60 0L0 30\" stroke=\"#fff\" stroke-width=\"6\"/><path d=\"M0 0L60 30M60 0L0 30\" stroke=\"#c8102e\" stroke-width=\"2\"/><path d=\"M30 0V30M0 15H60\" stroke=\"#fff\" stroke-width=\"10\"/><path d=\"M30 0V30M0 15H60\" stroke=\"#c8102e\" stroke-width=\"6\"/></svg>","HKD":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#de2910\"/><ellipse cx=\"12\" cy=\"8.2\" rx=\"1.6\" ry=\"3.2\" fill=\"#fff\" transform=\"rotate(0 12 12)\"/><ellipse cx=\"12\" cy=\"8.2\" rx=\"1.6\" ry=\"3.2\" fill=\"#fff\" transform=\"rotate(72 12 12)\"/><ellipse cx=\"12\" cy=\"8.2\" rx=\"1.6\" ry=\"3.2\" fill=\"#fff\" transform=\"rotate(144 12 12)\"/><ellipse cx=\"12\" cy=\"8.2\" rx=\"1.6\" ry=\"3.2\" fill=\"#fff\" transform=\"rotate(216 12 12)\"/><ellipse cx=\"12\" cy=\"8.2\" rx=\"1.6\" ry=\"3.2\" fill=\"#fff\" transform=\"rotate(288 12 12)\"/>","IDR":"<rect x=\"0\" y=\"0.0\" width=\"24\" height=\"12.05\" fill=\"#e70011\"/><rect x=\"0\" y=\"12.0\" width=\"24\" height=\"12.05\" fill=\"#fff\"/>","INR":"<rect x=\"0\" y=\"0.0\" width=\"24\" height=\"8.05\" fill=\"#f93\"/><rect x=\"0\" y=\"8.0\" width=\"24\" height=\"8.05\" fill=\"#fff\"/><rect x=\"0\" y=\"16.0\" width=\"24\" height=\"8.05\" fill=\"#138808\"/><circle cx=\"12\" cy=\"12\" r=\"2.3\" fill=\"none\" stroke=\"#008\" stroke-width=\".9\"/>","JPY":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#fff\"/><circle cx=\"12\" cy=\"12\" r=\"6.4\" fill=\"#bc002d\"/>","KRW":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#fff\"/><path d=\"M5.8 12a6.2 6.2 0 0 1 12.4 0z\" fill=\"#cd2e3a\"/><path d=\"M5.8 12a6.2 6.2 0 0 0 12.4 0z\" fill=\"#0047a0\"/><circle cx=\"9\" cy=\"12\" r=\"3.1\" fill=\"#cd2e3a\"/><circle cx=\"15\" cy=\"12\" r=\"3.1\" fill=\"#0047a0\"/><path d=\"M5.8 12a3.1 3.1 0 0 0 6.2 0z\" fill=\"#0047a0\"/><path d=\"M12 12a3.1 3.1 0 0 1 6.2 0z\" fill=\"#cd2e3a\"/><g transform=\"rotate(45 12 12)\"><rect x=\"9.6\" y=\"1.6\" width=\"4.8\" height=\".9\" fill=\"#000\"/><rect x=\"9.6\" y=\"3.2\" width=\"4.8\" height=\".9\" fill=\"#000\"/></g><g transform=\"rotate(225 12 12)\"><rect x=\"9.6\" y=\"1.6\" width=\"4.8\" height=\".9\" fill=\"#000\"/><rect x=\"9.6\" y=\"3.2\" width=\"4.8\" height=\".9\" fill=\"#000\"/></g><g transform=\"rotate(135 12 12)\"><rect x=\"9.6\" y=\"1.6\" width=\"4.8\" height=\".9\" fill=\"#000\"/><rect x=\"9.6\" y=\"3.2\" width=\"4.8\" height=\".9\" fill=\"#000\"/></g><g transform=\"rotate(315 12 12)\"><rect x=\"9.6\" y=\"1.6\" width=\"4.8\" height=\".9\" fill=\"#000\"/><rect x=\"9.6\" y=\"3.2\" width=\"4.8\" height=\".9\" fill=\"#000\"/></g>","MXN":"<rect x=\"0.0\" y=\"0\" width=\"8.05\" height=\"24\" fill=\"#006847\"/><rect x=\"8.0\" y=\"0\" width=\"8.05\" height=\"24\" fill=\"#fff\"/><rect x=\"16.0\" y=\"0\" width=\"8.05\" height=\"24\" fill=\"#ce1126\"/><circle cx=\"12\" cy=\"12\" r=\"2.3\" fill=\"#8c6a2e\"/>","NGN":"<rect x=\"0.0\" y=\"0\" width=\"8.05\" height=\"24\" fill=\"#008751\"/><rect x=\"8.0\" y=\"0\" width=\"8.05\" height=\"24\" fill=\"#fff\"/><rect x=\"16.0\" y=\"0\" width=\"8.05\" height=\"24\" fill=\"#008751\"/>","NZD":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#00247d\"/><svg x=\"0\" y=\"0\" width=\"12\" height=\"12\" viewBox=\"0 0 60 30\" preserveAspectRatio=\"none\"><rect width=\"60\" height=\"30\" fill=\"#012169\"/><path d=\"M0 0L60 30M60 0L0 30\" stroke=\"#fff\" stroke-width=\"6\"/><path d=\"M0 0L60 30M60 0L0 30\" stroke=\"#c8102e\" stroke-width=\"2\"/><path d=\"M30 0V30M0 15H60\" stroke=\"#fff\" stroke-width=\"10\"/><path d=\"M30 0V30M0 15H60\" stroke=\"#c8102e\" stroke-width=\"6\"/></svg><polygon fill=\"#cc142b\" points=\"18.0,4.5 18.3,5.5 19.4,5.5 18.5,6.2 18.9,7.2 18.0,6.6 17.1,7.2 17.5,6.2 16.6,5.5 17.7,5.5\"/><polygon fill=\"#cc142b\" points=\"15.0,10.5 15.3,11.5 16.4,11.5 15.5,12.2 15.9,13.2 15.0,12.6 14.1,13.2 14.5,12.2 13.6,11.5 14.7,11.5\"/><polygon fill=\"#cc142b\" points=\"21.0,10.5 21.3,11.5 22.4,11.5 21.5,12.2 21.9,13.2 21.0,12.6 20.1,13.2 20.5,12.2 19.6,11.5 20.7,11.5\"/><polygon fill=\"#cc142b\" points=\"18.0,17.5 18.3,18.5 19.4,18.5 18.5,19.2 18.9,20.2 18.0,19.6 17.1,20.2 17.5,19.2 16.6,18.5 17.7,18.5\"/>","PKR":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#01411c\"/><rect x=\"0\" y=\"0\" width=\"6\" height=\"24\" fill=\"#fff\"/><circle cx=\"15\" cy=\"12\" r=\"4.9\" fill=\"#fff\"/><circle cx=\"16.6\" cy=\"10.9\" r=\"4.2\" fill=\"#01411c\"/><polygon fill=\"#fff\" points=\"17.8,7.5 18.2,8.7 19.4,8.7 18.4,9.4 18.8,10.6 17.8,9.8 16.8,10.6 17.2,9.4 16.2,8.7 17.4,8.7\"/>","PLN":"<rect x=\"0\" y=\"0.0\" width=\"24\" height=\"12.05\" fill=\"#fff\"/><rect x=\"0\" y=\"12.0\" width=\"24\" height=\"12.05\" fill=\"#dc143c\"/>","RUB":"<rect x=\"0\" y=\"0.0\" width=\"24\" height=\"8.05\" fill=\"#fff\"/><rect x=\"0\" y=\"8.0\" width=\"24\" height=\"8.05\" fill=\"#0039a6\"/><rect x=\"0\" y=\"16.0\" width=\"24\" height=\"8.05\" fill=\"#d52b1e\"/>","SEK":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#006aa7\"/><rect x=\"7\" y=\"0\" width=\"4\" height=\"24\" fill=\"#fecc00\"/><rect x=\"0\" y=\"10\" width=\"24\" height=\"4\" fill=\"#fecc00\"/>","SGD":"<rect x=\"0\" y=\"0.0\" width=\"24\" height=\"12.05\" fill=\"#ef3340\"/><rect x=\"0\" y=\"12.0\" width=\"24\" height=\"12.05\" fill=\"#fff\"/><circle cx=\"7.5\" cy=\"6\" r=\"3.4\" fill=\"#fff\"/><circle cx=\"8.8\" cy=\"6\" r=\"3\" fill=\"#ef3340\"/><polygon fill=\"#fff\" points=\"11.5,2.6 11.7,3.3 12.5,3.3 11.9,3.7 12.1,4.4 11.5,4.0 10.9,4.4 11.1,3.7 10.5,3.3 11.3,3.3\"/><polygon fill=\"#fff\" points=\"14.0,4.4 14.2,5.1 15.0,5.1 14.4,5.5 14.6,6.2 14.0,5.8 13.4,6.2 13.6,5.5 13.0,5.1 13.8,5.1\"/><polygon fill=\"#fff\" points=\"13.0,7.2 13.2,7.9 14.0,7.9 13.4,8.3 13.6,9.0 13.0,8.6 12.4,9.0 12.6,8.3 12.0,7.9 12.8,7.9\"/><polygon fill=\"#fff\" points=\"10.2,7.2 10.4,7.9 11.2,7.9 10.6,8.3 10.8,9.0 10.2,8.6 9.6,9.0 9.8,8.3 9.2,7.9 10.0,7.9\"/><polygon fill=\"#fff\" points=\"9.2,3.9 9.4,4.6 10.2,4.6 9.6,5.0 9.8,5.7 9.2,5.3 8.6,5.7 8.8,5.0 8.2,4.6 9.0,4.6\"/>","TRY":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#e30a17\"/><circle cx=\"10\" cy=\"12\" r=\"5.2\" fill=\"#fff\"/><circle cx=\"11.5\" cy=\"12\" r=\"4.2\" fill=\"#e30a17\"/><polygon fill=\"#fff\" points=\"15.6,9.9 16.1,11.4 17.6,11.4 16.4,12.2 16.8,13.7 15.6,12.8 14.4,13.7 14.8,12.2 13.6,11.4 15.1,11.4\"/>","UAH":"<rect x=\"0\" y=\"0.0\" width=\"24\" height=\"12.05\" fill=\"#0057b8\"/><rect x=\"0\" y=\"12.0\" width=\"24\" height=\"12.05\" fill=\"#ffd700\"/>","VND":"<rect x=\"0\" y=\"0\" width=\"24\" height=\"24\" fill=\"#da251d\"/><polygon fill=\"#ff0\" points=\"12.0,4.8 13.6,9.8 18.8,9.8 14.6,12.8 16.2,17.8 12.0,14.8 7.8,17.8 9.4,12.8 5.2,9.8 10.4,9.8\"/>"};
  const flag = c => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (FLG[c] || '') + '</svg>';
  const crow = pop.querySelector('.pf-curr'), cbox = pop.querySelector('.pf-clist'), cin = cbox.querySelector('.pf-in'), ccv = pop.querySelector('.pf-cv'), cnote = pop.querySelector('.pf-note');
  CURS.forEach(c => { const x = document.createElement('button'); x.type = 'button'; x.setAttribute('role', 'option'); x.dataset.v = c; x.innerHTML = '<span class="pf-fl">' + flag(c) + '</span><span class="pf-cc">' + c + '</span><i class="pf-ck"></i>'; x.addEventListener('click', () => { FX.code = c; store.set('mer-cur', c); fxApply(); csync(); document.dispatchEvent(new Event('mer-cur')); fxLoad(); copen(false); }); cin.append(x); });
  const copen = o => { if (o) lopen(false); cbox.classList.toggle('on', o); crow.setAttribute('aria-expanded', String(o)); if (o) { const a = cin.querySelector('[aria-selected=true]'); cin.scrollTop = a ? Math.max(0, a.offsetTop - 60) : 0; } };
  crow.addEventListener('click', () => copen(!cbox.classList.contains('on')));
  const csync = () => { ccv.textContent = FX.code; cin.querySelectorAll('button').forEach(x => x.setAttribute('aria-selected', String(x.dataset.v === FX.code))); cnote.hidden = FX.code === 'USD'; cnote.textContent = FX.err ? pl('cerr') : pl('cnote'); };
  document.addEventListener('mer-cur', csync); csync();
  right.style.position = 'relative'; right.insertBefore(b, $('connectTop')); right.append(pop); apply(); lab();
  $('lang').addEventListener('change', () => setTimeout(() => { lab(); }, 0));
}

if (TEST) { const net = document.createElement('p'); net.className = 'note'; net.id = 'netbadge'; net.textContent = 'TESTNET' + (FEE_ON ? '' : ' · fee off'); $('cta').after(net); }
$('stt').value = 0; UI.applyLang();

/* ---------- tarifas: detalle explícito, leído de config.js ---------- */
(function () {
  const box = $('feeBox'); if (!box) return;
  let FP = 0;
  const LIM = !!CFG.limitLive;
  const pct = p => (p * 100).toLocaleString(UI.LOC[UI.lang()], { minimumFractionDigits: 2, maximumFractionDigits: 3 }) + ' %';
  const num = n => n.toLocaleString(UI.LOC[UI.lang()], { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const row = (a, v, d, big) => '<div class="frow"><b>' + a + '</b><span class="v' + (big ? ' big' : '') + '">' + v + '</span><p>' + d + '</p></div>';
  function paint() {
    const pu = FEE_CFG ? CFG.feePct : 0, ps = CFG.lifiIntegrator && CFG.lifiFee > 0 ? CFG.lifiFee : 0;
    const A = 1000, fu = A * pu, fs = A * ps;
    box.classList.add('ft');
    box.innerHTML =
      '<div class="ftabs" role="tablist"><button type="button" role="tab" id="ftb0" data-p="0" aria-selected="' + (FP === 0) + '" aria-controls="ftp0">' + tr('fxU') + '</button><button type="button" role="tab" id="ftb1" data-p="1" aria-selected="' + (FP === 1) + '" aria-controls="ftp1">' + tr('fxS') + '</button>' + (LIM ? '<button type="button" role="tab" id="ftb2" data-p="2" aria-selected="' + (FP === 2) + '" aria-controls="ftp2">' + tr('fxL') + '</button>' : '') + '</div>' +
      '<div class="fcard" id="ftp0" role="tabpanel" aria-labelledby="ftb0"' + (FP === 0 ? '' : ' hidden') + '><h3>' + tr('fxU') + '</h3>' +
        row(tr('fxMer'), pct(pu), tr('fxMerU'), true) +
        row(tr('fxCirS'), tr('fxFree'), tr('fxCirSd')) +
        row(tr('fxCirF'), tr('fxCirFv'), tr('fxCirFd')) +
        row(tr('fxGas'), tr('fxGasV'), tr('fxGasD')) +
        '<div class="fex"><strong>' + tr('fxEx') + '.</strong> ' + tr('fxExU', { a: num(A), f: num(fu), t: num(A + fu), r: num(A) }) + '</div></div>' +
      '<div class="fcard" id="ftp1" role="tabpanel" aria-labelledby="ftb1"' + (FP === 1 ? '' : ' hidden') + '><h3>' + tr('fxS') + '</h3>' +
        row(tr('fxMer'), pct(ps), tr('fxMerS'), true) +
        row(tr('fxRoute'), tr('fxRouteV'), tr('fxRouteD')) +
        row(tr('fxGas'), tr('fxGasV'), tr('fxGasD')) +
        '<div class="fex"><strong>' + tr('fxEx') + '.</strong> ' + tr('fxExS', { a: num(A), f: num(fs) }) + '</div></div>' +
      (LIM ? '<div class="fcard" id="ftp2" role="tabpanel" aria-labelledby="ftb2"' + (FP === 2 ? '' : ' hidden') + '><h3>' + tr('fxL') + '</h3>' +
        row(tr('fxMer'), pct(pu), tr('fxMerL'), true) +
        row(tr('fxGas'), tr('fxGasLV'), tr('fxGasLD')) +
        row(tr('fxCanc'), tr('fxFree'), tr('fxCancD')) +
        '<div class="fex"><strong>' + tr('fxEx') + '.</strong> ' + tr('fxExL', { a: num(A), f: num(fu) }) + '</div></div>' : '');
  }
  paint();
  box.addEventListener('click', e => { const b = e.target.closest('.ftabs button'); if (!b) return; FP = +b.dataset.p; box.querySelectorAll('.ftabs button').forEach(x => x.setAttribute('aria-selected', x === b)); box.querySelectorAll('.fcard').forEach((c, i) => { c.hidden = i !== FP; }); });
  box.addEventListener('keydown', e => { if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return; const b = e.target.closest('.ftabs button'); if (!b) return; e.preventDefault(); const tabs = [...box.querySelectorAll('.ftabs button')]; const n = tabs[(tabs.indexOf(b) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); n.click(); });
  $('lang').addEventListener('change', () => setTimeout(paint, 0));
})();

/* ---------- valor en dolares bajo cada cantidad (swap) ---------- */
const PRC = {};
function priceOf(cid, tok) {
  if (!cid || !tok) return null;
  const k = cid + ':' + String(tok).toLowerCase(), c = PRC[k];
  if (c && (c.p != null && Date.now() - c.t < 120e3)) return c.p;
  if (!c || (!c.pend && Date.now() - c.t >= 120e3)) {
    PRC[k] = { p: c ? c.p : null, t: c ? c.t : 0, pend: true };
    fetch(CFG.lifiBase + '/token?' + new URLSearchParams({ chain: cid, token: tok }), CFG.lifiApiKey ? { headers: { 'x-lifi-api-key': CFG.lifiApiKey } } : undefined)
      .then(r => r.json()).then(j => { PRC[k] = { p: j && +j.priceUSD > 0 ? +j.priceUSD : null, t: Date.now(), pend: false }; paintUsd(); })
      .catch(() => { PRC[k] = { p: null, t: Date.now(), pend: false }; });
  }
  return c ? c.p : null;
}
(function () {
  const st = document.createElement('style');
  st.textContent = '.usdl{min-height:18px;margin-top:-13px;font-size:14px;font-weight:400;color:var(--muted);font-variant-numeric:tabular-nums}.usdl i{font-style:normal;margin-left:6px}.usdl i.bad{color:#8a4b00}html[data-theme=dark] .usdl i.bad{color:#f0a867}';
  document.head.appendChild(st);
  ['samt', 'srecv'].forEach((id, i) => { const ln = $(id) && $(id).closest('.line'); if (!ln) return; const d = document.createElement('div'); d.id = i ? 'susdR' : 'susdP'; d.className = 'usdl'; ln.after(d); });
})();
const fUsd = v => v > 0 && v < 0.01 ? '<' + fiat(0.01) : fiat(v);
function paintUsd() {
  const eP = $('susdP'), eR = $('susdR'); if (!eP || !eR) return;
  const x = UI.sctx(), p = swParams(), cur = SW.q[UI.route()], est = cur && cur.estimate;
  let up = null, ur = null;
  if (p.a > 0 && !p.sol) {
    if (est && +est.fromAmountUSD > 0) up = +est.fromAmountUSD;
    else { const pr = priceOf(CID[x.fc], x.fa || x.fs); if (pr) up = pr * p.a; }
    if (est && +est.toAmountUSD > 0) ur = +est.toAmountUSD;
  }
  eP.textContent = up != null ? fUsd(up) : '';
  eR.textContent = ur != null ? fUsd(ur) : '';
  if (up > 0 && ur != null) {
    const d = (ur / up - 1) * 100;
    if (Math.abs(d) >= 0.05) { const i = document.createElement('i'); i.textContent = '(' + (d > 0 ? '+' : '−') + Math.abs(d).toLocaleString(UI.LOC[UI.lang()], { maximumFractionDigits: 2 }) + ' %)'; if (d <= -2) i.className = 'bad'; eR.appendChild(i); }
  }
}

/* Aviso anti-suplantación: solo si config.js define officialHost y la web se abre desde otro dominio */
try {
  const oh = String(CFG.officialHost || '').toLowerCase().replace(/^www\./, ''), h = location.hostname.toLowerCase().replace(/^www\./, '');
  if (oh && h !== oh && h !== 'localhost') {
    const b = document.createElement('div');
    b.setAttribute('role', 'alert');
    b.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;background:#b00020;color:#fff;padding:12px 16px;font:600 14px/1.4 system-ui,sans-serif;text-align:center';
    b.textContent = '⚠ ' + oh + ' — official site / sitio oficial. You are on ' + h + '. Do not connect your wallet here.';
    document.body.appendChild(b);
  }
} catch (e) { }


/* ---------- Estilo Uniswap: botones % con efecto + pantalla Review con refresco automatico ---------- */
{
  const css = document.createElement('style');
  css.textContent = [
    '.leg .lab{align-items:center;min-height:28px}',
    '.leg .pcts{display:flex;gap:6px;margin:0;opacity:1;transform:none;pointer-events:auto}',
    '.leg:hover .pcts,.leg:focus-within .pcts{opacity:1;transform:none;pointer-events:auto}',
    '@media (hover:none){.leg .pcts{opacity:1;transform:none;pointer-events:auto}}',
    '.pcts button{flex:none;border:0;background:var(--chipbg);color:var(--fg);border-radius:999px;padding:5px 10px;font-size:12.5px;font-weight:700;line-height:1.2;transition:background .12s,transform .08s}',
    ':root{--chipbg:color-mix(in srgb,var(--fg) 9%,var(--surface));--chiph:color-mix(in srgb,var(--fg) 16%,var(--surface))}',
    '.pcts button:hover:not(:disabled){background:var(--chiph);color:var(--fg)}',
    '.pcts button:active:not(:disabled){transform:scale(.94)}',
    '.pcts button:disabled{opacity:.4}',
    '.subrow{display:flex;justify-content:space-between;align-items:baseline;gap:10px;margin-top:2px;font-size:13.5px;color:var(--muted)}',
    '.subrow .usdl{margin:0;min-height:18px}',
    '.subrow .balbtn,.subrow .sbalrow{margin-left:auto;font-size:13px;color:var(--muted)}',
    '#p-swap{position:relative}',
    '.rvp{display:none;position:fixed;inset:0;z-index:3000;background:rgba(20,16,40,.28);-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);overflow-y:auto;-webkit-overflow-scrolling:touch;padding:max(16px,env(safe-area-inset-top)) 16px 24px;box-sizing:border-box}',
    '.rvp.on{display:block;animation:rvfade .18s ease}',
    '@keyframes rvfade{from{opacity:0}to{opacity:1}}',
    '@keyframes rvin{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}',
    '.rvbox{position:relative;max-width:440px;margin:6vh auto 0;background:var(--surface);border:1px solid var(--line);border-radius:20px;padding:18px;box-shadow:0 30px 70px -20px rgba(0,0,0,.45);animation:rvin .18s ease}',
    '.rvh h3{color:var(--muted);font-weight:600!important;font-size:16px!important}',
    '.rvl{background:none!important;padding:6px 0 0!important}.rvl b{font-size:30px!important;font-weight:600!important;margin-top:6px}',
    '.rvar{margin:6px 0 2px!important;width:auto!important;height:auto!important;background:none!important;border:0!important;box-shadow:none!important;justify-content:start}',
    '.rvd{border-top:1px solid var(--line);margin-top:14px!important;padding-top:10px!important}',
    '#rvGo,#scta,#cta{padding:20px!important;font-size:16px!important;font-weight:600!important}',
    '#rvGo:hover:not(:disabled),#scta:hover:not(:disabled),#cta:hover:not(:disabled){background:var(--accent-hover)!important}',
    '#scta:disabled,#rvGo:disabled,#cta:disabled{background:linear-gradient(90deg,#69c6d7 0%,#5282ff,#3F6EE8 45%,#b496f4 100%)!important;color:#fff!important;opacity:.55}',
    '.pane>.leg{padding:16px;border-radius:20px;gap:4px;background:var(--surface);border:1px solid var(--bord);box-shadow:none;transition:border-color .15s}',
    ':root{--bord:color-mix(in srgb,var(--fg) 14%,transparent)}',
    '.pane>.leg:focus-within{border-color:color-mix(in srgb,var(--fg) 32%,transparent)}',
    '.tabs{background:transparent!important;border:0!important;box-shadow:none!important}',
    'main.stage>.tabs{width:100%;max-width:540px;margin:0 0 -30px;padding:0;justify-content:center;gap:4px;margin-bottom:0px}main.stage>.tabs button{flex:none;padding:8px 16px}',
    '.tabs button{transition:color .2s ease,border-color .2s ease}.tabs button:hover{color:var(--fg)!important}',
    '.tabs button{border:1px solid transparent!important;color:color-mix(in srgb,var(--fg) 40%,transparent)!important;background:transparent!important;box-shadow:none!important}',
    '.tabs button[aria-selected=true]{border:1px solid transparent!important;color:var(--fg)!important;background:transparent!important;box-shadow:none!important;font-weight:600!important}',
    '.leg .amount{font-size:40px;font-weight:600}',
    '.leg .amount:focus,.leg .amount:focus-visible{outline:0}',
    '.leg .lab{font-size:14px;font-weight:500;letter-spacing:0}',
    '.leg .lab>span:first-child,.leg .lab>label{text-transform:lowercase;display:block}',
    '.leg .lab>span:first-child::first-letter,.leg .lab>label::first-letter{text-transform:uppercase}',
    '.pcts button:disabled{cursor:default}',
    '.leg .pcts{gap:2px}.leg .pcts button{background:transparent!important;border:0!important;border-radius:8px!important;padding:4px 7px!important;font-size:13px!important;font-weight:500!important;color:var(--fg)!important;opacity:.5;text-decoration:none!important;line-height:1.3;transition:opacity .2s ease}',
    '.leg .pcts button:hover,.leg .pcts button:focus-visible,.leg .pcts button.on{opacity:1}',
    '.leg .pcts{transition:opacity .3s ease,visibility .3s,transform .3s ease}.leg .pcts.gone{opacity:0!important;visibility:hidden;pointer-events:none;transform:translateY(3px)}',
    '.leg .pcts button:active:not(:disabled){transform:none!important}',
    '.leg .pcts button:disabled:not(:hover){opacity:.5}',
    '.sbalrow,.balbtn{text-decoration:none!important;cursor:default}',
    '.swap{width:40px;height:40px;margin:-24px auto -24px!important;background:var(--surface)!important;color:var(--fg);border:1px solid var(--bord)!important;outline:4px solid var(--surface)}',
    '.swap{transition:transform .45s cubic-bezier(.3,1.4,.5,1)}.swap:hover{transform:rotate(180deg)}@media (prefers-reduced-motion:reduce){.swap:hover{transform:none}}',
    '.wm-acct{padding:20px}.wm-acct .wm-h{margin:0 0 16px}.wm-acct .wm-h b{font-size:18px;line-height:34px}.wm-acct .wm-x{width:34px;height:34px;display:grid;place-items:center;padding:0;font-size:20px}',
    '.wm-ad{border:1px solid var(--line);border-radius:12px;padding:10px 14px 12px;margin:0 0 8px}.wm-adl{display:block;font-size:11px;font-weight:600;letter-spacing:0;text-transform:uppercase;color:var(--muted);margin:0 0 4px}',
    '.wm-acct .wopt{min-height:52px;padding:0 6px!important;gap:14px;font-size:15px;font-weight:600}.wm-acct .wopt::before{content:"";flex:none;width:18px;height:18px;background:currentColor;opacity:.7;-webkit-mask:var(--ic) center/contain no-repeat;mask:var(--ic) center/contain no-repeat}.wm-acct .wopt:hover{padding-left:10px!important}',
    '.wm-acct .wopt[data-i="copy"]{--ic:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'black\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Crect x=\'9\' y=\'9\' width=\'12\' height=\'12\' rx=\'2\'/%3E%3Cpath d=\'M5 15V5a2 2 0 0 1 2-2h10\'/%3E%3C/svg%3E")}',
    '.wm-acct .wopt[data-i="swap"]{--ic:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'black\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M17 3l4 4-4 4\'/%3E%3Cpath d=\'M21 7H8\'/%3E%3Cpath d=\'M7 21l-4-4 4-4\'/%3E%3Cpath d=\'M3 17h13\'/%3E%3C/svg%3E")}',
    '.wm-acct .wopt[data-i="plus"]{--ic:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'black\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Ccircle cx=\'12\' cy=\'12\' r=\'9\'/%3E%3Cpath d=\'M12 8v8M8 12h8\'/%3E%3C/svg%3E")}',
    '.wm-acct .wopt[data-i="out"]{--ic:url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'black\' stroke-width=\'2\' stroke-linecap=\'round\' stroke-linejoin=\'round\'%3E%3Cpath d=\'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\'/%3E%3Cpath d=\'M16 17l5-5-5-5\'/%3E%3Cpath d=\'M21 12H9\'/%3E%3C/svg%3E")}',
    '.wm-acct .wm-hint{font-size:13px;line-height:1.4;color:var(--muted);margin:10px 6px 10px 38px}',
    '.wm{padding:20px}.wm .wopt{background:transparent;border:0;border-bottom:1px solid var(--line);border-radius:0;margin:0;padding:14px 8px;transition:background .15s ease,padding .15s ease}.wm .wopt:last-child{border-bottom:0}.wm .wopt:hover,.wm .wopt:focus-visible{background:color-mix(in srgb,var(--fg) 4%,transparent);padding-left:12px;border-color:var(--line)}',
    '@media (max-width:600px){'
    + 'html,body{overflow-x:hidden}'
    + '.top .wrap{height:56px!important;gap:8px}.top .lang{max-width:92px;padding:7px 8px;font-size:13px;height:36px}.top .icon{width:36px;height:36px}.top .btn{height:36px;padding:0 12px;font-size:13px}'
    + 'main.stage{padding:22px 0 40px!important;margin-top:0!important;gap:12px!important}'
    + 'main.stage>h1{position:absolute!important;width:1px!important;height:1px!important;margin:-1px!important;padding:0!important;overflow:hidden!important;clip:rect(0 0 0 0)!important;white-space:nowrap!important;border:0!important}'
    + 'main.stage>.tabs{max-width:none!important;justify-content:center!important;gap:2px!important;margin:0 0 10px!important;padding:0 2px!important}main.stage>.tabs button{padding:6px 10px!important;font-size:14px!important}'
    + 'main.stage #bridgeCard.card{border-radius:24px!important;padding:4px!important}#bridgeCard .pane{padding:4px}'
    + '.pane>.leg{padding:16px!important;border-radius:16px!important}'
    + '.leg .lab{font-size:14px;margin-bottom:4px}.pcts button{padding:3px 8px;font-size:12px}'
    + '.leg .amount{font-size:36px!important;min-width:0}.leg .line{min-width:0}'
    + '.mpb{height:40px!important;min-height:0!important;padding:4px 10px 4px 4px!important;gap:8px!important;border-radius:20px!important}'
    + '.mpb .mpi,.mpb .mpi>.dot,.mpb .mpi>.dot img{width:28px!important;height:28px!important}.mpb .mpi>.dot svg{width:17px!important;height:17px!important}.mpb .mpi .bd{width:14px!important;height:14px!important}.mpb .mpi .bd .dot.logo,.mpb .mpi .bd img{width:11px!important;height:11px!important}'
    + '.mpb .mpt small{display:none}.mpb .mpt b{font-size:16px}.mpb .mpt{height:auto}'
    + '.subrow{font-size:13px;white-space:nowrap}.subrow>*{min-width:0;overflow:hidden;text-overflow:ellipsis}'
    + '#scta,#cta,#rvGo{padding:16px!important;border-radius:16px!important;font-size:18px!important}'
    + '}',
    'main.stage #bridgeCard.card{border-radius:25px!important}#bridgeCard .pane{padding:5px}.pane>.leg{border-radius:16px}.mpb,.chainsel{border-radius:12px}',
    '.swap svg{transition:transform .2s}.swap:hover svg{transform:rotate(180deg)}',
    '#p-swap .recip{min-height:32px}#p-swap .subrow{min-height:22px;align-items:center}',
    '.swd{margin-top:12px}.swd[open]+#scta{margin-top:14px}',
    '#prefBtn{width:36px;height:36px;border:0;background:transparent;color:var(--fg);border-radius:12px;display:grid;place-items:center;cursor:pointer;padding:0;transition:background .2s}#prefBtn:hover,#prefBtn[aria-expanded=true]{background:var(--surface-2)}#prefBtn svg{width:20px;height:20px}',
    '#prefPop{position:absolute;top:calc(100% + 14px);right:0;width:292px;max-width:calc(100vw - 32px);background:var(--surface);border:1px solid var(--line);border-radius:18px;padding:18px 18px 8px;box-shadow:none;z-index:60;transform-origin:top right;opacity:0;visibility:hidden;transform:translateY(-8px) scale(.96);pointer-events:none;transition:opacity .22s ease,transform .26s cubic-bezier(.2,.8,.2,1),visibility 0s linear .26s}#prefPop.on{opacity:1;visibility:visible;transform:none;pointer-events:auto;transition:opacity .22s ease,transform .26s cubic-bezier(.2,.8,.2,1),visibility 0s}',
    '#prefPop .pf-h{margin:0 0 15px;font-size:16.5px;font-weight:500;color:var(--fg)}#prefPop .pf-row{display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:40px;font-size:14px;color:var(--fg);cursor:default}#prefPop .pf-lang{cursor:pointer;border-top:0}#prefPop .pf-sel{display:flex;align-items:center;position:relative}',
    '#prefPop .pf-lang{width:100%;border:0;background:transparent;font:inherit;padding:0;text-align:left;cursor:pointer}#prefPop .pf-lang .pf-l{font-size:14px}#prefPop .pf-cur{color:var(--muted);font-size:14px}#prefPop .pf-chev{width:7px;height:7px;border-right:2px solid var(--muted);border-top:2px solid var(--muted);transform:rotate(45deg);margin:0 4px 0 12px;transition:transform .3s cubic-bezier(.2,.8,.2,1)}#prefPop .pf-lang[aria-expanded=true] .pf-chev{transform:rotate(135deg) translate(-2px,2px)}#prefPop .pf-lang:focus-visible{outline:2px solid var(--accent);outline-offset:2px;border-radius:10px}',
    '#prefPop .pf-list{display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows .34s cubic-bezier(.2,.8,.2,1),opacity .25s ease;margin:0 -10px}#prefPop .pf-list.on{grid-template-rows:1fr;opacity:1}#prefPop .pf-in{overflow:hidden;min-height:0;position:relative;max-height:210px;padding:0 6px;scrollbar-width:thin;scrollbar-color:var(--line) transparent;transition:padding .34s cubic-bezier(.2,.8,.2,1)}#prefPop .pf-list.on .pf-in{overflow-y:auto;padding:2px 6px 8px}#prefPop .pf-in button{display:flex;align-items:center;justify-content:space-between;width:100%;border:0;background:transparent;color:var(--fg);font:inherit;font-size:13.5px;padding:8px 10px;border-radius:10px;cursor:pointer;text-align:left;transition:background .18s,color .18s}#prefPop .pf-in button:hover{background:var(--surface-2)}#prefPop .pf-in button[aria-selected=true]{background:#7c3aed2e;color:#7b4ad0;font-weight:600}#prefPop .pf-ck{width:10px;height:6px;border-left:2px solid currentColor;border-bottom:2px solid currentColor;transform:rotate(-45deg) translateY(-2px);opacity:0}#prefPop .pf-in button[aria-selected=true] .pf-ck{opacity:1}#prefPop .pf-in button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}',
    '#prefPop .pf-cv{color:var(--muted);font-size:14px}#prefPop .pf-in button .pf-fl{display:inline-flex;width:24px;height:24px;border-radius:50%;overflow:hidden;flex:none;box-shadow:0 0 0 1px var(--line)}#prefPop .pf-fl svg{width:24px;height:24px;display:block}#prefPop .pf-cc{flex:1;margin-left:12px;text-align:left}#prefPop .pf-note{margin:2px 0 10px;font-size:12px;line-height:1.45;color:var(--muted);overflow:hidden;max-height:90px;opacity:1;transition:max-height .34s cubic-bezier(.2,.8,.2,1),opacity .25s ease,margin .34s cubic-bezier(.2,.8,.2,1)}#prefPop .pf-note[hidden]{display:block!important;max-height:0;opacity:0;margin:0}#prefPop .pf-clist .pf-in{max-height:236px}',
    '#prefPop .tseg{display:flex;border:1px solid var(--line);border-radius:999px;padding:2px;gap:1px}#prefPop .tseg button{border:0;background:transparent;color:var(--muted);height:30px;min-width:38px;padding:0 10px;border-radius:999px;display:grid;place-items:center;cursor:pointer;font-weight:700;font-size:12.5px;transition:background .2s,color .2s}#prefPop .tseg button svg{width:16px;height:16px}#prefPop .tseg button:hover{color:var(--fg)}#prefPop .tseg button[aria-pressed=true]{background:var(--surface-2);color:var(--fg)}#prefPop .tseg button:focus-visible{outline:2px solid var(--fg);outline-offset:1px}',
    '.top .wrap{max-width:none!important}.top{padding-inline:max(24px,env(safe-area-inset-left,0px))!important}@media(max-width:560px){.top{padding-inline:max(14px,env(safe-area-inset-left,0px))!important}}',
    'main.stage h1{font-size:clamp(40px,7vw,65px)!important;font-weight:600!important;letter-spacing:0;line-height:1.04!important;max-width:none!important}',
    '@media (prefers-reduced-motion:reduce){#prefPop,#prefPop.on{transition:none}}',
    '.swd.nq:not([open]){display:none}.swd.nq:not([open])+#scta{margin-top:0}#p-swap #sver{margin-top:-10px;transition:opacity .3s ease,max-height .3s ease,transform .3s ease,margin-top .3s ease}#p-swap #sver.on{margin-top:8px}',
    '.btn:not(.ghost):not(:disabled){background:var(--ink)!important;color:var(--ink-fg)!important;border-color:transparent!important;box-shadow:none!important;filter:none!important;font-weight:600!important}.btn:not(.ghost)::after{display:none!important}.btn:not(.ghost):hover:not(:disabled){background:var(--ink-hover)!important}#cta:not(:disabled),#scta:not(:disabled),#rvGo:not(:disabled),#retry:not(:disabled){background:linear-gradient(90deg,#69c6d7 0%,#5282ff,#3F6EE8 45%,#b496f4 100%)!important;color:#fff!important}#cta:hover:not(:disabled),#scta:hover:not(:disabled),#rvGo:hover:not(:disabled),#retry:hover:not(:disabled){background:linear-gradient(90deg,#69c6d7 0%,#5282ff,#3F6EE8 45%,#b496f4 100%)!important;filter:brightness(1.08)!important}',
    '',

    '.swd>summary::after,.swd>summary::before{content:none!important;display:none!important}.swd{border:0!important}',
    '.swd>summary{list-style:none;display:flex;align-items:center;gap:10px;cursor:pointer;font-size:13.5px;color:var(--muted);padding:6px 4px;min-height:32px;box-sizing:border-box}',
    '.swd>summary::-webkit-details-marker{display:none}',
    '#p-swap .recip{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap}#p-swap .recip>*:not(label):not(.swt){flex:1 0 100%}',
    '.swt{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:5px;cursor:pointer;font-size:13.5px;color:var(--muted);padding:6px 4px;margin-left:auto;font-variant-numeric:tabular-nums}.swt:hover{color:var(--fg)}.swt:focus-visible{outline:2px solid color-mix(in srgb,var(--fg) 45%,transparent);outline-offset:2px;border-radius:8px}.swt .sg{display:flex;align-items:center;gap:5px}.swt .ch{transition:transform .2s}.swt.on .ch{transform:rotate(180deg)}',
    '.swd>summary .ch{transition:transform .2s}.swd[open]>summary .ch{transform:rotate(180deg)}',
    '.swd>.swdb{margin-top:8px;display:flex;flex-direction:column;gap:12px}',
    '#swSumR{color:var(--fg)}',
    '.rvh{display:flex;align-items:center;justify-content:space-between;margin-bottom:10px}',
    '.rvh h3{margin:0;font-size:17px;font-weight:700}',
    '.rvx{border:0;background:none;color:var(--muted);font-size:24px;line-height:1;cursor:pointer;padding:2px 8px;border-radius:8px}.rvx:hover{color:var(--fg);background:var(--surface-2)}',
    '.rvl{background:var(--surface-2);border-radius:14px;padding:14px 16px}',
    '.rvl small{display:block;font-size:12.5px;color:var(--muted);margin-bottom:2px}',
    '.rvl b{display:block;font-size:26px;font-weight:600;line-height:1.25;word-break:break-word}',
    '.rvl span{font-size:13.5px;color:var(--muted)}',
    '.rvar{display:grid;place-items:center;margin:-10px auto;position:relative;z-index:1;width:34px;height:34px;border-radius:10px;background:var(--surface);border:3px solid var(--surface);box-shadow:inset 0 0 0 1px var(--line);color:var(--muted)}',
    '.rvd{margin-top:12px;padding:4px 2px 0}',
    '.rvd .r{display:flex;justify-content:space-between;gap:12px;padding:5px 0;font-size:14px;color:var(--muted)}',
    '.rvd .r b{font-weight:600;color:var(--fg);text-align:right}',
    '.rvd .r.fl b,.rvl b.fl{animation:rvfl .8s ease}',
    '@keyframes rvfl{0%{background:var(--accent-soft)}100%{background:transparent}}',
    '.rvt{display:flex;align-items:center;justify-content:center;gap:8px;color:var(--muted);font-size:13px;margin:12px 0 10px;min-height:22px}',
    '.rvt .ring{width:18px;height:18px;transform:rotate(-90deg)}.rvt .ring circle{fill:none;stroke-width:3}',
    '.rvt .ring .bg{stroke:var(--line)}.rvt .ring .fg{stroke:var(--accent);stroke-linecap:round;transition:stroke-dashoffset 1s linear}',
    '.rvt button{border:0;background:none;color:var(--accent);font:inherit;font-weight:700;cursor:pointer;padding:0;text-decoration:underline}',
    '.rvw{margin-top:8px;font-size:13px;color:var(--muted);min-height:18px;text-align:center}'
  ].join('');
  document.head.appendChild(css);

  // chips dentro de la fila de etiqueta (arriba a la derecha), saldo debajo del importe
  const sp = $('spcts'); if (sp) $('samt').closest('.leg').querySelector('.lab').appendChild(sp);
  const bp = [...document.querySelectorAll('.pcts')].find(e => e.id !== 'spcts');
  if (bp) $('amt').closest('.leg').querySelector('.lab').appendChild(bp);
  const mk = () => { const d = document.createElement('div'); d.className = 'subrow'; return d; };
  { const u = $('susdP'), b = $('sbalrow'); if (u && b) { const w = mk(); u.before(w); w.append(u, b); } }
  { const b = $('bal') && $('bal').parentNode; if (b) { const w = mk(); $('amt').closest('.line').after(w); w.append(document.createElement('span'), b); } }

  // saldo estilo Uniswap: solo "0.05397 ETH", sin etiqueta, abajo a la derecha en las dos tarjetas
  { const br = $('sbalrow'); if (br) { br.innerHTML = '<span id="sbalL" hidden></span><span id="sbal">—</span>'; }
    const ub = $('susdR'); if (ub) { const w = mk(); ub.before(w); const bb = document.createElement('span'); bb.id = 'sbalB'; bb.className = 'num sbalrow'; bb.style.marginLeft = 'auto'; w.append(ub, bb); }
    const sw = $('sswap'), uw = $('swap'); if (sw && uw) sw.innerHTML = uw.innerHTML;
    // detalles plegados bajo el boton, como Uniswap
    const dt = document.createElement('details'); dt.className = 'swd';
    dt.innerHTML = '<summary><span id="swSumR"></span></summary><div class="swdb" id="swdb"></div>';
    const body = dt.querySelector('#swdb'); ['.routes', '.path', '.sum'].forEach(q => { const e = document.querySelector('#p-swap ' + q); if (e) body.appendChild(e); });
    $('scta').before(dt); dt.classList.add('nq');
    { const rc = document.querySelector('#p-swap .recip');
      if (rc) { const t = document.createElement('button'); t.type = 'button'; t.className = 'swt'; t.setAttribute('aria-label', 'Details');
        t.innerHTML = '<span class="sg"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M4 21h10M14 11h2a2 2 0 0 1 2 2v3a1.5 1.5 0 0 0 3 0V9l-3-3"/></svg><span id="swSumG"></span><svg class="ch" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></span>'; rc.appendChild(t);
        t.addEventListener('click', () => { dt.open = !dt.open; });
        dt.addEventListener('toggle', () => { t.classList.toggle('on', dt.open); });
        dt._swt = t; } }
    const oa = MER.afterSwap;
    MER.afterSwap = function () {
      oa();
      try {
        const x = UI.sctx(), p = swParams(), conn = UI.isConn();
        const t = $('spr').textContent, hasQ = t && t !== '—';
        dt.classList.toggle('nq', !(conn && hasQ)); if (dt._swt) dt._swt.style.visibility = conn && hasQ ? '' : 'hidden'; $('swSumR').textContent = hasQ ? t : ''; $('swSumG').textContent = GS.usd > 0 ? fUsd(GS.usd) : '';
        $('sbalrow').style.visibility = !conn || $('sbal').textContent === '—' ? 'hidden' : '';
        const da = isSol(x.tc) ? SOLW.pub : acct, bb = $('sbalB');
        if (conn && da && !x.same) {
          const sy = x.ta || x.ts, key = x.tc + ':' + sy + ':' + da, c = SBAL[key];
          if (!c || (!c.p && Date.now() - c.t > 30000)) fetchSBal(x.tc, sy, key);
          bb.textContent = c && c.v != null ? UI.fmtT(c.v) + ' ' + x.ts : '';
        } else bb.textContent = '';
      } catch (e) { console.warn('polish', e); }
    };
  }
  Object.assign(L.en, { rvTitle: "You're swapping", rvSell: 'You pay', rvBuy: 'You receive', rvRate: 'Rate', rvNet: 'Network cost', rvMin: 'Minimum received', rvSlip: 'Max slippage', rvRoute: 'Route', rvTime: 'Estimated time', rvUpd: 'Updating in {s} s', rvUpdNow: 'Updating…', rvStale: 'Quote expired.', rvRef: 'Refresh', rvPaused: 'Updates paused: too many requests. Try again in a few minutes.', rvFail: 'Could not update. Retrying…', rvGo: 'Swap', rvAuto: 'Auto', rvClose: 'Close' });
  /*SW*/{ const X = {"en": {"wSwAcc": "Switch account", "wSwWait": "Check your wallet…", "wSwHint": "To use another address, select it inside your wallet (Rabby) and this page will update automatically."}}; for (const c in X) if (L[c]) Object.assign(L[c], X[c]); }/*/SW*/

  const pane = $('p-swap'), RV = { open: false, go: null, left: 0, n: 0, tm: null, busy: false, prev: {}, int: 5, max: 24 };
  const el = document.createElement('div'); el.className = 'rvp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  el.innerHTML = '<div class="rvbox"><div class="rvh"><h3 id="rvT"></h3><button class="rvx" id="rvX" type="button">&times;</button></div>' +
    '<div class="rvl"><small id="rvSL"></small><b id="rvA"></b><span id="rvAu"></span></div>' +
    '<div class="rvar" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M12 19l-5-5M12 19l5-5"/></svg></div>' +
    '<div class="rvl"><small id="rvBL"></small><b id="rvB"></b><span id="rvBu"></span></div>' +
    '<div class="rvd">' +
      '<div class="r"><span id="rvRateL"></span><b id="rvRate"></b></div>' +
      '<div class="r"><span id="rvFeeL"></span><b id="rvFee"></b></div>' +
      '<div class="r"><span id="rvPrL"></span><b id="rvPr"></b></div>' +
      '<div class="r"><span id="rvNetL"></span><b id="rvNet"></b></div>' +
      '<div class="r"><span id="rvMinL"></span><b id="rvMin"></b></div>' +
      '<div class="r"><span id="rvSlL"></span><b id="rvSl"></b></div>' +
      '<div class="r"><span id="rvRoL"></span><b id="rvRo"></b></div>' +
      '<div class="r"><span id="rvTiL"></span><b id="rvTi"></b></div>' +
    '</div>' +
    '<div class="rvt" id="rvTm" aria-live="off"><svg class="ring" viewBox="0 0 20 20"><circle class="bg" cx="10" cy="10" r="8"/><circle class="fg" id="rvRing" cx="10" cy="10" r="8" stroke-dasharray="50.27" stroke-dashoffset="0"/></svg><span id="rvTmT"></span></div>' +
    '<button class="btn big" id="rvGo" type="button"></button><div class="rvw" id="rvW" role="status"></div></div>';
  document.body.appendChild(el);
  const g = id => $(id);
  const setT = (id, txt) => { const e = g(id); if (e.textContent !== txt) { e.textContent = txt; if (RV.prev[id] !== undefined) { const t = e.classList.contains('r') ? e : e; t.classList.remove('fl'); void t.offsetWidth; t.classList.add('fl'); } } RV.prev[id] = txt; };
  const cur = () => { const r = UI.route(); return SW.q[r]; };
  function labels() {
    g('rvT').textContent = tr('rvTitle'); g('rvX').setAttribute('aria-label', tr('rvClose')); g('rvSL').textContent = tr('rvSell'); g('rvBL').textContent = tr('rvBuy');
    g('rvRateL').textContent = tr('rvRate'); g('rvFeeL').textContent = $('sfeeLbl').textContent; g('rvPrL').textContent = UI.t('rFeeL'); g('rvNetL').textContent = tr('rvNet');
    g('rvMinL').textContent = tr('rvMin'); g('rvSlL').textContent = tr('rvSlip'); g('rvRoL').textContent = tr('rvRoute'); g('rvTiL').textContent = tr('rvTime'); g('rvGo').textContent = tr('rvGo');
  }
  function paintRv() {
    const d = cur(); if (!d || !d.estimate) return;
    const p = swParams(), x = p.x, e = d.estimate, dd = d.action.toToken.decimals, f = usdFees(d), outA = fromWei(e.toAmount, dd);
    const fu = +e.fromAmountUSD || 0, tu = +e.toAmountUSD || 0, own = fu * SWFEE;
    setT('rvA', UI.fmtT(p.a) + ' ' + x.fs); setT('rvAu', fu > 0 ? fUsd(fu) : '');
    setT('rvB', UI.fmtT(outA) + ' ' + x.ts); setT('rvBu', tu > 0 ? fUsd(tu) : '');
    const pr = p.a > 0 ? outA / p.a : 0;
    setT('rvRate', pr > 0 ? '1 ' + x.fs + ' = ' + UI.fmtT(pr) + ' ' + x.ts : '—');
    setT('rvFee', fiat(WAIVED_ ? 0 : own)); setT('rvPr', fiat(Math.max(0, f.fee)));
    setT('rvNet', f.gas > 0 ? fUsd(f.gas) : '—');
    setT('rvMin', UI.fmtT(fromWei(e.toAmountMin, dd)) + ' ' + x.ts);
    setT('rvSl', p.slip ? (+p.slip * 100).toLocaleString(UI.LOC[UI.lang()], { maximumFractionDigits: 2 }) + ' %' : tr('rvAuto'));
    setT('rvRo', (d.toolDetails && d.toolDetails.name) || d.tool || '—');
    setT('rvTi', '~' + dur(e.executionDuration) + ' min');
  }
  function ring() { g('rvRing').style.strokeDashoffset = String(50.27 * (1 - Math.max(0, RV.left) / RV.int)); }
  function tmText(t) { g('rvTm').innerHTML = ''; }
  function showTimer() {
    const w = g('rvTm'); const sv = w.querySelector('svg');
    let sp2 = g('rvTmT');
    if (RV.stale) { sv.style.display = 'none'; sp2.innerHTML = ''; const t = document.createElement('span'); t.textContent = tr('rvStale') + ' '; const b = document.createElement('button'); b.type = 'button'; b.textContent = tr('rvRef'); b.addEventListener('click', () => { RV.n = 0; RV.stale = false; refresh(); }); sp2.append(t, b); g('rvGo').disabled = true; return; }
    sv.style.display = ''; g('rvGo').disabled = false;
    sp2.textContent = RV.busy ? tr('rvUpdNow') : tr('rvUpd', { s: Math.max(0, RV.left) }); ring();
  }
  async function refresh() {
    if (!RV.open || RV.busy) return; RV.busy = true; showTimer();
    try {
      const p = swParams(), r = UI.route(), d = await getQuote(p, r, true);
      if (!RV.open) return; SW.q[r] = d; g('rvW').textContent = ''; paintRv(); try { UI.updateSwap(); } catch (e) { }
    } catch (er) {
      if (er && er.code === 'limit') { RV.paused = true; g('rvW').textContent = tr('rvPaused'); } else g('rvW').textContent = tr('rvFail');
    } finally { RV.busy = false; RV.left = RV.int; RV.n++; if (RV.n >= RV.max) RV.stale = true; if (RV.open) showTimer(); }
  }
  function tick() {
    if (!RV.open || RV.stale || RV.paused || document.hidden) return;
    RV.left--; if (RV.left <= 0) refresh(); else showTimer();
  }
  function close() { if (!RV.open) return; RV.open = false; clearInterval(RV.tm); RV.tm = null; el.classList.remove('on'); g('rvW').textContent = ''; }
  MER.review = function (go) {
    const d = cur(); if (!d || !d.estimate) { go(); return; }
    RV.go = go; RV.open = true; RV.left = RV.int; RV.n = 0; RV.stale = false; RV.paused = false; RV.busy = false; RV.prev = {};
    labels(); paintRv(); showTimer(); el.classList.add('on'); g('rvGo').focus();
    clearInterval(RV.tm); RV.tm = setInterval(tick, 1000);
  };
  g('rvX').addEventListener('click', close);
  el.addEventListener('click', e => { if (e.target === el) close(); });
  g('rvGo').addEventListener('click', () => { const go = RV.go; close(); if (go) go(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && RV.open) close(); });
  ['sfc', 'sft', 'stc', 'stt', 'samt'].forEach(i => $(i).addEventListener('change', close));
  document.addEventListener('mer-cur', () => { try { if (RV.open) paintRv(); } catch (e) { } });
  window.MER_RV = RV;
}

/* Ajuste automatico del tamano de las cantidades (Sell/Buy, From/To) para que nunca se corten */
(function () {
  const MIN = 14;
  let probe = null;
  function textWidth(el, cs, txt, size) {
    if (!probe) { probe = document.createElement('span'); probe.setAttribute('aria-hidden', 'true'); probe.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;pointer-events:none;padding:0;border:0'; document.body.appendChild(probe); }
    probe.style.fontFamily = cs.fontFamily; probe.style.fontWeight = cs.fontWeight; probe.style.fontStyle = cs.fontStyle;
    probe.style.letterSpacing = cs.letterSpacing; probe.style.fontVariantNumeric = cs.fontVariantNumeric; probe.style.fontFeatureSettings = cs.fontFeatureSettings;
    probe.style.fontSize = size + 'px'; probe.textContent = txt;
    return probe.getBoundingClientRect().width;
  }
  function fit(el) {
    el.style.removeProperty('font-size');
    const cs = getComputedStyle(el), base = parseFloat(cs.fontSize);
    const avail = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) - 4;
    if (!(avail > 0)) return;
    const txt = (el.value !== undefined ? el.value : el.textContent) || '';
    if (!txt) return;
    let w = textWidth(el, cs, txt, base);
    if (w <= avail) return;
    let fs = Math.max(MIN, Math.floor(base * avail / w * 10) / 10);
    for (let i = 0; i < 14 && fs > MIN && textWidth(el, cs, txt, fs) > avail; i++) fs = Math.max(MIN, Math.floor(fs * 0.95 * 10) / 10);
    el.style.setProperty('font-size', fs + 'px', 'important');
  }
  function init() {
    const els = [...document.querySelectorAll('.leg .amount')];
    const all = () => els.forEach(fit);
    els.forEach(el => {
      el.addEventListener('input', () => fit(el));
      if ('ResizeObserver' in window) new ResizeObserver(() => fit(el)).observe(el);
      if (el.value === undefined) new MutationObserver(() => fit(el)).observe(el, { childList: true, characterData: true, subtree: true });
    });
    window.addEventListener('resize', all);
    setInterval(all, 500);
    all();
  }
  init();
})();

/* boton % seleccionado: queda al 100% hasta que se edita la cantidad a mano */
(function () {
  document.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('.pcts button'); if (!b || b.classList.contains('off')) return;
    const row = b.parentNode; row.querySelectorAll('button.on').forEach(x => x.classList.remove('on')); b.classList.add('on');
  });
  document.addEventListener('input', e => {
    const a = e.target; if (!a.classList || !a.classList.contains('amount')) return;
    const leg = a.closest('.leg'); if (leg) leg.querySelectorAll('.pcts button.on').forEach(x => x.classList.remove('on'));
  });
})();

/* ---------- Limit orders (CoW Protocol) ---------- */
if (CFG.limitLive && !TEST) {
  import('./limit.js').then(m => m.initLimit({
    CFG, tr, lang: () => UI.lang(), getAcct: () => acct, getProv: () => prov, ensureChain, connect, isExempt, isReject,
    rpc: n => USDC_M[n] && USDC_M[n][1], rpcCall, waitReceipt, keccak: keccak256
  })).catch(e => console.warn('limit', e));
}

/* ---- Trade menu (header): the tab row lives in a dropdown ---- */
(function () {
  const brand = document.querySelector('header.top .brand'); const bar = document.querySelector('.tabs[role=tablist]');
  if (!brand || !bar) return;
  const st = document.createElement('style'); st.id = 'trade-css';
  st.textContent = [
    'main.stage>.tabs{display:none!important}',
    'header.top{--nav-dim:color-mix(in srgb,var(--fg) 56%,transparent);--nav-hi:#000}html[data-theme=dark] header.top{--nav-hi:#fff}',
    'header.top nav a,.tradeb{color:var(--nav-dim)!important;font-weight:500;transition:color .15s ease;display:inline-block;text-align:center}',
    'header.top nav a:hover,header.top nav a:focus-visible,.tradeb:hover,.tradeb[aria-expanded=true]{color:var(--nav-hi)!important}',
    '.trade{position:relative;flex:none;display:flex;align-items:center}',
    '@media(max-width:1060px){header.top nav{display:flex!important;margin-left:14px!important}header.top nav>a{display:none}}',
    '.tradeb{display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0;border:0;background:none;font:inherit;font-size:15px;cursor:pointer;white-space:nowrap;font-weight:600}',
    '.tradeb:focus-visible{outline:2px solid var(--accent);outline-offset:2px}',
        '.tradem{position:absolute;top:calc(100% + 14px);left:-12px;width:203px;display:flex;flex-direction:column;gap:4px;padding:6px;background:var(--surface);border:1px solid var(--line);border-radius:11px;box-shadow:0 18px 44px rgba(20,16,40,.18);z-index:80;opacity:0;transform:translateY(-4px);pointer-events:none;transition:opacity .15s ease,transform .15s ease;visibility:hidden}',
    '.tradem::before{content:"";position:absolute;left:0;right:0;top:-16px;height:16px}',
    '.tradem.on{opacity:1;transform:none;pointer-events:auto;visibility:visible}',
    '.tradem button{display:flex;align-items:center;gap:11px;width:100%;border:0;background:#d3c1ff1c;font:inherit;font-size:15px;font-weight:500;padding:8px 16px;border-radius:7px;cursor:pointer;text-align:left;transition:color .15s ease,background .15s ease}',
    '.tradem button:hover,.tradem button.act,.tradem button:focus-visible{color:var(--nav-hi)}',
    '.tradem button:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}',
    '.tradem button[aria-checked=true]{color:var(--nav-hi)}.tradem button svg{flex:none}',
    '@media(max-width:560px){.tradem{left:-40px}}'
  ].join('\n');
  document.head.appendChild(st);
  const box = document.createElement('div'); box.className = 'trade';
  const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'tradeb'; btn.id = 'tradeBtn';
  btn.setAttribute('aria-haspopup', 'menu'); btn.setAttribute('aria-expanded', 'false');
  btn.textContent = tr('tradeL'); const selL = document.getElementById('lang'); if (selL) selL.addEventListener('change', function () { [0, 150, 500, 1200].forEach(function (d) { setTimeout(function () { btn.textContent = tr('tradeL') }, d) }) });
  const menu = document.createElement('div'); menu.className = 'tradem'; menu.setAttribute('role', 'menu'); menu.setAttribute('aria-labelledby', 'tradeBtn');
  box.appendChild(btn); box.appendChild(menu); document.querySelector('header.top nav').prepend(box);
  const IC = (d) => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  const ICONS = {
    bridge: IC('<path d="M3 17h18"/><path d="M5 17v-4a7 7 0 0 1 14 0v4"/><path d="M9 17v-6M15 17v-6M12 17V7"/>'),
    swap: IC('<path d="M7 4L3 8l4 4"/><path d="M3 8h13"/><path d="M17 12l4 4-4 4"/><path d="M21 16H8"/>'),
    limit: IC('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>'),
    find: IC('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>'),
    hist: IC('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>')
  };
  const EN = { bridge: 'Bridge USDC', swap: 'Swap', limit: 'Limit', find: 'Find transaction', hist: 'History' };
  const CK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  let items = [], ai = -1;
  function build() {
    menu.innerHTML = ''; items = [];
    bar.querySelectorAll('button[data-tab]').forEach(function (t) {
      const o = document.createElement('button'); o.type = 'button'; o.setAttribute('role', 'menuitemradio'); o.setAttribute('aria-checked', t.getAttribute('aria-selected') === 'true' ? 'true' : 'false');
      const key = t.dataset.tab; o.innerHTML = (ICONS[key] || '') + '<span></span>'; o.lastChild.textContent = (document.documentElement.lang || 'en').slice(0, 2) === 'en' && EN[key] ? EN[key] : t.textContent.trim();
      o.addEventListener('click', function () { close(); t.click(); window.scrollTo({ top: 0, behavior: 'smooth' }) });
      menu.appendChild(o); items.push(o);
    });
  }
  function setAct(i) { items.forEach(function (x) { x.classList.remove('act') }); ai = i; if (items[i]) { items[i].classList.add('act'); items[i].focus({ preventScroll: true }) } }
  function open() { build(); menu.classList.add('on'); btn.setAttribute('aria-expanded', 'true'); }
  function close(back) { menu.classList.remove('on'); btn.setAttribute('aria-expanded', 'false'); ai = -1; if (back) btn.focus() }
  btn.addEventListener('click', function () { if (hov.matches) { open(); return } menu.classList.contains('on') ? close() : open() });
  btn.addEventListener('keydown', function (e) { if (e.key === 'ArrowDown') { e.preventDefault(); open(); setAct(Math.max(0, items.findIndex(function (x) { return x.getAttribute('aria-checked') === 'true' }))) } });
  menu.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAct((ai + 1) % items.length) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setAct((ai - 1 + items.length) % items.length) }
    else if (e.key === 'Escape') { e.preventDefault(); close(true) }
    else if (e.key === 'Tab') close();
  });
  document.addEventListener('mousedown', function (e) { if (!box.contains(e.target)) close() });
  /* open on hover (mouse devices); click/keyboard still work */
  const hov = window.matchMedia('(hover:hover)'); let ht = 0;
  box.addEventListener('mouseenter', function () { if (!hov.matches) return; clearTimeout(ht); if (!menu.classList.contains('on')) open() });
  box.addEventListener('mouseleave', function () { if (!hov.matches) return; clearTimeout(ht); ht = setTimeout(function () { close() }, 180) });
})();

