/* esm.sh - viem@2.58.14/_esm/actions/test/setNextBlockTimestamp */
import{numberToHex as m}from"../../utils/encoding/toHex.mjs";async function a(e,{timestamp:t}){await e.request({method:"evm_setNextBlockTimestamp",params:[m(t)]})}export{a as setNextBlockTimestamp};
//# sourceMappingURL=setNextBlockTimestamp.mjs.map