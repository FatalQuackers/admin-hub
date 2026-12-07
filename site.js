/* Admin Hub by RUSHED site: live-looking hero, moving mini map, reveal on scroll. */
{
  try { window.lucide && window.lucide.createIcons(); } catch (e) { /* icons are decorative */ }
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const rand = (a, b) => a + Math.floor(Math.random() * (b - a + 1));

  // hero: six servers whose player dots fill and empty like the real panel
  const names = ["US East 1", "EU West 1", "Asia SE 1", "US West 1", "EU Central 1", "Oceania 1"];
  const box = document.getElementById("hero-servers");
  const servers = names.map((n, i) => ({ n, max: 24, count: [22, 17, 12, 19, 9, 14][i], flag: i === 0 ? 5 : i === 3 ? 11 : -1, staff: i === 1 }));
  const drawServers = () => {
    box.innerHTML = servers.map((s) => {
      let dots = "";
      for (let k = 0; k < s.max; k++) dots += `<i class="${k === 0 && s.staff ? "staff" : k === s.flag ? "flag" : k < s.count ? "on" : ""}"></i>`;
      return `<div class="srv ${s.flag >= 0 ? "rep" : ""}"><div class="srv-top"><span>${s.n}</span><span>${s.count}/${s.max}</span></div><div class="srv-dots">${dots}</div></div>`;
    }).join("");
    document.getElementById("hero-count").textContent = servers.reduce((n, s) => n + s.count, 0);
  };
  drawServers();
  if (!reduce) setInterval(() => {
    const s = servers[rand(0, servers.length - 1)];
    s.count = Math.max(6, Math.min(s.max, s.count + (Math.random() < 0.55 ? 1 : -1)));
    if (s.flag >= s.count) s.flag = s.count - 1;
    drawServers();
  }, 1100);

  // mini map: dots wander between rooftops
  const g = document.getElementById("mini-dots");
  const roofs = [[20, 18, 90, 70], [128, 22, 70, 60], [216, 16, 100, 74], [334, 20, 76, 66], [428, 18, 72, 72], [20, 118, 80, 80], [118, 124, 96, 70], [232, 120, 70, 80], [320, 126, 94, 68], [432, 120, 68, 78]];
  const pt = () => { const r = roofs[rand(0, roofs.length - 1)]; return [r[0] + 8 + Math.random() * (r[2] - 16), r[1] + 8 + Math.random() * (r[3] - 16)]; };
  const dots = Array.from({ length: 16 }, (_, i) => ({ p: pt(), flag: i === 3, staff: i === 9 }));
  g.innerHTML = dots.map((d) => `<g class="mdot" style="transform:translate(${d.p[0]}px,${d.p[1]}px)">${d.flag ? `<circle r="9" fill="none" stroke="#ff5a5f" stroke-width="2" opacity=".6"/>` : ""}<circle r="5.5" fill="${d.flag ? "#ff5a5f" : d.staff ? "#6c47ff" : "#d6d9e0"}" stroke="#15171b" stroke-width="2"/></g>`).join("");
  const els = [...g.children];
  if (!reduce) setInterval(() => {
    dots.forEach((d, i) => {
      if (Math.random() < (d.flag ? 0.9 : 0.45)) { d.p = d.flag ? [20 + Math.random() * 480, 20 + Math.random() * 180] : pt(); els[i].style.transform = `translate(${d.p[0]}px,${d.p[1]}px)`; }
    });
  }, 1200);

  // reveal blocks as they scroll into view
  const targets = document.querySelectorAll(".sec-head, .card, .safe-list li, details, .strip-in");
  if ("IntersectionObserver" in window && !reduce) {
    const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
    targets.forEach((el) => {
      const sibs = [...el.parentElement.children].filter((c) => c.matches(".card, li, details"));
      el.style.setProperty("--d", `${Math.max(0, Math.min(sibs.indexOf(el), 5)) * 0.06}s`);
      el.classList.add("reveal");
      io.observe(el);
    });
  }
}
