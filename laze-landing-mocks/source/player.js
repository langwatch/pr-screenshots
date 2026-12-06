
// A tiny script player: steps run in order, each awaits; loops when 'loop' is set.
window.sleep = ms => new Promise(r => setTimeout(r, ms));
window.h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
window.AV = {
  ivo:'<div class="av" style="background:#3c6df0">I</div>',
  ana:'<div class="av" style="background:#e0567a">A</div>',
  sofie:'<img class="av" src="assets/sofie.webp">', tom:'<img class="av" src="assets/tom.webp">', mara:'<img class="av" src="assets/mara.webp">',
  cc:'<div class="av" style="background:#d97757"><svg width="16" height="16" viewBox="0 0 24 24" fill="#fff"><path d="M12 2l2.2 6.6L21 9l-5.4 4.1L17.6 20 12 16l-5.6 4 2-6.9L3 9l6.8-.4z"/></svg></div>',
  ads:'<div class="av" style="background:#0a66c2">in</div>',
  pa:'<div class="av" style="background:#f9bd2b;color:#1d1626">P</div>',
  deploy:'<div class="av" style="background:#2fb67c">D</div>',
};
window.msg = (who, name, text, {agent=false, t='09:41'}={}) => h('<div class="msg">'+AV[who]+'<div><div class="who">'+name+(agent?'<span class="agent-badge">AGENT</span>':'')+'<span class="t">'+t+'</span></div><div class="body">'+text+'</div></div></div>');
window.typingMsg = (who) => h('<div class="msg">'+AV[who]+'<div class="typing"><i></i><i></i><i></i></div></div>');
window.typeInto = async (el, text, speed=28) => { el.textContent=''; for (const c of text) { el.textContent += c; await sleep(speed); } };
window.whenSeen = (el, fn, threshold=.35) => { let started=false; new IntersectionObserver(es=>es.forEach(e=>{ if(e.isIntersecting && !started){ started=true; fn(); } }),{threshold}).observe(el); };
window.scrollIntoMsgs = (box) => { while (box.scrollHeight > box.clientHeight && box.children.length > 1) box.firstElementChild.remove(); };
document.addEventListener('DOMContentLoaded',()=>{ document.querySelectorAll('.reveal').forEach(el=>whenSeen(el,()=>el.classList.add('in'),.15)); });
