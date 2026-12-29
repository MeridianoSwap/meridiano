/* Meridiano background: top-100 coins (CoinGecko), blurred; focus + 24h card on hover. Background only. */
(function(){
'use strict';
/* phones and tablets (touch / no hover, or narrow screen): no floating coins, and no CoinGecko request */
if(window.matchMedia&&window.matchMedia('(hover:none),(pointer:coarse),(max-width:820px)').matches)return;
var API='https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=100&page=1&sparkline=true&price_change_percentage=24h';
var KEY='mer-top100b',TTL=120*1000,R=75;
/* 3 depth layers by market cap: 0 far (small, very blurred) … 2 near (big, little blur). z=size, v=drift speed, a=alpha, b=blur in screen px */
var LAY=[{z:1.5,v:.55,a:.26,b:15},{z:1.85,v:1,a:.34,b:8},{z:2.75,v:1.6,a:.46,b:3.6}]; /* 0 = rank 36-100 (small, very blurred), 1 = rank 11-35, 2 = top 10 (largest, least blurred) */
var PAR=[.4,.75,1.25]; /* scroll parallax per layer: far drifts up slowly, near fast (page scrolls at 1) */
var FADE0=.45,FADE1=1.15; /* coins fade out between 0.45 and 1.15 screens of scroll, so they never sit behind the text below */
var RING_MS=3400,RING_GAP=2000,RING_PAIR=320,RING_R=30,RING_A=.6; /* slow pulses of 2 rings, short reach */
var OVR={usds:'data:image/webp;base64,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'}; /* own high-res logos, used instead of CoinGecko's */
function imgOf(d){return OVR[d.id]||d.img}
function layerOf(r){return r<=10?2:r<=35?1:0}
var cv=document.getElementById('bgc'),tip=document.getElementById('bgtip');
function sy(){return window.pageYOffset||document.documentElement.scrollTop||0}
if(!cv||!tip||!cv.getContext)return;
var cx=cv.getContext('2d');
var reduce=matchMedia('(prefers-reduced-motion:reduce)').matches;
var W,H,dpr,coins=[],data=[],mx=-9999,my=-9999,last=0,seed=11,active=null,running=false;
function rnd(){seed=(seed*16807)%2147483647;return (seed-1)/2147483646}
function dark(){return document.documentElement.getAttribute('data-theme')==='dark'}
function esc(t){return String(t==null?'':t).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]})}
function num(v){return typeof v==='number'&&isFinite(v)?v:null}
function slim(a){return a.slice(0,100).map(function(c,i){var sp=(c.sparkline_in_7d&&c.sparkline_in_7d.price)||[];
  var ch=c.price_change_percentage_24h_in_currency!=null?c.price_change_percentage_24h_in_currency:c.price_change_percentage_24h;
  var img=typeof c.image==='string'&&c.image.indexOf('https://')===0?c.image.replace(/\/(thumb|small)\//,'/large/'):null; /* always the large version */
  return {id:String(c.id),n:String(c.name||''),s:String(c.symbol||''),img:img,p:num(c.current_price),ch:num(ch),sp:sp.slice(-24).filter(num),r:c.market_cap_rank||i+1}})}
function getData(cb){
  var cached=null;try{cached=JSON.parse(localStorage.getItem(KEY)||'null')}catch(e){}
  if(cached&&cached.d&&cached.d.length&&Date.now()-cached.t<TTL)return cb(cached.d);
  var done=false,tm=setTimeout(fail,9000);
  function fail(){if(done)return;done=true;clearTimeout(tm);if(cached&&cached.d&&cached.d.length)cb(cached.d)}
  fetch(API).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){
    if(done)return;done=true;clearTimeout(tm);var d=slim(j);if(!d.length)return fail();
    try{localStorage.setItem(KEY,JSON.stringify({t:Date.now(),d:d}))}catch(e){}cb(d)}).catch(function(){done=false;fail()});
}
function glyph(sy,id){var h=0;for(var i=0;i<id.length;i++)h=(h*31+id.charCodeAt(i))%360;var k=document.createElement('canvas');k.width=k.height=256;var x=k.getContext('2d');
  var g=x.createLinearGradient(0,0,256,256);g.addColorStop(0,'hsl('+h+',75%,65%)');g.addColorStop(1,'hsl('+((h+40)%360)+',70%,48%)');x.fillStyle=g;x.beginPath();x.arc(128,128,124,0,6.2832);x.fill();
  x.fillStyle='#fff';x.font='700 96px Inter,Arial,sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(sy.slice(0,3).toUpperCase(),128,136);return k}
function blur(src,c){
  /* icon (64px) centred in a padded 192px canvas (1/3), so even a strong blur fades out before the edges: no square plate.
     sigma is chosen so the blur looks the same size on screen whatever the coin's size */
  var S=256,sg=Math.min(32,LAY[c.L].b*64/c.s),o=document.createElement('canvas');o.width=o.height=S;var ox=o.getContext('2d');ox.imageSmoothingQuality='high';
  if('filter' in ox){ox.filter='blur('+sg.toFixed(2)+'px)';ox.drawImage(src,96,96,64,64);ox.filter='none';return o}
  var a=document.createElement('canvas');a.width=a.height=S;var ax=a.getContext('2d');ax.imageSmoothingQuality='high';ax.drawImage(src,96,96,64,64);
  var n=Math.max(10,Math.round(S/(1+sg*.6))),t=document.createElement('canvas');t.width=t.height=n;var tx=t.getContext('2d');tx.imageSmoothingQuality='high';tx.drawImage(a,0,0,n,n);
  ox.drawImage(t,0,0,n,n,0,0,S,S);return o}
/* coins never overlap: they bounce off each other (elastic, mass ~ area). A hovered coin is frozen: it acts as a wall and pushes its neighbours away as it grows. */
function collide(dt){
  var n=coins.length,i,j,a,b,dx,dy,d2,d,rr,ov,nx,ny,ia,ib,vn,jn,pa,pb;
  for(i=0;i<n;i++){a=coins[i];if(!a.sharp)continue;
    for(j=i+1;j<n;j++){b=coins[j];if(!b.sharp)continue;
      dx=b.x-a.x;if(dx>140||dx<-140)continue;dy=b.y-a.y;rr=a.er+b.er;if(dx*dx+dy*dy>=rr*rr)continue;
      d2=dx*dx+dy*dy;d=Math.sqrt(d2)||.01;nx=dx/d;ny=dy/d;ov=rr-d;
      ia=a.fz>.5?0:1/(a.s*a.s);ib=b.fz>.5?0:1/(b.s*b.s);if(ia+ib===0)continue;
      pa=ia/(ia+ib);pb=1-pa;ov=Math.min(ov*.5,6); /* soft positional correction, never a jump */
      a.x-=nx*ov*pa*2;a.y-=ny*ov*pa*2;b.x+=nx*ov*pb*2;b.y+=ny*ov*pb*2;
      vn=(b.vx-a.vx)*nx+(b.vy-a.vy)*ny;
      if(vn<0){jn=-(1+.92)*vn/(ia+ib);a.vx-=jn*ia*nx;a.vy-=jn*ia*ny;b.vx+=jn*ib*nx;b.vy+=jn*ib*ny}}}
  /* keep each coin's own cruising speed: collisions change direction, not the calm pace */
  var k=Math.min(1,dt*1.4),sp,f;
  for(i=0;i<n;i++){a=coins[i];if(!a.sharp||a.fz>.5)continue;sp=Math.sqrt(a.vx*a.vx+a.vy*a.vy);
    if(sp<.01){a.vx=a.sp0*Math.cos(a.ph);a.vy=a.sp0*Math.sin(a.ph);continue}f=1+(a.sp0/sp-1)*k;if(sp*f>a.sp0*1.6)f=a.sp0*1.6/sp;a.vx*=f;a.vy*=f}
}
/* the headline is a no-go zone: coins bounce off it, and any coin that would still end up behind it (while scrolling) fades out */
var hRg=null,hz=null;
function titleRect(){var h=document.querySelector('main.stage h1');if(!h||!h.firstChild)return null;if(!hRg)hRg=document.createRange();hRg.selectNodeContents(h);var r=hRg.getBoundingClientRect();
  if(!(r.width>0&&r.height>0)||r.bottom<-150)return null;return {left:r.left-6,right:r.right+6,top:r.top+r.height*.08,bottom:r.bottom-r.height*.02}}
/* signed distance and outward normal from the zone to a point in screen coordinates */
function zoneDist(x,y){var px=Math.max(hz.left,Math.min(hz.right,x)),py=Math.max(hz.top,Math.min(hz.bottom,y)),dx=x-px,dy=y-py,d=Math.sqrt(dx*dx+dy*dy);
  if(d>0)return [d,dx/d,dy/d];
  var a=y-hz.top,b=hz.bottom-y,l=x-hz.left,r=hz.right-x,m=Math.min(a,b,l,r);return m===a?[-a,0,-1]:m===b?[-b,0,1]:m===l?[-l,-1,0]:[-r,1,0]}
function halo(c){return LAY[c.L].b*1.2*(1-c.act)}
function keepOut(c,hard){if(!hz)return false;var z=zoneDist(c.x,c.y+(c.po||0)),ov=c.er+halo(c)+9-z[0];if(ov<=0)return false;
  var q=hard?ov+.2:Math.min(ov*.2,5);c.x+=z[1]*q;c.y+=z[2]*q;
  var vn=c.vx*z[1]+c.vy*z[2];if(vn<0){c.vx-=2*vn*z[1];c.vy-=2*vn*z[2]}return true}
function relax(){
  var n=coins.length,it,i,j,a,b,dx,dy,d,rr,ov,nx,ny,moved;
  for(it=0;it<120;it++){moved=false;
    for(i=0;i<n;i++){a=coins[i];for(j=i+1;j<n;j++){b=coins[j];dx=b.x-a.x;dy=b.y-a.y;rr=a.er+b.er;if(dx*dx+dy*dy>=rr*rr)continue;
      d=Math.sqrt(dx*dx+dy*dy)||.01;nx=dx/d;ny=dy/d;ov=(rr-d)*.5+.2;a.x-=nx*ov;a.y-=ny*ov;b.x+=nx*ov;b.y+=ny*ov;moved=true}}
    for(i=0;i<n;i++){a=coins[i];a.x=Math.max(a.er,Math.min(W-a.er,a.x));a.y=Math.max(a.er,Math.min(H-a.er,a.y));if(keepOut(a,true))moved=true}
    if(!moved)break}
}
function build(){
  dpr=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;cv.width=W*dpr;cv.height=H*dpr;cx.setTransform(dpr,0,0,dpr,0,0);cx.imageSmoothingEnabled=true;cx.imageSmoothingQuality='high';
  var n=data.length,cell=Math.sqrt(W*H/(n*1.25)),cols=Math.ceil(W/cell)+1,rows=Math.ceil(H/cell)+1,cells=[];
  seed=11;for(var r=0;r<rows;r++)for(var c=0;c<cols;c++)cells.push([c,r]);
  for(var i=cells.length-1;i>0;i--){var j=Math.floor(rnd()*(i+1)),t=cells[i];cells[i]=cells[j];cells[j]=t}
  var old={};coins.forEach(function(c){old[c.d.id]=c});coins=[];
  data.forEach(function(d,i){var q=cells[i%cells.length],o=old[d.id],ang=rnd()*6.283,sp=3+rnd()*6,L=layerOf(d.r),K=LAY[L];
    coins.push({d:d,x:(q[0]+.15+rnd()*.7)*cell,y:(q[1]+.15+rnd()*.7)*cell,L:L,s:(20+Math.max(0,(100-d.r))/100*12)*K.z,vx:Math.cos(ang)*sp*K.v,vy:Math.sin(ang)*sp*K.v,
      rot:(rnd()-.5)*.4,rs:(rnd()-.5)*.2,ph:rnd()*6.28,er:0,sp0:0,sharp:o?o.sharp:null,soft:o?o.soft:null,act:0,fz:0,rings:[],lr:-1e9})});
  coins.forEach(function(c){c.er=c.s/2+3;c.sp0=Math.sqrt(c.vx*c.vx+c.vy*c.vy);c.po=-sy()*PAR[c.L]});hz=titleRect();relax();
  coins.sort(function(a,b){return a.L-b.L});
  coins.forEach(function(c){if(c.sharp)return;
    if(!imgOf(c.d)){c.sharp=glyph(c.d.s,c.d.id);c.soft=blur(c.sharp,c);return}
    var im=new Image();im.onload=function(){var T=256,k=document.createElement('canvas');k.width=k.height=T;var x=k.getContext('2d');x.imageSmoothingEnabled=true;x.imageSmoothingQuality='high';
      var w=im.naturalWidth||T,h=im.naturalHeight||T,f=Math.min(T/w,T/h),dw=w*f,dh=h*f;c.nat=Math.max(w,h); /* keep the logo's own proportions, centred (never stretch) */
      if(w>T*2||h>T*2){var m=document.createElement('canvas');m.width=Math.round(w/2);m.height=Math.round(h/2);var mx2=m.getContext('2d');mx2.imageSmoothingQuality='high';mx2.drawImage(im,0,0,m.width,m.height);im=m}
      x.save();x.beginPath();x.arc(T/2,T/2,T/2,0,6.2832);x.clip();x.drawImage(im,(T-dw)/2,(T-dh)/2,dw,dh);x.restore();c.sharp=k;c.soft=blur(k,c)};
    im.onerror=function(){c.sharp=glyph(c.d.s,c.d.id);c.soft=blur(c.sharp,c)};im.src=imgOf(c.d)})}
function fmt(p){if(p==null)return'\u2013';var o=p>=1?{minimumFractionDigits:2,maximumFractionDigits:2}:p>=.01?{minimumFractionDigits:4,maximumFractionDigits:4}:{maximumSignificantDigits:4};
  return '$'+p.toLocaleString('en-US',o)}
function lang(){var l='en';try{l=localStorage.getItem('mer-lang')||document.documentElement.lang||'en'}catch(e){}return /^[a-z]{2}/.test(l)?l.slice(0,2):'en'}
function rel(v,u){try{return new Intl.RelativeTimeFormat(lang(),{numeric:'auto',style:'short'}).format(v,u)}catch(e){return v===0?'now':v+' '+u}}
var gid=0;
function spark(sp,up){if(sp.length<2)return'';var mn=Math.min.apply(0,sp),mxv=Math.max.apply(0,sp),w=170,h=46,pad=3,pts=sp.map(function(v,i){return [i/(sp.length-1)*w,pad+(1-(v-mn)/((mxv-mn)||1))*(h-2*pad)]});
  var line=pts.map(function(p,i){return(i?'L':'M')+p[0].toFixed(1)+' '+p[1].toFixed(1)}).join(' '),col=up?'#12a37f':'#e5484d',id='bgg'+(++gid),e=pts[pts.length-1];
  return '<svg viewBox="0 0 '+w+' '+h+'" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="'+id+'" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+col+'" stop-opacity=".28"/><stop offset="1" stop-color="'+col+'" stop-opacity="0"/></linearGradient></defs><path d="'+line+' L'+w+' '+h+' L0 '+h+'Z" fill="url(#'+id+')"/><path d="'+line+'" fill="none" stroke="'+col+'" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/><circle cx="'+e[0].toFixed(1)+'" cy="'+e[1].toFixed(1)+'" r="2.6" fill="'+col+'"/></svg>'}
function setTip(c){
  if(!c){tip.classList.remove('on');return}
  var d=c.d,up=(d.ch||0)>=0,im=imgOf(d)?'<img src="'+esc(imgOf(d))+'" alt="" referrerpolicy="no-referrer">':'';
  tip.innerHTML='<div class="h">'+im+'<div><b>'+esc(d.n)+'</b><span class="sy">'+esc(d.s)+'</span></div><span class="rk">#'+esc(d.r)+'</span></div><div class="pr">'+fmt(d.p)+'</div><div class="ch '+(up?'up':'dn')+'">'+(up?'\u25B2 ':'\u25BC ')+(d.ch==null?'\u2013':Math.abs(d.ch).toFixed(2)+'%')+' <span class="u">24h</span></div>'+spark(d.sp,up)+'<div class="lb"><span>'+esc(rel(-24,'hour'))+'</span><span>'+esc(rel(0,'second'))+'</span></div>';
  tip.classList.add('on')}
/* avoid the main panel (tabs + card) */
function mainRect(){var c=document.getElementById('bridgeCard');if(!c)return null;var r=c.getBoundingClientRect(),t=document.querySelector('.tabs'),tr=t?t.getBoundingClientRect():null;if(tr&&!(tr.width>0&&tr.height>0))tr=null;
  if(!(r.width>0&&r.height>0))return null;
  return {left:r.left,right:r.right,top:tr?Math.min(tr.top,r.top):r.top,bottom:r.bottom}}
function inMain(x,y){var m=mainRect();return !!m&&x>=m.left&&x<=m.right&&y>=m.top&&y<=m.bottom}
function place(c,tw,th,rr){
  var cr=mainRect(),M=10;
  function clampX(x){return Math.max(8,Math.min(W-tw-8,x))}function clampY(y){return Math.max(8,Math.min(H-th-8,y))}
  function hit(x,y){return cr&&x<cr.right+M&&x+tw>cr.left-M&&y<cr.bottom+M&&y+th>cr.top-M}
  var Y=c.y+c.po,left=[c.x-rr-tw,clampY(Y-th/2)],right=[c.x+rr,clampY(Y-th/2)],up=[clampX(c.x-tw/2),Y-rr-th],down=[clampX(c.x-tw/2),Y+rr];
  var cxm=cr?(cr.left+cr.right)/2:W/2,cym=cr?(cr.top+cr.bottom)/2:H/2;
  var side=c.x<cxm?[left,right]:[right,left],vert=Y<cym?[up,down]:[down,up],cand=side.concat(vert);
  for(var i=0;i<cand.length;i++){var p=cand[i];if(p[0]>=8&&p[0]+tw<=W-8&&p[1]>=8&&p[1]+th<=H-8&&!hit(p[0],p[1]))return p}
  for(i=0;i<cand.length;i++){p=[clampX(cand[i][0]),clampY(cand[i][1])];if(!hit(p[0],p[1]))return p}
  return [clampX(side[0][0]),clampY(side[0][1])]}
var idle=false;
function frame(t){
  var S=sy(),fd=Math.max(0,Math.min(1,(FADE1*H-S)/((FADE1-FADE0)*H))),fs=fd*fd*(3-2*fd);
  if(fs<=0){if(!idle){idle=true;cx.clearRect(0,0,W,H);if(active){active=null;setTip(null)}}requestAnimationFrame(frame);return}
  idle=false;
  var dt=Math.min(.05,(t-last)/1000||0);last=t;var d=dark(),dm=d?1.2:1,best=null,bd=1e9,k,c,dx,dy,dist;
  if(!reduce)collide(dt);
  cx.clearRect(0,0,W,H);
  hz=titleRect();
  for(k=0;k<coins.length;k++){c=coins[k];c.po=-S*PAR[c.L];if(!reduce)keepOut(c,false);c.kf=hz?Math.max(0,Math.min(1,(zoneDist(c.x,c.y+c.po)[0]-c.er+3-halo(c))/8)):1}
  var mr=mainRect();if(mr&&mx>=mr.left&&mx<=mr.right&&my>=mr.top&&my<=mr.bottom)mx=my=-9999;
  for(k=0;k<coins.length;k++){c=coins[k];if(!c.sharp||fs<.15||c.kf<.3)continue;
    if(mr&&c.x>mr.left&&c.x<mr.right&&c.y+c.po>mr.top&&c.y+c.po<mr.bottom)continue;
    dx=c.x-mx;dy=c.y+c.po-my;dist=Math.sqrt(dx*dx+dy*dy);var hit=c.s*.62+10;if(dist<hit&&dist<bd){bd=dist;best=c}}
  if(best!==active){active=best;setTip(active)}
  /* ripple rings (under the coins): thin lines that leave the hovered coin's edge and fade out */
  var ink=d?'196,174,255':'150,115,255'; /* lilac */
  cx.save();if(hz){cx.beginPath();cx.rect(0,0,W,H);cx.rect(hz.left,hz.top,hz.right-hz.left,hz.bottom-hz.top);cx.clip('evenodd')}
  for(k=0;k<coins.length;k++){c=coins[k];if(!c.rings.length)continue;
    for(var q=c.rings.length-1;q>=0;q--){var g=c.rings[q],u=(t-g.t)/RING_MS;if(u<0)continue;if(u>=1){c.rings.splice(q,1);continue}
      var eo=1-(1-u)*(1-u),al=RING_A*Math.pow(1-u,1.6)*Math.min(1,u/.1);
      cx.beginPath();cx.arc(c.x,c.y+c.po,g.r+2+RING_R*eo,0,6.2832);cx.lineWidth=.9*(1-u*.45);cx.strokeStyle='rgba('+ink+','+(al*fs).toFixed(3)+')';cx.stroke()}}
  cx.restore();
  for(k=0;k<coins.length;k++){c=coins[k];if(!c.sharp)continue;
    var isA=c===active;c.act+=((isA?1:0)-c.act)*.2;c.fz+=((isA?1:0)-c.fz)*.25;
    if(!reduce){var f=1-c.fz;c.x+=c.vx*dt*f;c.y+=c.vy*dt*f;c.rot+=c.rs*dt*f;var m=c.s*2;
      if(c.x<-m)c.x=W+m;else if(c.x>W+m)c.x=-m;if(S<30){if(c.y<-m)c.y=H+m;else if(c.y>H+m)c.y=-m}}
    dx=c.x-mx;dy=c.y+c.po-my;dist=Math.sqrt(dx*dx+dy*dy);var p=0;if(dist<R){p=1-dist/R;p=p*p*(3-2*p)}
    var e=c.act,base=c.s*(1+p*.35),T=Math.max(c.s*1.35,Math.min(76,c.s*2.7)),cap=c.nat?Math.max(c.s,c.nat/dpr):1e9,T=Math.min(T,cap),sz=base+(T-base)*e;c.er=(c.s+(T-c.s)*e)/2+3;var _=0,tilt=(Math.sin(t/2400+c.ph)*.08+c.rot)*(1-e);
    if(isA&&!reduce&&e>.85&&t-c.lr>RING_GAP){c.lr=t;c.rings.push({t:t,r:T/2},{t:t+RING_PAIR,r:T/2})}
    cx.save();if(e>.97){tilt=0;cx.translate(Math.round(c.x*dpr)/dpr,Math.round((c.y+c.po)*dpr)/dpr);sz=Math.round(sz*dpr)/dpr}else{cx.translate(c.x,c.y+c.po);cx.rotate(tilt)}
    var pp=Math.max(p,e);cx.globalAlpha=LAY[c.L].a*dm*(1-pp*.95)*fs*c.kf;cx.drawImage(c.soft,-sz*2,-sz*2,sz*4,sz*4);
    if(pp>.01){cx.globalAlpha=Math.min(1,pp*(.55+.6*e))*fs*c.kf;
      cx.shadowColor=d?'rgba(150,120,255,.55)':'rgba(70,40,170,.35)';cx.shadowBlur=12*pp;cx.shadowOffsetY=3*pp;cx.drawImage(c.sharp,-sz/2,-sz/2,sz,sz)}
    cx.restore();
    if(isA){var tw=tip.offsetWidth||196,th=tip.offsetHeight||150,P=place(c,tw,th,sz/2+10);tip.style.left=P[0].toFixed(0)+'px';tip.style.top=P[1].toFixed(0)+'px'}}
  requestAnimationFrame(frame)}
/* is the pointer over page "furniture" (anything with its own background, or interactive)? then ignore it */
function a(c){if(!c||c==='transparent')return 0;var m=c.match(/rgba?\(([^)]+)\)/);if(m){var p=m[1].split(/[ ,\/]+/);return p.length>3?parseFloat(p[3]):1}
  m=c.match(/\/\s*([\d.]+)(%?)\)/);if(m)return m[2]?parseFloat(m[1])/100:parseFloat(m[1]);return 1}
var INTER=/^(A|BUTTON|INPUT|SELECT|TEXTAREA|LABEL|SUMMARY|OPTION|SVG|IMG|VIDEO)$/i;
function covered(el){
  for(var n=el;n&&n!==document.body&&n!==document.documentElement;n=n.parentElement){
    if(INTER.test(n.tagName)||n.isContentEditable)return true;
    var cs=getComputedStyle(n);
    if(a(cs.backgroundColor)>.05||cs.backgroundImage!=='none'||(cs.backdropFilter&&cs.backdropFilter!=='none'))return true;
    if(cs.position==='fixed'&&n.tagName!=='CANVAS')return true}
  return false}
var raf=0,lx=0,ly=0,ltarget=null,lcov=false;
function pm(e){if(e.pointerType==='touch')return;lx=e.clientX;ly=e.clientY;
  if(e.target!==ltarget){ltarget=e.target;lcov=covered(ltarget)}
  /* over the main card (or any furniture): the coins behind it must not react at all */
  if(lcov||inMain(lx,ly)){mx=my=-9999;return}
  mx=lx;my=ly}
addEventListener('pointermove',pm,{passive:true});
addEventListener('scroll',function(){if(mx<-999)return;if(!raf)raf=requestAnimationFrame(function(){raf=0;var el=document.elementFromPoint(lx,ly);if(inMain(lx,ly)||(el&&covered(el)))mx=my=-9999})},{passive:true});
document.addEventListener('pointerleave',function(){mx=my=-9999});addEventListener('blur',function(){mx=my=-9999});
addEventListener('resize',function(){if(data.length)build()});
getData(function(d){data=d;build();if(!running){running=true;requestAnimationFrame(frame)}});
/* live prices: refresh numbers in place every 2 min while the tab is visible (no rebuild, coins keep moving) */
function refresh(){
  if(document.hidden)return;
  fetch(API).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(j){
    var n=slim(j);if(!n.length)return;var m={};n.forEach(function(x){m[x.id]=x});
    coins.forEach(function(c){var x=m[c.d.id];if(x){c.d.p=x.p;c.d.ch=x.ch;c.d.sp=x.sp}});
    try{localStorage.setItem(KEY,JSON.stringify({t:Date.now(),d:n}))}catch(e){}
    if(active)setTip(active)}).catch(function(){})}
setInterval(refresh,120000);
document.addEventListener('visibilitychange',function(){if(!document.hidden){var t=0;try{t=JSON.parse(localStorage.getItem(KEY)||'{}').t||0}catch(e){}if(Date.now()-t>120000)refresh()}});
})();
