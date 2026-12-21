/* esm.sh - viem@2.58.14/_esm/actions/test/setBlockGasLimit */
import{numberToHex as m}from"../../utils/encoding/toHex.mjs";async function a(t,{gasLimit:e}){await t.request({method:"evm_setBlockGasLimit",params:[m(e)]})}export{a as setBlockGasLimit};
//# sourceMappingURL=setBlockGasLimit.mjs.map