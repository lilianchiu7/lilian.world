
// 12-11 17:34 / 17:39 she: "no words on top of the product". Every hint, nudge and toast goes into the hanging card's line, nothing floats over the scene
(function(){const h=document.getElementById('wsHint'),st=document.getElementById('steps');if(!h||!st)return;
const H={Shape:'Pick a shape to start',Skin:'Pick a color for the skin',Fill:'Pick what goes inside',Dip:'Dip it in the wax',Dry:'Blow on it until it sets',Decorate:'Add toppings on top',Squeeze:'Give it a squeeze'};
let cur=null,base='',tmr=0;
const show=t=>{h.textContent='';const[a,b]=String(t||'').split('\n');h.append(a||'');if(b){const s=document.createElement('small');s.textContent=b;h.append(s)}};
const onStep=()=>{const o=st.querySelector('b.on'),k=o?o.textContent.trim():'';if(k===cur)return;cur=k;base=H[k]||'';clearTimeout(tmr);show(base)};
new MutationObserver(onStep).observe(st,{childList:true,subtree:true,attributes:true});onStep();
window.__cardSay=(t,ms)=>{onStep();clearTimeout(tmr);show(t);if(ms)tmr=setTimeout(()=>show(base),ms)};})();
