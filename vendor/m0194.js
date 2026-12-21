/* esm.sh - viem@2.58.14/_esm/utils/hash/ripemd160 */
import{ripemd160 as i}from"./m0407.js";import{isHex as m}from"../data/isHex.mjs";import{toBytes as s}from"../encoding/toBytes.mjs";import{toHex as p}from"../encoding/toHex.mjs";function b(t,o){let e=o||"hex",r=i(m(t,{strict:!1})?s(t):t);return e==="bytes"?r:p(r)}export{b as ripemd160};
//# sourceMappingURL=ripemd160.mjs.map