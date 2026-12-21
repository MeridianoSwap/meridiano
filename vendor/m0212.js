/* esm.sh - viem@2.58.14/_esm/utils/signature/recoverMessageAddress */
import{hashMessage as s}from"./hashMessage.mjs";import{recoverAddress as o}from"./recoverAddress.mjs";async function c({message:r,signature:e}){return o({hash:s(r),signature:e})}export{c as recoverMessageAddress};
//# sourceMappingURL=recoverMessageAddress.mjs.map