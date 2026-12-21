/* esm.sh - viem@2.58.14/_esm/accounts/utils/privateKeyToAddress */
import{secp256k1 as r}from"./m0060.js";import{bytesToHex as t}from"../../utils/encoding/toHex.mjs";import{publicKeyToAddress as i}from"./publicKeyToAddress.mjs";function m(e){let o=t(r.getPublicKey(e.slice(2),!1));return i(o)}export{m as privateKeyToAddress};
//# sourceMappingURL=privateKeyToAddress.mjs.map