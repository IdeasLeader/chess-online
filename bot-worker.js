importScripts('engine.js');
onmessage=function(e){postMessage({m:botMove(e.data.s,e.data.lv),id:e.data.id})};
