(() => {
  const C = window.MYLOFT || {};
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  // Jahr + WhatsApp
  const yr = $("#yr"); if (yr) yr.textContent = new Date().getFullYear();
  const waText = encodeURIComponent("Hallo MY Loft, ich habe eine Frage: ");
  $$(".js-wa").forEach((a) => {
    if (C.whatsapp) { a.href = `https://wa.me/${C.whatsapp}?text=${waText}`; a.target = "_blank"; }
    else { a.href = C.instagram || "#"; a.target = "_blank"; }
  });

  // Mobile Nav
  const mnav = $(".mnav");
  $(".burger")?.addEventListener("click", () => mnav.classList.add("open"));
  $(".mnav__close")?.addEventListener("click", () => mnav.classList.remove("open"));
  $$(".mnav a").forEach((a) => a.addEventListener("click", () => mnav.classList.remove("open")));

  // Header verhalten
  const hdr = $(".header"), hdrBook = $("#hdrBook");
  let lastY = 0;
  const onScroll = (y) => {
    hdr.classList.toggle("is-scrolled", y > 40);
    hdr.classList.toggle("is-hidden", y > 400 && y > lastY && !mnav.classList.contains("open"));
    if (hdrBook) hdrBook.style.display = y > 600 && innerWidth >= 900 ? "inline-flex" : "none";
    lastY = y;
  };

  // Ohne GSAP: alles sichtbar
  if (!window.gsap) { document.documentElement.classList.add("no-js"); $(".loader")?.remove(); addEventListener("scroll", () => onScroll(scrollY)); return; }
  gsap.registerPlugin(ScrollTrigger);

  // Smooth Scroll
  let lenis;
  if (window.Lenis && !reduce) {
    lenis = new Lenis({ duration: 1.15, smoothWheel: true });
    lenis.on("scroll", (e) => { ScrollTrigger.update(); onScroll(e.scroll); });
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    $$('a[href^="#"]').forEach((a) => a.addEventListener("click", (e) => {
      const id = a.getAttribute("href"); if (id.length < 2) return;
      const el = $(id); if (!el) return; e.preventDefault(); lenis.scrollTo(el, { offset: -70 });
    }));
  } else addEventListener("scroll", () => onScroll(scrollY));
  window.__lenis = lenis;

  // Wörter splitten
  $$(".split-words").forEach((el) => {
    const walk = (node) => [...node.childNodes].map((n) => {
      if (n.nodeType === 3) return n.textContent.split(/(\s+)/).map((w) => w.trim() ? `<span class="line" style="display:inline-block"><span style="display:inline-block">${w}</span></span>` : w).join("");
      const tag = n.tagName.toLowerCase();
      return `<${tag}>${walk(n)}</${tag}>`;
    }).join("");
    el.innerHTML = walk(el);
  });

  // Preloader + Hero
  const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
  tl.to(".loader__word span", { y: 0, duration: 1, stagger: .12 })
    .to(".loader__bar", { width: "100%", duration: .9, ease: "power2.inOut" }, "<.1")
    .to(".loader__word span", { y: "-110%", duration: .7, stagger: .06, ease: "expo.in" }, "+=.15")
    .to(".loader", { clipPath: "inset(0 0 100% 0)", duration: 1, ease: "expo.inOut" }, "-=.2")
    .set(".loader", { display: "none" })
    .from(".hero__title .line > span", { yPercent: 110, duration: 1.3, stagger: .1 }, "-=.55")
    .from(".hero .reveal", { y: 24, opacity: 0, duration: 1, stagger: .08 }, "-=1")
    .from(".hero__media", { clipPath: "inset(18% 8% 0 8%)", duration: 1.6, ease: "expo.inOut" }, "-=1.1")
    .from(".header__in", { y: -30, opacity: 0, duration: .8 }, "-=1.2");
  if (reduce) tl.progress(1);

  // Reveals
  $$(".reveal").forEach((el) => {
    if (el.closest(".hero")) return;
    gsap.from(el, { y: 36, opacity: 0, duration: 1.1, ease: "expo.out", scrollTrigger: { trigger: el, start: "top 88%" } });
  });
  $$(".split-words").forEach((el) => {
    gsap.from($$(".line > span", el), { yPercent: 110, duration: 1.1, ease: "expo.out", stagger: .05, scrollTrigger: { trigger: el, start: "top 85%" } });
  });
  $$(".reveal-img").forEach((el) => {
    if (el.closest(".hero")) return;
    gsap.from(el, { clipPath: "inset(100% 0 0 0)", duration: 1.5, ease: "expo.inOut", scrollTrigger: { trigger: el, start: "top 80%" } });
  });
  // Parallax
  $$("[data-speed]").forEach((el) => {
    const s = parseFloat(el.dataset.speed);
    gsap.fromTo(el, { yPercent: -s * 50 }, { yPercent: s * 50, ease: "none", scrollTrigger: { trigger: el.parentElement, scrub: true } });
  });
  // Zähler
  $$("[data-count]").forEach((el) => {
    const o = { v: 0 };
    gsap.to(o, { v: +el.dataset.count, duration: 2, ease: "power3.out", scrollTrigger: { trigger: el, start: "top 90%" }, onUpdate: () => el.textContent = Math.round(o.v) });
  });
  // Horizontale Galerie
  const track = $(".gallery__track");
  if (track) {
    const dist = () => Math.max(0, track.scrollWidth - innerWidth + 40);
    gsap.to(track, { x: () => -dist(), ease: "none", scrollTrigger: { trigger: ".gallery", start: "top top", end: () => "+=" + dist(), pin: true, scrub: 1, invalidateOnRefresh: true } });
  }
  // Use-Case Karten gestaffelt
  gsap.from(".case", { y: 60, opacity: 0, duration: 1, ease: "expo.out", stagger: .08, scrollTrigger: { trigger: ".cases", start: "top 85%" } });

  // Cursor
  const cur = $(".cursor");
  if (cur && matchMedia("(hover: hover) and (pointer: fine)").matches) {
    const xTo = gsap.quickTo(cur, "x", { duration: .35, ease: "power3" }), yTo = gsap.quickTo(cur, "y", { duration: .35, ease: "power3" });
    addEventListener("mousemove", (e) => { xTo(e.clientX); yTo(e.clientY); });
    $$("a, button, .gallery__item, .time, .day, .chip").forEach((el) => {
      el.addEventListener("mouseenter", () => cur.classList.add("big"));
      el.addEventListener("mouseleave", () => cur.classList.remove("big"));
    });
  }
  // Magnetische Buttons
  $$(".btn").forEach((b) => {
    if (!matchMedia("(hover: hover)").matches) return;
    b.addEventListener("mousemove", (e) => { const r = b.getBoundingClientRect(); gsap.to(b, { x: (e.clientX - r.left - r.width / 2) * .18, y: (e.clientY - r.top - r.height / 2) * .25, duration: .4 }); });
    b.addEventListener("mouseleave", () => gsap.to(b, { x: 0, y: 0, duration: .6, ease: "elastic.out(1,.4)" }));
  });
  addEventListener("load", () => ScrollTrigger.refresh());
})();
