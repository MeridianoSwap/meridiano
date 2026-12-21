/* esm.sh - viem@2.58.14/_esm/actions/test/rollback */
import{numberToHex as a}from"../../utils/encoding/toHex.mjs";async function m(o,{depth:r=1}={}){await o.request({method:`${o.mode}_rollback`,params:[a(r)]})}export{m as rollback};
//# sourceMappingURL=rollback.mjs.map