import { useLayoutEffect, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import "./motion.css";

const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const fine = matchMedia("(hover: hover) and (pointer:fine)");
const ease = "cubic-bezier(.18,.78,.24,1)";
const active = new Set();
function play(node, frames, duration, delay = 0) {
  if (!node?.animate || reduced.matches) return;
  const a = node.animate(frames, {
    duration,
    delay,
    easing: ease,
    fill: "backwards",
  });
  active.add(a);
  a.finished.then(
    () => active.delete(a),
    () => active.delete(a),
  );
  return a;
}

const revealTargets =
  ".grid article,.posters button,.recentRow button,.faq>div,.footCols>div,.helpPage .guide section,.aboutEnd>*,.kitLine";
export function useStoreMotion(page, panel) {
  const pending = useRef(null);
  useEffect(() => {
    const root = document.documentElement;
    let last, frame;
    function measure() {
      frame = 0;
      const ratio = Math.max(
        0,
        Math.min(1, scrollY / Math.max(1, root.scrollHeight - innerHeight)),
      );
      root.style.setProperty("--read", ratio);
      root.classList.toggle("scrolled", scrollY > 16);
    }
    const scroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const resize = new ResizeObserver(scroll);
    resize.observe(document.body);
    window.addEventListener("scroll", scroll, { passive: true });
    function reset() {
      if (!last) return;
      for (const key of ["--px", "--py"]) last.style.removeProperty(key);
      last = null;
    }
    function hover(e) {
      if (reduced.matches || !fine.matches || e.pointerType !== "mouse") return;
      const target = e.target.closest(
        ".hero:not(.stopped),.tile,.posters button,.itemPhoto",
      );
      if (target !== last) reset();
      if (!target) return;
      last = target;
      const r = target.getBoundingClientRect();
      target.style.setProperty("--px", (e.clientX - r.left) / r.width - 0.5);
      target.style.setProperty("--py", (e.clientY - r.top) / r.height - 0.5);
    }
    function stop() {
      reset();
      if (reduced.matches) for (const a of active) a.cancel();
    }
    reduced.addEventListener("change", stop);
    document.addEventListener("pointermove", hover, { passive: true });
    document.addEventListener("pointerleave", reset);
    window.addEventListener("blur", reset);
    return () => {
      resize.disconnect();
      cancelAnimationFrame(frame);
      reduced.removeEventListener("change", stop);
      document.removeEventListener("pointermove", hover);
      document.removeEventListener("pointerleave", reset);
      window.removeEventListener("blur", reset);
      window.removeEventListener("scroll", scroll);
    };
  }, []);

  useLayoutEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        let order = 0;
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const node = entry.target;
          observer.unobserve(node);
          node.dataset.shown = "true";
          if (reduced.matches || node.contains(document.activeElement))
            continue;
          const delay = (order++ % 4) * 52;
          play(
            node,
            [
              { opacity: 0, transform: "translateY(26px) scale(.985)" },
              { opacity: 1, transform: "none" },
            ],
            560,
            delay,
          );
          const img = node.querySelector(".image img");
          if (img) play(img, [{ scale: "1.09" }, { scale: "1" }], 760, delay);
        }
      },
      { rootMargin: "0px 0px 24px 0px" },
    );
    document.querySelectorAll(revealTargets).forEach((el) => {
      if (!el.dataset.shown) observer.observe(el);
    });
    return () => observer.disconnect();
  }, [page]);

  useLayoutEffect(() => {
    const previous = pending.current;
    pending.current = null;
    if (!previous || reduced.matches) return;
    const cards = [...document.querySelectorAll(".grid article")];
    const measurements = cards.map((el) => [
      el,
      el.getBoundingClientRect(),
      previous.get(el.dataset.sku),
    ]);
    for (const [el, now, old] of measurements) {
      if (!old || now.top > innerHeight || now.bottom < 0) continue;
      const x = old.left - now.left,
        y = old.top - now.top;
      if (Math.abs(x) + Math.abs(y) < 2) continue;
      const near = Math.abs(y) < innerHeight;
      play(
        el,
        [
          {
            transform: near
              ? "translate(" + x + "px," + y + "px)"
              : "translateY(32px)",
            opacity: near ? 0.7 : 0,
          },
          { transform: "none", opacity: 1 },
        ],
        480,
      );
    }
  }, [page]);

  useLayoutEffect(() => {
    if (!panel || reduced.matches) return;
    if (document.querySelector(".flyingProduct"))
      document.querySelector(".shade")?.classList.add("fromProduct");
    const entries = document.querySelectorAll(
      ".panel .line,.panel .ticket,.panel .menu>*,.panel .accountLinks button,.panel .matrix .pickLink",
    );
    entries.forEach((node, i) =>
      play(
        node,
        [
          { opacity: 0, transform: "translateX(24px)" },
          { opacity: 1, transform: "none" },
        ],
        380,
        70 + Math.min(i, 5) * 42,
      ),
    );
  }, [panel]);

  return function measureGrid() {
    if (!reduced.matches)
      pending.current = new Map(
        [...document.querySelectorAll(".grid article")].map((el) => [
          el.dataset.sku,
          el.getBoundingClientRect(),
        ]),
      );
  };
}

export function enterProduct(id, navigate) {
  const from = document.querySelector(
    '.grid article[data-sku="' + id + '"] .image img',
  );
  if (
    !document.startViewTransition ||
    reduced.matches ||
    !from ||
    document.querySelector(".shade") ||
    !inView(from)
  )
    return navigate();
  from.style.viewTransitionName = "mono-product";
  let image;
  const transition = document.startViewTransition(() => {
    flushSync(navigate);
    from.style.removeProperty("view-transition-name");
    image = document.querySelector(".itemPhoto img");
    if (image) image.style.viewTransitionName = "mono-product";
  });
  transition.finished.finally(() => {
    from.style.removeProperty("view-transition-name");
    image?.style.removeProperty("view-transition-name");
  });
}
function inView(el) {
  const rect = el.getBoundingClientRect();
  return rect.bottom > 65 && rect.top < innerHeight;
}
export function animateAdd(id) {
  if (reduced.matches) return;
  const src =
    document.querySelector('.grid article[data-sku="' + id + '"] .image img') ||
    document.querySelector(".itemPhoto img");
  const bag = document.querySelector(".cartIcon");
  if (!src || !bag || !inView(src) || document.querySelector(".shade")) return;
  const a = src.getBoundingClientRect(),
    b = bag.getBoundingClientRect();
  const x = a.left + a.width / 2,
    y = Math.min(innerHeight - 40, Math.max(80, a.top + a.height / 2));
  const dx = b.left + b.width / 2 - x,
    dy = b.top + b.height / 2 - y;
  const ghost = new Image();
  ghost.alt = "";
  ghost.src = src.currentSrc || src.src;
  ghost.className = "flyingProduct";
  ghost.style.left = x - 36 + "px";
  ghost.style.top = y - 36 + "px";
  document.body.appendChild(ghost);
  const animation = play(
    ghost,
    [
      { transform: "scale(.6)", opacity: 0 },
      { transform: "translate(0,-20px) scale(1)", opacity: 1, offset: 0.12 },
      {
        transform:
          "translate(" +
          dx * 0.56 +
          "px," +
          Math.min(-36, dy * 0.65) +
          "px) scale(.8)",
        opacity: 1,
        offset: 0.58,
      },
      {
        transform: "translate(" + dx + "px," + dy + "px) scale(.15)",
        opacity: 0,
      },
    ],
    540,
  );
  if (!animation) {
    ghost.remove();
    return;
  }
  animation.effect.updateTiming({ easing: "cubic-bezier(.4,0,.55,1)" });
  animation.finished.then(
    () => ghost.remove(),
    () => ghost.remove(),
  );
}

export function moveIndicator(from, to) {
  if (!from || !to || from === to || reduced.matches) return;
  const a = from.getBoundingClientRect(),
    b = to.getBoundingClientRect();
  if (!b.width || Math.abs(a.top - b.top) > 10) return;
  play(
    to,
    [
      {
        transform:
          "translateX(" +
          (a.left - b.left) +
          "px) scaleX(" +
          a.width / b.width +
          ")",
      },
      { transform: "none" },
    ],
    390,
  );
}
