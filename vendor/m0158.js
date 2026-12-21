/* esm.sh - viem@2.58.14/_esm/utils/address/isAddressEqual */
import{InvalidAddressError as e}from"../../errors/address.mjs";import{isAddress as o}from"./isAddress.mjs";function i(r,s){if(!o(r,{strict:!1}))throw new e({address:r});if(!o(s,{strict:!1}))throw new e({address:s});return r.toLowerCase()===s.toLowerCase()}export{i as isAddressEqual};
//# sourceMappingURL=isAddressEqual.mjs.map