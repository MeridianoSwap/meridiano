/* esm.sh - viem@2.58.14/_esm/actions/test/setErc20Allowance */
import{numberToHex as m}from"../../utils/encoding/toHex.mjs";async function s(e,{amount:o,owner:a,spender:r,token:t}){await e.request({method:`${e.mode}_setERC20Allowance`,params:[a,r,t,m(o)]})}export{s as setErc20Allowance};
//# sourceMappingURL=setErc20Allowance.mjs.map