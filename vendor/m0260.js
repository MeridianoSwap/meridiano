/* esm.sh - viem@2.58.14/_esm/actions/test/setBalance */
import{numberToHex as o}from"../../utils/encoding/toHex.mjs";async function r(e,{address:a,value:m}){e.mode==="ganache"?await e.request({method:"evm_setAccountBalance",params:[a,o(m)]}):await e.request({method:`${e.mode}_setBalance`,params:[a,o(m)]})}export{r as setBalance};
//# sourceMappingURL=setBalance.mjs.map