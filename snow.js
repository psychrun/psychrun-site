/* psychrun.com seasonal snow.
   To switch the snow and the season's greeting off, set SNOW_ON to false.
   The snow command on the homepage can still turn it on for a visitor. */
const SNOW_ON = true;

(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timer = null;
  function flake() {
    if (document.hidden || document.querySelectorAll('.flake').length > 40) return;
    const f = document.createElement('span'), r = Math.random();
    f.className = 'flake'; f.textContent = r < .45 ? '❄' : r < .8 ? '*' : '·';
    f.style.left = Math.random() * 94 + 'vw';
    f.style.fontSize = (9 + Math.random() * 11) + 'px';
    f.style.opacity = (.35 + Math.random() * .5).toFixed(2);
    f.style.setProperty('--drift', (Math.random() * 60 - 30).toFixed(0) + 'px');
    f.style.animationDuration = (9 + Math.random() * 9) + 's';
    document.body.append(f);
    f.addEventListener('animationend', () => f.remove());
  }
  const snow = {
    reduce,
    get on() { return !!timer; },
    start() { if (!timer && !reduce) timer = setInterval(flake, 420); return !!timer; },
    stop() { clearInterval(timer); timer = null; document.querySelectorAll('.flake').forEach(f => f.remove()); }
  };
  window.psychrunSnow = snow;
  if (SNOW_ON) { document.documentElement.classList.add('season'); snow.start(); }
})();
