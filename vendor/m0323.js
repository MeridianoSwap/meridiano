/* esm.sh - viem@2.58.14/_esm/utils/ens/toCoinType */
import{EnsInvalidChainIdError as o}from"../../errors/ens.mjs";var t=2147483648;function e(r){if(r===1)return 60n;if(r>=t||r<0)throw new o({chainId:r});return BigInt((2147483648|r)>>>0)}export{e as toCoinType};
//# sourceMappingURL=toCoinType.mjs.map