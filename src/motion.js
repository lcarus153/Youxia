'use strict';

// All motion is local. A spring keeps its live position and velocity when retargeted.
const Motion = (() => {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const small = matchMedia('(max-width: 680px)');
  const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
  const resistance = (x, span) => (0.5 * x * span) / (span + 0.5 * Math.abs(x));
  const project = (x, speed) => x + speed * 0.18;

  function spring(start, draw, response = 0.32) {
    let x = start, v = 0, target = x, frame = 0, last = 0, loss = 1, done, tolerance = 0.04;
    const frequency = (2 * Math.PI) / response;
    const signal = (value) => {
      x = value;
      draw(x);
    };
    function stop() {
      cancelAnimationFrame(frame);
      frame = 0;
      done = undefined;
    }
    function set(value) {
      stop();
      v = 0;
      target = value;
      signal(value);
    }
    function advance(now) {
      const dt = Math.min(0.08, Math.max(0, (now - last) / 1000));
      last = now;
      // Analytic solution for critical and under-damping. No frame-rate-dependent lerp.
      const dx = x - target, a = loss * frequency, b = v + a * dx;
      const w = frequency * Math.sqrt(Math.max(0, 1 - loss * loss));
      const exp = Math.exp(-a * dt);
      const c = Math.cos(w * dt), s = w ? Math.sin(w * dt) / w : dt;
      const displacement = exp * (dx * c + b * s);
      v = exp * (v * c - (a * b + w * w * dx) * s);
      if (reduced.matches || (Math.abs(displacement) < tolerance && Math.abs(v) < 14 * tolerance)) {
        const finish = done;
        set(target);
        finish?.();
      } else {
        signal(target + displacement);
        frame = requestAnimationFrame(advance);
      }
    }
    function to(value, { speed = v, damping = 1, finish, precision = 0.04 } = {}) {
      if (reduced.matches || (value === x && !speed)) {
        set(value);
        finish?.();
        return;
      }
      target = value;
      loss = damping;
      tolerance = precision;
      v = speed;
      done = finish;
      if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(advance);
      }
    }
    return { set, to, stop, get value() { return x; }, get active() { return !!frame; },
      get target() { return target; }, get velocity() { return v; } };
  }

  function navigation(nav) {
    const marker = nav.querySelector('.cursor');
    let left = 0, top = 0;
    const draw = () => { marker.style.transform = 'translate3d(' + left + 'px,' + top + 'px,0)'; };
    const x = spring(0, (n) => { left = n; draw(); }, 0.26);
    const y = spring(0, (n) => { top = n; draw(); }, 0.26);
    function update(animate = true) {
      const active = nav.querySelector('[aria-current]');
      if (!active || !active.offsetWidth) return;
      const mode = animate && marker.style.width ? 'to' : 'set';
      marker.style.width = active.offsetWidth + 'px';
      marker.style.height = active.offsetHeight + 'px';
      x[mode](active.offsetLeft);
      y[mode](active.offsetTop);
    }
    const resize = new ResizeObserver(() => update(false));
    resize.observe(nav);
    nav.querySelectorAll('button').forEach((el) => resize.observe(el));
    return update;
  }

  function trackVelocity() {
    let samples = [];
    return (point, time) => {
      samples = samples.filter((sample) => time - sample.time < 95);
      samples.push({ point, time });
      const first = samples[0];
      return (1000 * (point - first.point)) / Math.max(12, time - first.time);
    };
  }

  function shelf(rail, previous, next, initial) {
    const row = rail.firstElementChild;
    let drag, preventClick = false;
    const max = () => Math.max(0, rail.scrollWidth - rail.clientWidth);
    const pitch = () => row.children[1]?.offsetLeft - row.firstElementChild?.offsetLeft || rail.clientWidth;
    const snap = (n) => clamp(Math.round(n / pitch()) * pitch(), 0, max());
    const controls = () => {
      const at = rail.scrollLeft;
      previous.disabled = at < 1;
      next.disabled = at >= max() - 1;
    };
    const position = spring(initial, (x) => {
      const within = clamp(x, 0, max());
      rail.scrollLeft = within;
      row.style.transform = x === within ? '' : 'translateX(' + (within - x) + 'px)';
      controls();
    }, 0.28);
    const show = (sign) => {
      const start = position.active ? position.target : rail.scrollLeft;
      if (!position.active) position.set(start);
      const step = Math.max(1, Math.round(rail.clientWidth / pitch())) * pitch();
      position.to(snap(start + sign * step));
    };
    next.addEventListener('click', () => show(1));
    previous.addEventListener('click', () => show(-1));
    rail.addEventListener('scroll', controls, { passive: true });
    rail.addEventListener('wheel', () => {
      if (position.active) position.set(rail.scrollLeft);
    }, { passive: true });
    rail.addEventListener('keydown', (e) => {
      const keys = ['ArrowRight', 'ArrowLeft', 'Home', 'End'];
      if (!keys.includes(e.key) || e.altKey || e.ctrlKey || e.metaKey) return;
      const cards = Array.from(row.children);
      const current = cards.indexOf(e.target);
      const index = e.key === 'Home' ? 0 : e.key === 'End' ? cards.length - 1
        : clamp(current + (e.key === 'ArrowRight' ? 1 : -1), 0, cards.length - 1);
      e.preventDefault();
      cards[index]?.focus({ preventScroll: true });
      if (!position.active) position.set(rail.scrollLeft);
      if (cards[index].offsetLeft < rail.scrollLeft || index === 0) position.to(cards[index].offsetLeft);
      else if (cards[index].offsetLeft + cards[index].offsetWidth > rail.scrollLeft + rail.clientWidth) {
        position.to(clamp(cards[index].offsetLeft + cards[index].offsetWidth - rail.clientWidth, 0, max()));
      } else if (position.active) position.set(rail.scrollLeft);
    });
    rail.addEventListener('pointerdown', (e) => {
      if (!e.isPrimary || e.button !== 0 || !max()) return;
      preventClick = false;
      const at = position.active ? position.value : rail.scrollLeft;
      position.set(at);
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, at, speed: trackVelocity(), moved: false };
      drag.speed(e.clientX, e.timeStamp);
    });
    rail.addEventListener('pointermove', (e) => {
      if (drag?.id !== e.pointerId) return;
      const dx = e.clientX - drag.x;
      const dy = e.clientY - drag.y;
      if (!drag.moved) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) return;
        if (Math.abs(dy) > Math.abs(dx)) { drag = null; return; }
        rail.setPointerCapture(e.pointerId);
        drag.moved = preventClick = true;
        rail.classList.add('scrubbing');
      }
      drag.speed(e.clientX, e.timeStamp);
      const n = drag.at - dx, limit = clamp(n, 0, max());
      position.set(reduced.matches ? limit : limit + resistance(n - limit, rail.clientWidth * 0.3));
    });
    function release(e) {
      if (drag?.id !== e.pointerId) return;
      const gesture = drag;
      drag = null;
      if (!gesture.moved) return;
      rail.classList.remove('scrubbing');
      const speed = e.type === 'pointerup'
        ? clamp(-gesture.speed(e.clientX, e.timeStamp), -3400, 3400) : 0;
      const target = snap(project(position.value, speed));
      position.to(target, { speed: clamp(speed, -2300, 2300), damping: Math.abs(speed) > 240 ? 0.86 : 1 });
    }
    rail.addEventListener('pointerup', release);
    rail.addEventListener('pointercancel', release);
    rail.addEventListener('lostpointercapture', release);
    rail.addEventListener('pointerleave', () => { if (!drag?.moved) drag = null; });
    rail.addEventListener('click', (e) => {
      if (!preventClick || e.detail === 0) return;
      preventClick = false;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    position.set(clamp(initial, 0, max()));
    const resize = new ResizeObserver(() => {
      if (drag) return;
      position.set(clamp(rail.scrollLeft, 0, max()));
    });
    resize.observe(rail);
    return () => { resize.disconnect(); position.stop(); };
  }

  // The native dialog owns focus trapping, keyboard dismissal and focus restoration.
  function sheet(el) {
    let anchor, returnTo, gesture, closing = false, bottom = false, travel = 60;
    document.addEventListener('click', (e) => {
      if (el.open) return;
      const source = e.target.closest('button, a');
      anchor = source?.getBoundingClientRect();
      returnTo = source?.id ? '#' + CSS.escape(source.id) :
        source?.dataset.open ? '[data-open="' + CSS.escape(source.dataset.open) + '"]' : null;
    }, true);
    const render = (distance) => {
      if (!el.open) return;
      const scale = clamp(distance / travel, 0, 1);
      el.style.transform = bottom
        ? 'translate3d(0,' + distance + 'px,0)'
        : 'scale(' + (1 - scale * 0.055) + ')';
      el.style.opacity = String(1 - (bottom ? 0.12 : 1) * scale);
      el.style.setProperty('--veil', String(1 - scale));
    };
    const position = spring(0, render, 0.218);
    function measure() {
      bottom = small.matches;
      travel = bottom ? el.offsetHeight + 1 : 60;
    }
    function enter(fresh) {
      measure();
      if (fresh) {
        const r = el.getBoundingClientRect();
        const origin = (axis, size) => clamp(anchor[axis] + anchor[size] / 2 - r[axis], 0, r[size]) + 'px';
        el.style.transformOrigin = anchor ? origin('left', 'width') + ' ' + origin('top', 'height') : 'center';
        position.set(reduced.matches ? 0 : travel);
      }
      if (fresh || closing) position.to(0);
      closing = false;
    }
    function close(speed = position.velocity) {
      if (!el.open || closing) return;
      measure();
      closing = true;
      position.to(travel, {
        speed, precision: bottom ? 4 : 1.8, finish() {
          if (closing) el.close();
        },
      });
    }
    el.addEventListener('close', () => {
      if (el.open) return;
      closing = false;
      gesture = null;
      position.stop();
      for (const name of ['transform-origin', 'transform', 'opacity', '--veil']) el.style.removeProperty(name);
      if (returnTo && document.activeElement === document.body) {
        document.querySelector(returnTo)?.focus({ preventScroll: true });
      }
    });
    el.addEventListener('cancel', (e) => { e.preventDefault(); close(); });
    el.addEventListener('pointerdown', (e) => {
      if (!small.matches || !e.isPrimary || e.button !== 0 || !e.target.closest('.grab')) return;
      measure();
      closing = false;
      position.stop();
      el.setPointerCapture(e.pointerId);
      gesture = { id: e.pointerId, y: e.clientY, at: position.value, speed: trackVelocity() };
      gesture.speed(e.clientY, e.timeStamp);
    });
    el.addEventListener('pointermove', (e) => {
      if (gesture?.id !== e.pointerId) return;
      const n = gesture.at + e.clientY - gesture.y;
      gesture.speed(e.clientY, e.timeStamp);
      position.set(n < 0 ? resistance(n, 36) : n);
    });
    function release(e) {
      if (gesture?.id !== e.pointerId) return;
      const speed = e.type === 'pointerup' ? clamp(gesture.speed(e.clientY, e.timeStamp), -1500, 1500) : 0;
      gesture = null;
      if (e.type === 'pointerup' && project(position.value, speed) > Math.min(el.offsetHeight * 0.3, 130)) {
        close(speed);
      } else position.to(0, { speed, damping: Math.abs(speed) > 200 ? 0.86 : 1 });
    }
    el.addEventListener('pointerup', release);
    el.addEventListener('pointercancel', release);
    el.addEventListener('lostpointercapture', release);
    return { enter, close };
  }
  return { navigation, shelf, sheet };
})();
