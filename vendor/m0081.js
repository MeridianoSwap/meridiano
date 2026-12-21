/* esm.sh - viem@2.58.14/_esm/utils/hash/keccak256 */
import{keccak_256 as c}from"./m0406.js";import{isHex as i}from"../data/isHex.mjs";import{toBytes as m}from"../encoding/toBytes.mjs";import{toHex as s}from"../encoding/toHex.mjs";function x(t,r){let e=r||"hex",o=c(i(t,{strict:!1})?m(t):t);return e==="bytes"?o:s(o)}export{x as keccak256};
//# sourceMappingURL=keccak256.mjs.map