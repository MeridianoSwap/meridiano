/* esm.sh - viem@2.58.14/_esm/actions/test/dealErc20 */
import{numberToHex as m}from"../../utils/encoding/toHex.mjs";async function d(e,{address:a,amount:o,token:r}){await e.request({method:`${e.mode}_dealERC20`,params:[a,r,m(o)]})}export{d as dealErc20};
//# sourceMappingURL=dealErc20.mjs.map