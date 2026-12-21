# Meridiano

Non-custodial USDC bridge, swap and limit orders. Live at **https://meridianoswap.com**.

Meridiano is a static website: no backend, no database, no accounts. Transactions are built in your browser and signed by your own wallet.

## What it does

- **Bridge** native USDC between chains with [Circle CCTP](https://developers.circle.com/cctp) (burn on the source chain, mint on the destination).
- **Swap** tokens across chains through [LI.FI](https://li.fi).
- **Limit orders** through [CoW Protocol](https://cow.fi) (Ethereum, Base and Arbitrum).
- Interface in 13 languages, guides in English and Spanish.

Meridiano never holds user funds. A small fee, always shown before you sign, supports the project.

## How the repository is organised

| Path | What it is |
| --- | --- |
| `index.html` | Main page (inline CSS and the page script). |
| `app.js` | Bridge and swap logic (ES module). |
| `limit.js` | Limit-order logic (CoW Protocol). |
| `bg.js` | Animated background (top 100 coins from CoinGecko). |
| `config.js` | Public configuration. |
| `i18n/` | Translations. |
| `guides/`, `es/` | Guides, plus the Spanish pages. |
| `terms/`, `privacy/` | Legal pages. |
| `logos/` | Chain and token logos. |
| `vendor/` | Third-party libraries served from our own domain (see below). |
| `_headers` | Cloudflare headers, including the Content Security Policy. |
| `tools/` | PowerShell helpers to download the vendored libraries and fonts. |

## Third-party code

The bridge libraries are not loaded from a public CDN. They are downloaded once with `tools/vendor.ps1` and served from `/vendor/`, so the Content Security Policy can stay strict (`script-src 'self'` plus hashes). Fonts can be self-hosted with `tools/fonts.ps1`.

The background reads public market data from the [CoinGecko API](https://www.coingecko.com/en/api) in the visitor's browser.

## Run it locally

No build step is needed. From the repository root:

```
python -m http.server 8000
```

Then open http://localhost:8000. Wallet features need the real networks, so use a small amount.

## Deploy

The site is deployed on Cloudflare with no build command. The output directory is the repository root.

## Security

See [SECURITY.md](SECURITY.md). The Content Security Policy is enforced from `_headers`.

## Disclaimer

Meridiano is provided as is and is not financial advice. Using any blockchain application carries risk, including smart-contract risk, bridge risk and the loss of funds. Review every transaction in your wallet before you sign.

## License

[MIT](LICENSE)
