/* esm.sh - viem@2.58.14/_esm/utils/signature/recoverAddress */
import{publicKeyToAddress as o}from"../../accounts/utils/publicKeyToAddress.mjs";import{recoverPublicKey as c}from"./recoverPublicKey.mjs";async function s({hash:r,signature:e}){return o(await c({hash:r,signature:e}))}export{s as recoverAddress};
//# sourceMappingURL=recoverAddress.mjs.map