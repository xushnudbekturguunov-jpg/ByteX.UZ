/* ============================================================
   BYTEX — Turgunov Xushnudbek · Shaxsiy portfolio
   Premium interaktiv mantiq
   ============================================================ */

(() => {
  "use strict";

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

  /* Hujjat tayyor (script defer) — bo'limlar ro'yxati */
  const sections = $$("main section[id]");

  /* ============================================================
     TEXNOLOGIYALAR (haqiqiy SVG ikonkalar)
     ============================================================ */
  const GROUPS = [
    {
      name: "Frontend", color: "#00f5a0", icon: "i-layers",
      skills: [
        { icon: "b-html5", name: "HTML5", level: 95 },
        { icon: "b-css3", name: "CSS3", level: 92 },
        { icon: "b-javascript", name: "JavaScript", level: 90 },
        { icon: "b-react", name: "React", level: 85 },
        { icon: "b-tailwindcss", name: "Tailwind CSS", level: 88 },
      ],
    },
    {
      name: "Backend", color: "#00d978", icon: "i-server",
      skills: [
        { icon: "b-nodedotjs", name: "Node.js", level: 85 },
        { icon: "b-python", name: "Python", level: 88 },
        { icon: "b-express", name: "Express", level: 82 },
        { icon: "b-postgresql", name: "PostgreSQL", level: 80 },
        { icon: "b-mongodb", name: "MongoDB", level: 78 },
      ],
    },
    {
      name: "AI & ML", color: "#74ffb6", icon: "i-brain",
      skills: [
        { icon: "b-openai", name: "OpenAI API", level: 92 },
        { icon: "i-sparkles", name: "Prompt Engineering", level: 90 },
        { icon: "i-brain", name: "AI / ML", level: 85 },
        { icon: "i-bot", name: "Avtomatlashtirish", level: 87 },
        { icon: "b-fastapi", name: "FastAPI", level: 80 },
      ],
    },
    {
      name: "Tools & Vibe", color: "#afffd3", icon: "i-sparkles",
      skills: [
        { icon: "b-git", name: "Git", level: 88 },
        { icon: "b-github", name: "GitHub", level: 90 },
        { icon: "b-figma", name: "Figma", level: 80 },
        { icon: "b-docker", name: "Docker", level: 72 },
        { icon: "i-sparkles", name: "Vibe Coding", level: 99 },
      ],
    },
  ];

  const grid = $("#skillsGrid");
  if (grid) {
    grid.innerHTML = GROUPS.map((g) => `
      <div class="skill-group reveal" style="--gc:${g.color}">
        <div class="skill-group-band"></div>
        <div class="skill-group-head">
          <div class="sg-icon"><svg class="icon"><use href="#${g.icon}"/></svg></div>
          <div><h3>${g.name}</h3><span>${g.skills.length} ta texnologiya</span></div>
        </div>
        <div class="skill-list">
          ${g.skills.map((s) => `
            <div class="skill-item">
              <div class="skill-top">
                <svg class="icon ${s.icon.startsWith("b-") ? s.icon : ""}"${s.icon.startsWith("i-") ? ` style="color:${g.color}"` : ""}><use href="#${s.icon}"/></svg>
                <b>${s.name}</b><span>${s.level}%</span>
              </div>
              <div class="skill-bar"><i style="--lv:${s.level}%"></i></div>
            </div>`).join("")}
        </div>
      </div>`).join("");
  }

  /* ============================================================
     SO'ZLARNI BO'LIB (split text) — elementlarni saqlab, gradient so'zni himoya qiladi
     ============================================================ */
  function splitWords(el) {
    let idx = 0;
    const splitTextNode = (node, gradient) => {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach((chunk) => {
        if (!chunk) return;
        if (!chunk.trim()) { frag.appendChild(document.createTextNode(chunk)); return; }
        const wrap = document.createElement("span");
        wrap.className = "w";
        const inner = document.createElement("span");
        inner.textContent = chunk;
        if (gradient) inner.classList.add("g");
        inner.style.transitionDelay = `${idx++ * 55}ms`;
        wrap.appendChild(inner);
        frag.appendChild(wrap);
      });
      node.replaceWith(frag);
    };
    const walk = (node, gradient) => {
      [...node.childNodes].forEach((child) => {
        if (child.nodeType === Node.TEXT_NODE) splitTextNode(child, gradient);
        else if (child.nodeType === Node.ELEMENT_NODE && child.tagName !== "BR") {
          walk(child, gradient || child.classList.contains("g"));
          child.classList.remove("g");
        }
      });
    };
    walk(el, false);
  }
  $$("[data-split]").forEach(splitWords);

  /* ============================================================
     PRELOADER
     ============================================================ */
  const preloader = $("#preloader");
  const preBar = $("#preloaderBar");
  let progress = 0;

  const tick = setInterval(() => {
    progress = Math.min(92, progress + Math.random() * 22 + 8);
    if (preBar) preBar.style.width = progress + "%";
  }, 180);

  function finishLoad() {
    clearInterval(tick);
    if (preBar) preBar.style.width = "100%";
    setTimeout(() => {
      preloader?.classList.add("done");
      document.body.classList.remove("preload");
      $$(".hero-name, .section-title").forEach((el) => el.classList.add("go"));
      $$(".hero .reveal").forEach((el) => el.classList.add("visible"));
      setTimeout(() => preloader?.remove(), 700);
    }, 350);
  }
  if (document.readyState === "complete") finishLoad();
  else window.addEventListener("load", finishLoad);
  setTimeout(finishLoad, 3500); // zaxira

  /* ============================================================
     TYPEWRITER
     ============================================================ */
  const twEl = $("#typewriter");
  if (twEl && !reduceMotion) {
    const ROLES = ["AI Mutaxassis", "Full-Stack Dasturchi", "Vibe Coder", "Bytex Asoschisi"];
    let ri = 0, ci = 0, del = false;
    (function type() {
      const word = ROLES[ri];
      twEl.textContent = word.slice(0, ci);
      let d = del ? 38 : 82;
      if (!del && ci === word.length) { d = 1700; del = true; }
      else if (del && ci === 0) { del = false; ri = (ri + 1) % ROLES.length; d = 350; }
      else ci += del ? -1 : 1;
      setTimeout(type, d);
    })();
  } else if (twEl) {
    twEl.textContent = "AI Mutaxassis · Full-Stack · Vibe Coder";
  }

  /* ============================================================
     REVEAL + STATISTIKA
     ============================================================ */
  /* Hisoblagich — rAF'siz, setInterval bilan ishlaydi (har qanday muhitda) */
  function animateCount(el) {
    if (el.dataset.done) return;
    el.dataset.done = "1";
    const target = +el.dataset.count;
    const dur = 1400;
    const t0 = performance.now();
    const id = setInterval(() => {
      const p = Math.min(1, (performance.now() - t0) / dur);
      el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3)));
      if (p >= 1) clearInterval(id);
    }, 32);
  }

  function reveal(el) {
    if (!el || el.classList.contains("visible")) return;
    el.classList.add("visible");
    $$("[data-count]", el).forEach(animateCount);
  }
  function revealAll() {
    $$(".reveal").forEach(reveal);
    $$(".section-title").forEach((el) => el.classList.add("go"));
    $(".hero-name")?.classList.add("go");
  }

  /* data-delay → --d (ketma-ket chiqish effekti) */
  $$("[data-delay]").forEach((el) => el.style.setProperty("--d", el.dataset.delay + "ms"));

  let ioFired = false;
  let io = null;
  if ("IntersectionObserver" in window) {
    io = new IntersectionObserver((entries) => {
      ioFired = true;
      entries.forEach((en) => { if (en.isIntersecting) { reveal(en.target); io.unobserve(en.target); } });
    }, { threshold: 0.12, rootMargin: "0px 0px -60px 0px" });

    $$(".reveal").forEach((el) => io.observe(el));

    const titleIO = new IntersectionObserver((entries) => {
      ioFired = true;
      entries.forEach((en) => { if (en.isIntersecting) { en.target.classList.add("go"); titleIO.unobserve(en.target); } });
    }, { threshold: 0.3 });
    $$(".section-title").forEach((el) => titleIO.observe(el));
  } else {
    revealAll();
  }

  /* Xavfsizlik tarmog'i: IO ishlamasa ham hech qanday kontent yashirilmaydi */
  setTimeout(() => {
    if (!ioFired) { revealAll(); return; }
    $$(".reveal:not(.visible)").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.top < window.innerHeight * 1.3 && r.bottom > -100) reveal(el);
    });
  }, 1600);

  // Hero hisoblagichlari (preloader ortidan)
  setTimeout(() => $$(".hero [data-count]").forEach(animateCount), 900);

  /* ============================================================
     SCROLL: progress + nav holati + indicator
     ============================================================ */
  const progressBar = $("#scrollProgress");
  const nav = $("#nav");
  const indicator = $("#navIndicator");

  function onScroll() {
    const y = window.scrollY;
    /* avval o'qish (bo'limlar joylashuvi), keyin yozish — layout thrash yo'q */
    updateActiveLink();
    const h = document.documentElement.scrollHeight - window.innerHeight;
    if (progressBar) progressBar.style.width = (h > 0 ? (y / h) * 100 : 0) + "%";
    nav?.classList.toggle("scrolled", y > 12);
  }
  /* skroll hodisasi allaqachon kadr bilan sinxron — qo'shimcha rAF shart emas */
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  function moveIndicator() {
    if (!indicator) return;
    const active = $(".nav-link.active");
    if (!active || window.innerWidth <= 940) { indicator.classList.remove("on"); return; }
    const p = active.parentElement.getBoundingClientRect();
    const r = active.getBoundingClientRect();
    indicator.style.width = r.width + "px";
    indicator.style.transform = `translateX(${r.left - p.left}px)`;
    indicator.classList.add("on");
  }

  /* ============================================================
     NAVIGATSIYA
     ============================================================ */
  const burger = $("#navBurger");
  const navLinks = $("#navLinks");

  burger?.addEventListener("click", () => {
    const open = navLinks.classList.toggle("open");
    burger.setAttribute("aria-expanded", String(open));
  });
  $$(".nav-link").forEach((a) => a.addEventListener("click", () => {
    navLinks.classList.remove("open");
    burger?.setAttribute("aria-expanded", "false");
  }));

  function updateActiveLink() {
    const probe = window.scrollY + window.innerHeight * 0.34;
    let current = sections[0];
    for (const s of sections) {
      if (s.offsetTop <= probe) current = s;
    }
    if (!current) return;
    $$(".nav-link").forEach((l) => l.classList.toggle("active", l.getAttribute("href") === `#${current.id}`));
    moveIndicator();
  }
  updateActiveLink();
  window.addEventListener("hashchange", updateActiveLink);

  window.addEventListener("resize", moveIndicator);
  setTimeout(moveIndicator, 200);

  /* ============================================================
     CUSTOM CURSOR (faqat desktop)
     ============================================================ */
  if (finePointer && !reduceMotion) {
    const dot = $("#cursorDot");
    const ring = $("#cursorRing");
    if (dot && ring) {
      document.body.classList.add("has-cursor");
      /* rAF'siz: CSS transition orqali yumshoq kuzatuv effekti */
      window.addEventListener("mousemove", (e) => {
        const { clientX: x, clientY: y } = e;
        dot.style.transform = `translate(${x}px, ${y}px) translate(-50%,-50%)`;
        ring.style.transform = `translate(${x}px, ${y}px) translate(-50%,-50%)`;
      }, { passive: true });
      document.addEventListener("mouseover", (e) => {
        if (e.target.closest("a, button, summary, .skill-group, .service-card, .project-card"))
          ring.classList.add("hover");
      });
      document.addEventListener("mouseout", (e) => {
        if (e.target.closest("a, button, summary, .skill-group, .service-card, .project-card"))
          ring.classList.remove("hover");
      });
      document.addEventListener("mouseleave", () => { dot.style.opacity = 0; ring.style.opacity = 0; });
      document.addEventListener("mouseenter", () => { dot.style.opacity = 1; ring.style.opacity = 1; });
    }
  }

  /* ============================================================
     PHOTO 3D PARALLAX
     ============================================================ */
  const frame = $("#photoFrame");
  if (frame && finePointer && !reduceMotion) {
    const parent = frame.parentElement;
    parent.addEventListener("mousemove", (e) => {
      const r = parent.getBoundingClientRect();
      const x = (e.clientX - r.left) / r.width - 0.5;
      const y = (e.clientY - r.top) / r.height - 0.5;
      frame.style.animation = "none";
      frame.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 14}deg) translateY(-8px)`;
    });
    parent.addEventListener("mouseleave", () => {
      frame.style.transform = "";
      frame.style.animation = "";
    });
  }

  /* ============================================================
     FAQ — bitta vaqtda bitta ochiq
     ============================================================ */
  const faqs = $$(".faq-item");
  faqs.forEach((d) => d.addEventListener("toggle", () => {
    if (d.open) faqs.forEach((o) => { if (o !== d) o.open = false; });
  }));

  /* ============================================================
     BUTTON MAGNETIK EFFEKTI
     ============================================================ */
  if (finePointer && !reduceMotion) {
    $$(".btn").forEach((btn) => {
      btn.addEventListener("mousemove", (e) => {
        const r = btn.getBoundingClientRect();
        const x = e.clientX - r.left - r.width / 2;
        const y = e.clientY - r.top - r.height / 2;
        btn.style.transform = `translate(${x * 0.14}px, ${y * 0.22 - 3}px)`;
      });
      btn.addEventListener("mouseleave", () => { btn.style.transform = ""; });
    });
  }

  /* ============================================================
     YIL
     ============================================================ */
  const y = $("#year");
  if (y) y.textContent = new Date().getFullYear();

  /* ============================================================
     Klavatura navigatsiyasi
     ============================================================ */
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && navLinks?.classList.contains("open")) {
      navLinks.classList.remove("open");
      burger?.setAttribute("aria-expanded", "false");
      burger?.focus();
    }
  });
})();