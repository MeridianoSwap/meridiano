/* esm.sh - @ethersproject/base64@5.8.0 */
import{arrayify as t}from"./m0005.js";function n(e){e=atob(e);let r=[];for(let o=0;o<e.length;o++)r.push(e.charCodeAt(o));return t(r)}function c(e){e=t(e);let r="";for(let o=0;o<e.length;o++)r+=String.fromCharCode(e[o]);return btoa(r)}export{n as decode,c as encode};
//# sourceMappingURL=base64.mjs.map