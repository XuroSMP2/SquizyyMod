// Sternenhimmel und Spiralgalaxie, einmal gezeichnet. Fester Startwert, damit der Himmel immer gleich aussieht.
(() => {
  let seed = 42;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const dot = (c, x, y, size, color, alpha) => {
    c.globalAlpha = alpha; c.fillStyle = color;
    c.fillRect(x, y, size, size);
  };
  const stars = document.getElementById('stars'), galaxy = document.getElementById('galaxy');

  function sky() {
    stars.width = innerWidth; stars.height = innerHeight;
    const c = stars.getContext('2d');
    seed = 42;
    for (let i = 0; i < innerWidth * innerHeight / 2600; i++)
      dot(c, random() * stars.width, random() * stars.height, random() < .04 ? 3 : random() < .2 ? 2 : 1,
        ['#ffffff', '#ffffff', '#cdb8ff', '#9fd0ff', '#ffc2ef'][random() * 5 | 0], .25 + random() * .7);
  }

  const size = galaxy.width = galaxy.height = 1100, mid = size / 2;
  const c = galaxy.getContext('2d');
  const core = c.createRadialGradient(mid, mid, 0, mid, mid, mid * .42);
  core.addColorStop(0, '#fff4ffdd'); core.addColorStop(.12, '#ff9be699'); core.addColorStop(.45, '#7b3bd655'); core.addColorStop(1, '#00000000');
  c.fillStyle = core; c.fillRect(0, 0, size, size);
  for (let i = 0; i < 9000; i++) {
    const t = random() ** .8, spread = (random() - .5) * (random() - .5) * 2.6;
    const angle = (i % 3) * Math.PI * 2 / 3 + t * 5.2 + spread, radius = t * mid * .95 + (random() - .5) * 26;
    dot(c, mid + Math.cos(angle) * radius, mid + Math.sin(angle) * radius, random() < .03 ? 4 : random() < .25 ? 2 : 1.4,
      t < .25 ? '#ffd9f6' : random() < .5 ? '#b07cff' : random() < .5 ? '#ff6fd8' : '#6f9bff', (1 - t * .75) * (.35 + random() * .65));
  }

  sky();
  let width = innerWidth;
  addEventListener('resize', () => { if (innerWidth !== width) { width = innerWidth; sky(); } });
})();
