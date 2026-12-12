(() => {
  const C = window.MYLOFT || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  const yr = $("#yr"); if (yr) yr.textContent = new Date().getFullYear();
  const waText = encodeURIComponent("Hallo MYLOFT, ich habe eine Frage: ");
  $$(".js-wa").forEach((a) => { a.href = C.whatsapp ? `https://wa.me/${C.whatsapp}?text=${waText}` : C.instagram || "#"; a.target = "_blank"; a.rel = "noopener"; });

  // Hero-Video (wenn in config.js hinterlegt)
  const hm = $("#heroMedia");
  if (hm && C.heroVideo && !reduce && !(navigator.connection && navigator.connection.saveData)) {
    const img = $("img", hm), v = document.createElement("video");
    v.muted = true; v.loop = true; v.playsInline = true; v.autoplay = true; v.preload = "metadata";
    v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
    v.poster = img.currentSrc || img.src;
    v.src = innerWidth < 700 && C.heroVideoMobile ? C.heroVideoMobile : C.heroVideo;
    v.addEventListener("playing", () => { img.style.visibility = "hidden"; }, { once: true });
    hm.appendChild(v);
  }
  // Videos in der Galerie nur abspielen, wenn sichtbar
  const vio = new IntersectionObserver((es) => es.forEach((e) => e.isIntersecting ? e.target.play().catch(() => {}) : e.target.pause()), { threshold: .2 });
  $$("video[data-inview]").forEach((v) => vio.observe(v));

  // Mobile Navigation
  const mnav = $(".mnav");
  $(".burger")?.addEventListener("click", () => mnav.classList.add("open"));
  $(".mnav__close")?.addEventListener("click", () => mnav.classList.remove("open"));
  $$(".mnav a").forEach((a) => a.addEventListener("click", () => mnav.classList.remove("open")));

  // Header: über dem Hero transparent, danach hell
  const hdr = $(".header"), hero = $(".hero");
  let lastY = 0;
  const onScroll = (y) => {
    const past = hero ? y > hero.offsetHeight - 70 : y > 10;
    hdr.classList.toggle("is-scrolled", past);
    if (y > 700 && y > lastY + 2 && !mnav.classList.contains("open")) hdr.classList.add("is-hidden");
    if (y < lastY - 2 || y < 700) hdr.classList.remove("is-hidden");
    lastY = y;
  };

  // Weiches Scrollen
  if (window.Lenis && !reduce) {
    const lenis = new Lenis({ duration: 1.0, smoothWheel: true });
    lenis.on("scroll", (e) => onScroll(e.scroll));
    const raf = (t) => { lenis.raf(t); requestAnimationFrame(raf); };
    requestAnimationFrame(raf);
    $$('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
      const id = a.getAttribute("href"); if (id.length < 2) return;
      const el = $(id); if (!el) return; e.preventDefault(); lenis.scrollTo(el, { offset: id === "#top" ? 0 : -60 });
    }));
    window.__lenis = lenis;
  } else addEventListener("scroll", () => onScroll(scrollY), { passive: true });
  onScroll(scrollY);

  // Bilder sanft einblenden
  const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" });
  $$(".fade").forEach((el) => io.observe(el));
})();
