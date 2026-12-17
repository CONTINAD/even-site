// Odometer: each digit is a column of 0-9 that rolls to its value. Tabular figures.
export function odometer(el, { stagger = 55, dur = 900 } = {}) {
  el.classList.add('odo');
  let cur = '', ghost = '';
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
        // a dash sits above 0, so a fresh column rolls in from the ghost, not from a flash of 0
        const dash = document.createElement('span'); dash.className = 'odo-gd'; dash.innerHTML = '<i></i>'; strip.appendChild(dash);
        for (let d = 0; d <= 9; d++) { const s = document.createElement('span'); s.textContent = d; strip.appendChild(s); }
        col.appendChild(strip);
        vis.appendChild(col);
        const g = ghost[i];
        const old = prev[i] ? +(prev[i].dataset.v || 0) : /\d/.test(g || '') ? +g : -1;
        strip.style.transform = `translateY(${-(old + 1)}em)`;
        col.dataset.v = ch;
        strip.style.transitionDelay = `${(str.length - i) * stagger}ms`;
        strip.style.transitionDuration = `${dur}ms`;
        // read the column's value when the frame lands, not the closed-over ch: a same-shape set()
        // inside these two frames retargets the strip, and this write must not undo it
        requestAnimationFrame(() => requestAnimationFrame(() => { strip.style.transform = `translateY(${-(+col.dataset.v + 1)}em)`; }));
      } else {
        const s = document.createElement('span');
        s.className = 'odo-ch';
        s.textContent = ch;
        vis.appendChild(s);
      }
    });
  }
  // same shape as what is showing: keep the columns and only move their strips. A CSS transition
  // picks up from where each strip is right now, so a value typed mid-roll turns the digits around
  // instead of snapping them back to the last target first (interrupt-ui rule 1)
  function retarget(str, instant) {
    const vis = el.querySelector('.odo-vis:not(.odo-ghost)');
    if (!vis) return false;
    const kids = [...vis.children];
    if (kids.length !== str.length) return false;
    for (let i = 0; i < str.length; i++) {
      const isCol = kids[i].classList.contains('odo-col');
      if (/\d/.test(str[i]) !== isCol) return false;
      if (!isCol && kids[i].textContent !== str[i]) return false;
    }
    const live = el.querySelector('.sr');
    if (live) live.textContent = str;
    kids.forEach((col, i) => {
      if (!col.classList.contains('odo-col')) return;
      const strip = col.firstChild;
      col.dataset.v = str[i];
      // a shorter lead-in than a fresh roll: the digits are already moving
      strip.style.transitionDelay = instant ? '0ms' : `${Math.round((str.length - i) * stagger * 0.4)}ms`;
      strip.style.transitionDuration = instant ? '0ms' : `${dur}ms`;
      strip.style.transform = `translateY(${-(+str[i] + 1)}em)`;
    });
    return true;
  }
  return {
    set(str, { instant = false } = {}) {
      str = String(str);
      if (str === cur) return;
      if (cur && retarget(str, instant)) { cur = str; return; }
      // keep columns aligned with the previous value when the shape matches
      if (cur.length !== str.length) el.textContent = '';
      cur = str;
      render(str);
      if (instant) el.querySelectorAll('.odo-strip').forEach((s) => { s.style.transitionDuration = '0ms'; s.style.transitionDelay = '0ms'; });
    },
    clear(text = '') { cur = ''; ghost = ''; el.textContent = text; },
    // a dim placeholder in the same dot-matrix face; the next set() rolls out of it
    ghost(str, label = '') {
      cur = ''; ghost = str; el.textContent = '';
      const vis = document.createElement('span');
      vis.className = 'odo-vis odo-ghost'; vis.setAttribute('aria-hidden', 'true');
      // digits stay digits; each '-' is a digit-wide bar, the same slot a rolled digit will fill
      vis.innerHTML = [...str].map((ch) => (ch === '-' ? '<span class="odo-ch odo-gd"><i></i></span>' : `<span class="odo-ch">${ch}</span>`)).join('');
      const sr = document.createElement('span'); sr.className = 'sr'; sr.textContent = label;
      el.append(sr, vis);
    },
    get value() { return cur; },
  };
}
