/* esm.sh - viem@2.58.14/_esm/utils/signature/verifyHash */
import{getAddress as s}from"../address/getAddress.mjs";import{isAddressEqual as t}from"../address/isAddressEqual.mjs";import{recoverAddress as i}from"./recoverAddress.mjs";async function f({address:r,hash:e,signature:o}){return t(s(r),await i({hash:e,signature:o}))}export{f as verifyHash};
//# sourceMappingURL=verifyHash.mjs.map