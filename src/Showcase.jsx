import React, { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, Play } from "lucide-react";
import { catalog, money } from "./catalog";

const photos = [3, 7, 9, 10];
const labels = [
  "Tai nghe trùm tai",
  "Đồng hồ thông minh",
  "Tai nghe không dây",
  "Máy ảnh kỹ thuật số",
];
export default function Showcase({ open, blocked }) {
  const [index, select] = useState(0);
  const [paused, pause] = useState(false);
  const [reduced, reduce] = useState(
    () => matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [hidden, hide] = useState(document.hidden);
  const touch = useRef(null);
  const stage = useRef(null);
  const [offscreen, away] = useState(false);
  const [direction, turn] = useState(0);
  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) =>
      away(!entry.isIntersecting),
    );
    observer.observe(stage.current);
    return () => observer.disconnect();
  }, []);
  const current = catalog[index];
  const move = (step) => {
    turn(step);
    select((i) => (i + step + photos.length) % photos.length);
  };
  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const change = () => reduce(media.matches);
    const visibility = () => hide(document.hidden);
    media.addEventListener("change", change);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      media.removeEventListener("change", change);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, []);
  const stopped = paused || blocked || hidden || reduced || offscreen;
  return (
    <section
      ref={stage}
      data-direction={direction}
      aria-label="Bộ sưu tập"
      className={"hero" + (stopped ? " stopped" : "")}
      onTouchStart={(e) => (touch.current = e.touches[0])}
      onTouchEnd={(e) => {
        if (!touch.current) return;
        const finger = e.changedTouches[0],
          dx = finger.clientX - touch.current.clientX;
        if (
          Math.abs(dx) > 55 &&
          Math.abs(dx) > Math.abs(finger.clientY - touch.current.clientY)
        )
          move(dx < 0 ? 1 : -1);
        touch.current = null;
      }}
    >
      {photos.map((id, i) => (
        <div
          key={id}
          aria-hidden
          className={"backdrop backdrop" + i + (i === index ? " visible" : "")}
        >
          <img src={"/photo" + id + ".jpg"} alt="" />
        </div>
      ))}
      <div className="wrap stage">
        <div className="copy" key={index}>
          <small>{labels[index]}</small>
          <h1 aria-label={current.name}>
            {current.name.split(" ").map((word, i) => (
              <React.Fragment key={i}>
                {i > 0 ? " " : null}
                <span style={{ "--part": i }}>{word}</span>
              </React.Fragment>
            ))}
          </h1>
          <p>{current.desc}</p>
          <div className="price">
            {money(current.price)}{" "}
            {current.old && <del>{money(current.old)}</del>}
          </div>
        </div>
        <button
          key={"action" + index}
          className="primary buy"
          onClick={() => open(current)}
        >
          Mua ngay <ArrowRight size={19} />
        </button>
        <div className="row controls">
          <div className="timeline">
            <span key={"counter" + index}>0{index + 1}</span>
            <div className="track" key={index}>
              <i
                onAnimationEnd={() => {
                  if (!stopped) move(1);
                }}
              />
            </div>
            <span>0{photos.length}</span>
            {!reduced && (
              <button
                aria-label={paused ? "Tiếp tục" : "Tạm dừng"}
                onClick={() => pause(!paused)}
              >
                {paused ? <Play size={15} /> : <Pause size={15} />}
              </button>
            )}
          </div>
          <div className="arrows">
            <button aria-label="Trước" onClick={() => move(-1)}>
              <ArrowLeft />
            </button>
            <button aria-label="Sau" onClick={() => move(1)}>
              <ArrowRight />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
