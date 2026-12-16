// Odometer: each digit is a column of 0-9 that rolls to its value. Tabular figures.
export function odometer(el, { stagger = 55, dur = 900 } = {}) {
  el.classList.add('odo');
  let cur = '';
  function render(str) {
    const prev = el.querySelectorAll('.odo-col');
    el.textContent = '';
    const live = document.createElement('span');
    live.className = 'sr';
    live.textContent = str;
    el.appendChild(live);
    const vis = document.createElement('span');
    vis.className = 'odo-vis';
    vis.setAttribute('aria-hidden', 'true');
    el.appendChild(vis);
    [...str].forEach((ch, i) => {
      if (/\d/.test(ch)) {
        const col = document.createElement('span');
        col.className = 'odo-col';
        const strip = document.createElement('span');
        strip.className = 'odo-strip';
        for (let d = 0; d <= 9; d++) { const s = document.createElement('span'); s.textContent = d; strip.appendChild(s); }
        col.appendChild(strip);
        vis.appendChild(col);
        const old = prev[i] ? +(prev[i].dataset.v || 0) : 0;
        strip.style.transform = `translateY(${-old * 10}%)`;
        col.dataset.v = ch;
        strip.style.transitionDelay = `${(str.length - i) * stagger}ms`;
        strip.style.transitionDuration = `${dur}ms`;
        requestAnimationFrame(() => requestAnimationFrame(() => { strip.style.transform = `translateY(${-ch * 10}%)`; }));
      } else {
        const s = document.createElement('span');
        s.className = 'odo-ch';
        s.textContent = ch;
        vis.appendChild(s);
      }
    });
  }
  return {
    set(str, { instant = false } = {}) {
      str = String(str);
      if (str === cur) return;
      // keep columns aligned with the previous value when the shape matches
      if (cur.length !== str.length) el.textContent = '';
      cur = str;
      render(str);
      if (instant) el.querySelectorAll('.odo-strip').forEach((s) => { s.style.transitionDuration = '0ms'; s.style.transitionDelay = '0ms'; });
    },
    clear(text = '') { cur = ''; el.textContent = text; },
    get value() { return cur; },
  };
}
