/* esm.sh - viem@2.58.14/_esm/actions/test/increaseTime */
import{numberToHex as m}from"../../utils/encoding/toHex.mjs";async function i(e,{seconds:r}){return await e.request({method:"evm_increaseTime",params:[m(r)]})}export{i as increaseTime};
//# sourceMappingURL=increaseTime.mjs.map