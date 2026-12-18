/* Anonymous page counts with GoatCounter (no cookies, no names, no student IDs).
   To turn on: put your GoatCounter code below, e.g. 'ai-kmutnb' for https://ai-kmutnb.goatcounter.com */
(function(){
  var CODE = '';
  if (!CODE || location.hostname === 'localhost' || location.protocol === 'file:') return;
  var path = function(){ return location.pathname + (location.hash || ''); };
  window.goatcounter = { path: path };
  var s = document.createElement('script');
  s.async = true; s.src = 'https://gc.zgo.at/count.js';
  s.setAttribute('data-goatcounter', 'https://' + CODE + '.goatcounter.com/count');
  document.head.appendChild(s);
  var last = path();
  addEventListener('hashchange', function(){
    var p = path(); if (p === last || !window.goatcounter.count) return; last = p;
    window.goatcounter.count({ path: p });
  });
})();
