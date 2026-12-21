/* esm.sh - viem@2.58.14/_esm/actions/test/mine */
import{numberToHex as m}from"../../utils/encoding/toHex.mjs";async function s(e,{blocks:a,interval:o}){e.mode==="ganache"?await e.request({method:"evm_mine",params:[{blocks:m(a)}]}):await e.request({method:`${e.mode}_mine`,params:[m(a),m(o||0)]})}export{s as mine};
//# sourceMappingURL=mine.mjs.map