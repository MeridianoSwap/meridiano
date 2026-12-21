/* esm.sh - viem@2.58.14/_esm/actions/test/setStorageAt */
import{numberToHex as a}from"../../utils/encoding/toHex.mjs";async function s(e,{address:o,index:t,value:r}){await e.request({method:`${e.mode}_setStorageAt`,params:[o,typeof t=="number"?a(t):t,r]})}export{s as setStorageAt};
//# sourceMappingURL=setStorageAt.mjs.map