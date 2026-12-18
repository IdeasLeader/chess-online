// Chess rules + bot. Shared by the browser and the server.
var VAL={P:100,N:320,B:330,R:500,Q:900,K:0};
function R(i){return i>>3}function F(i){return i&7}function ok(r,f){return r>=0&&r<8&&f>=0&&f<8}
function start(){var b=Array(64).fill(null),back='RNBQKBNR';
 for(var f=0;f<8;f++){b[f]='b'+back[f];b[8+f]='bP';b[48+f]='wP';b[56+f]='w'+back[f]}
 return{b:b,turn:'w',c:{wK:1,wQ:1,bK:1,bQ:1},ep:-1}}
var KN=[[1,2],[2,1],[-1,2],[-2,1],[1,-2],[2,-1],[-1,-2],[-2,-1]],KG=[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]];
function attacked(b,sq,by){var r=R(sq),f=F(sq),pr=by==='w'?r+1:r-1;
 for(var df=-1;df<=1;df+=2)if(ok(pr,f+df)&&b[pr*8+f+df]===by+'P')return true;
 for(var k of KN)if(ok(r+k[0],f+k[1])&&b[(r+k[0])*8+f+k[1]]===by+'N')return true;
 for(var d of KG){var dr=d[0],dc=d[1];if(ok(r+dr,f+dc)&&b[(r+dr)*8+f+dc]===by+'K')return true;
  var diag=dr&&dc,rr=r+dr,ff=f+dc;
  while(ok(rr,ff)){var p=b[rr*8+ff];if(p){if(p[0]===by&&(p[1]==='Q'||p[1]===(diag?'B':'R')))return true;break}rr+=dr;ff+=dc}}
 return false}
function pseudo(s){var b=s.b,turn=s.turn,c=s.c,ep=s.ep,out=[],en=turn==='w'?'b':'w';
 for(var i=0;i<64;i++){var p=b[i];if(!p||p[0]!==turn)continue;var t=p[1],r=R(i),f=F(i);
  var add=function(to,x){var m={from:i,to:to};if(x)for(var k in x)m[k]=x[k];out.push(m)};
  if(t==='P'){var d=turn==='w'?-1:1,st=turn==='w'?6:1,last=turn==='w'?0:7;
   if(ok(r+d,f)&&!b[(r+d)*8+f]){add((r+d)*8+f,{promo:r+d===last});
    if(r===st&&!b[(r+2*d)*8+f])add((r+2*d)*8+f,{dbl:true})}
   for(var df=-1;df<=1;df+=2){if(!ok(r+d,f+df))continue;var to=(r+d)*8+f+df;
    if(b[to]&&b[to][0]===en)add(to,{promo:r+d===last});else if(to===ep)add(to,{ep:true})}}
  else if(t==='N'||t==='K'){for(var k of(t==='N'?KN:KG)){if(!ok(r+k[0],f+k[1]))continue;var to2=(r+k[0])*8+f+k[1];if(!b[to2]||b[to2][0]===en)add(to2)}
   if(t==='K'){var row=turn==='w'?56:0;
    if(i===row+4&&!attacked(b,i,en)){
     if(c[turn+'K']&&!b[row+5]&&!b[row+6]&&b[row+7]===turn+'R'&&!attacked(b,row+5,en))add(row+6,{castle:'K'});
     if(c[turn+'Q']&&!b[row+3]&&!b[row+2]&&!b[row+1]&&b[row]===turn+'R'&&!attacked(b,row+3,en))add(row+2,{castle:'Q'})}}}
  else{var dirs=[];if(t!=='B')dirs.push([1,0],[-1,0],[0,1],[0,-1]);if(t!=='R')dirs.push([1,1],[1,-1],[-1,1],[-1,-1]);
   for(var dd of dirs){var rr=r+dd[0],ff=f+dd[1];while(ok(rr,ff)){var to3=rr*8+ff;if(!b[to3])add(to3);else{if(b[to3][0]===en)add(to3);break}rr+=dd[0];ff+=dd[1]}}}}
 return out}
function apply(s,m){var b=s.b.slice(),p=b[m.from],c=Object.assign({},s.c);
 b[m.to]=m.promo?s.turn+(m.pp||'Q'):p;b[m.from]=null;
 if(m.ep)b[m.to+(s.turn==='w'?8:-8)]=null;
 if(m.castle==='K'){b[m.to-1]=b[m.to+1];b[m.to+1]=null}
 if(m.castle==='Q'){b[m.to+1]=b[m.to-2];b[m.to-2]=null}
 if(p[1]==='K'){c[s.turn+'K']=0;c[s.turn+'Q']=0}
 [[0,'bQ'],[7,'bK'],[56,'wQ'],[63,'wK']].forEach(function(x){if(m.from===x[0]||m.to===x[0])c[x[1]]=0});
 return{b:b,turn:s.turn==='w'?'b':'w',c:c,ep:m.dbl?(m.from+m.to)/2:-1}}
function legal(s){var en=s.turn==='w'?'b':'w';
 return pseudo(s).filter(function(m){var n=apply(s,m);return!attacked(n.b,n.b.indexOf(s.turn+'K'),en)})}
function inCheck(s){return attacked(s.b,s.b.indexOf(s.turn+'K'),s.turn==='w'?'b':'w')}
function evalS(s){var v=0;for(var i=0;i<64;i++){var p=s.b[i];if(!p)continue;var x=VAL[p[1]];
  var cr=3.5-Math.abs(R(i)-3.5),cf=3.5-Math.abs(F(i)-3.5);
  if(p[1]==='P')x+=(p[0]==='w'?6-R(i):R(i)-1)*6+cf*3;else if(p[1]!=='K')x+=(cr+cf)*3;
  v+=p[0]==='w'?x:-x}return v}
function order(s,ms){ms.forEach(function(m){m.o=(s.b[m.to]?VAL[s.b[m.to][1]]*10-VAL[s.b[m.from][1]]:0)+(m.promo?8000:0)});return ms.sort(function(a,b){return b.o-a.o})}
function search(s,d,a,b){var ms=legal(s);
 if(!ms.length)return inCheck(s)?(s.turn==='w'?-99999-d:99999+d):0;
 if(!d)return evalS(s);order(s,ms);var best,m;
 if(s.turn==='w'){best=-Infinity;for(m of ms){best=Math.max(best,search(apply(s,m),d-1,a,b));a=Math.max(a,best);if(a>=b)break}return best}
 best=Infinity;for(m of ms){best=Math.min(best,search(apply(s,m),d-1,a,b));b=Math.min(b,best);if(a>=b)break}return best}
var LEVELS=[{d:0,r:1},{d:1,r:.4},{d:2,r:.12},{d:3,r:0},{d:4,r:0}];
function botMove(s,lv){var L=LEVELS[lv],ms=legal(s);if(!ms.length)return null;
 if(Math.random()<L.r)return ms[Math.random()*ms.length|0];
 var w=s.turn==='w',bm=ms[0],bv=w?-Infinity:Infinity,noise=lv<4?16:0;order(s,ms);
 for(var m of ms){var c=apply(s,m),v=noise?search(c,L.d-1,-Infinity,Infinity)+(Math.random()-.5)*noise:search(c,L.d-1,w?bv:-Infinity,w?Infinity:bv);
  if(w?v>bv:v<bv){bv=v;bm=m}}
 return bm}
function san(s,m){var p=s.b[m.from][1],capt=s.b[m.to]||m.ep,t,sq=function(i){return 'abcdefgh'[F(i)]+(8-R(i))};
 if(m.castle)t=m.castle==='K'?'O-O':'O-O-O';
 else{var dis='';if(p!=='P'){var o=legal(s).filter(function(x){return x.to===m.to&&x.from!==m.from&&s.b[x.from]===s.b[m.from]});
   if(o.length)dis=o.some(function(x){return F(x.from)===F(m.from)})?(o.some(function(x){return R(x.from)===R(m.from)})?sq(m.from):String(8-R(m.from))):'abcdefgh'[F(m.from)]}
  t=(p==='P'?(capt?'abcdefgh'[F(m.from)]:''):p+dis)+(capt?'x':'')+sq(m.to)+(m.promo?'='+(m.pp||'Q'):'')}
 var n=apply(s,m);if(inCheck(n))t+=legal(n).length?'+':'#';return t}
if(typeof module!=='undefined')module.exports={start:start,legal:legal,apply:apply,inCheck:inCheck,san:san,botMove:botMove};
