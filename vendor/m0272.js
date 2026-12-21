/* esm.sh - viem@2.58.14/_esm/actions/test/setNonce */
import{numberToHex as m}from"../../utils/encoding/toHex.mjs";async function a(e,{address:o,nonce:t}){await e.request({method:`${e.mode}_setNonce`,params:[o,m(t)]})}export{a as setNonce};
//# sourceMappingURL=setNonce.mjs.map