/* esm.sh - viem@2.58.14/_esm/utils/hash/sha256 */
import{sha256 as e}from"./m0408.js";import{isHex as i}from"../data/isHex.mjs";import{toBytes as m}from"../encoding/toBytes.mjs";import{toHex as f}from"../encoding/toHex.mjs";function x(t,r){let s=r||"hex",o=e(i(t,{strict:!1})?m(t):t);return s==="bytes"?o:f(o)}export{x as sha256};
//# sourceMappingURL=sha256.mjs.map