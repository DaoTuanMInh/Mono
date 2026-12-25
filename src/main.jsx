import React, { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Heart,
  ShoppingBag,
  Search,
  ArrowRight,
  MessageCircleMore,
  Plus,
  Minus,
  X,
  Menu,
  UserRound,
} from "lucide-react";
import "@fontsource-variable/manrope";
import "./style.css";
import {
  Filters,
  Compare,
  CompareButton,
  ComparisonTray,
  Recent,
  Bill,
  Tickets,
} from "./Shopping";
import { catalog, money, orderLines, discountFor } from "./catalog";
import Showcase from "./Showcase";
import Account, { api, clearTickets } from "./Account";
import Support from "./Support";
import Footer, { Guide } from "./Footer";
import {
  About,
  Collections,
  Crumbs,
  Deals,
  Help,
  Kit,
  ProductPage,
  paths,
  slug,
  readPage,
} from "./Pages";
import {
  useStoreMotion,
  enterProduct,
  animateAdd,
  moveIndicator,
} from "./motion";
const tabs = ["Tất cả", ...new Set(catalog.map((p) => p.category))];
const normalize = (s) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .trim();
const featuredIds = [0, 1, 2, 3, 32, 33, 34, 35, 12, 4, 36, 38];
const featured = [
  ...featuredIds.map((id) => catalog[id]),
  ...catalog.filter((p) => !featuredIds.includes(p.id)),
];

function stored(key, fallback) {
  const [v, set] = useState(
    () => JSON.parse(localStorage.getItem(key) || "null") ?? fallback,
  );
  useEffect(() => localStorage.setItem(key, JSON.stringify(v)), [key, v]);
  return [v, set];
}
function Photo({ id }) {
  return (
    <img
      className="photo"
      src={"/photo" + catalog[id].photo + ".jpg"}
      loading="lazy"
      alt={catalog[id].name}
    />
  );
}
function Price({ p }) {
  return (
    <div className="price">
      {money(p.price)} {p.old && <del>{money(p.old)}</del>}
    </div>
  );
}
function App() {
  const [cart, setCart] = stored("cart", {}),
    [likes, setLikes] = stored("likes", []);
  const [panel, show] = useState(""),
    [page, setPage] = useState(readPage);
  const { name: section, item, kit } = page;
  const [recent, saveRecent] = stored("monoRecent", []);
  const [selected, select] = stored("monoCompare", []);
  const [coupon, setCoupon] = useState("");
  const [direct, setDirect] = useState(null);
  const [suggest, suggesting] = useState(false);
  useEffect(() => {
    if (item)
      saveRecent([item.id, ...recent.filter((i) => i !== item.id)].slice(0, 8));
  }, [item]);
  function choose(id) {
    if (selected.includes(id)) {
      const updated = selected.filter((i) => i !== id);
      select(updated);
      if (!updated.length && panel === "So sánh") show("");
    } else if (selected.length >= 3) show("So sánh");
    else select([...selected, id]);
  }
  const measureGrid = useStoreMotion(page, panel);
  const home = section === "Trang chủ";
  const listing =
    !item && ["Trang chủ", "Sản phẩm", "Ưu đãi"].includes(section);
  const params = new URLSearchParams(location.search);
  const category = Math.max(0, tabs.indexOf(params.get("nhom")));
  const query = params.get("q") || "";
  const sort = params.get("sort") || "";
  const limit = Math.max(12, Number(params.get("limit")) || 12);
  function go(path, replace = false, scroll = true) {
    show("");
    history[replace ? "replaceState" : "pushState"](null, "", path);
    setPage(readPage());
    if (scroll) window.scrollTo(0, 0);
  }
  function update(values) {
    if (!Object.hasOwn(values, "limit") || values.limit === null) measureGrid();
    for (const [key, value] of Object.entries(values)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    go(page.path + (params.size ? "?" + params : ""), true, false);
  }
  useEffect(() => {
    const back = () => {
      show("");
      setPage(readPage());
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    document.title = (item?.name || kit?.name || section) + " · Mono Store";
  }, [page]);
  const [account, setAccount] = useState(null);
  const protectedPanel = [
    "Đặt hàng",
    "Báo lỗi",
    "Tài khoản",
    "Đơn hàng & ticket",
  ].includes(panel);
  async function refresh() {
    try {
      setAccount(await api());
    } catch (e) {
      setAccount({ error: e.message });
    }
  }
  useEffect(() => {
    function sync(e) {
      if (e.type === "storage" && e.key !== "monoSessionChange") return;
      clearTickets();
      setAccount(null);
      refresh();
    }
    window.addEventListener("storage", sync);
    window.addEventListener("signed-out", sync);
    return () => {
      window.removeEventListener("storage", sync);
      window.removeEventListener("signed-out", sync);
    };
  }, []);
  useEffect(() => {
    refresh();
    if (!protectedPanel) return;
    const timer = setInterval(refresh, 60000);
    return () => clearInterval(timer);
  }, [panel]);
  const lines = Object.keys(cart).length ? orderLines(cart) : [];
  const basket = direct || cart;
  const activeCoupon =
    !direct && discountFor(lines, coupon, account?.demo) ? coupon : "";
  function buy(p, n) {
    setDirect({ [p.id]: n });
    show("Đặt hàng");
  }
  function reorder(items) {
    const next = { ...cart };
    for (const p of items) next[p.id] = Math.min(99, (next[p.id] || 0) + p.qty);
    setCart(next);
    show("Giỏ hàng");
  }
  function closePanel() {
    const shade = document.querySelector(".shade");
    if (!shade || matchMedia("(prefers-reduced-motion: reduce)").matches) {
      show("");
      return;
    }
    if (shade.classList.contains("closing")) return;
    shade.classList.add("closing");
    shade
      .animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 220,
        fill: "forwards",
      })
      .finished.then(() => show(""));
  }
  function change(id, d) {
    const next = { ...cart };
    next[id] = Math.min(99, (next[id] || 0) + d);
    if (!next[id]) delete next[id];
    setCart(next);
  }
  function like(id) {
    setLikes(
      likes.includes(id) ? likes.filter((i) => i !== id) : [...likes, id],
    );
  }
  function open(p) {
    enterProduct(p.id, () => go("/san-pham/" + slug(p)));
  }
  function add(p, n = 1) {
    if ((cart[p.id] || 0) < 99) animateAdd(p.id);
    change(p.id, n);
    show("Giỏ hàng");
  }
  function bundle(items) {
    const next = { ...cart };
    for (const p of items) next[p.id] = (next[p.id] || 0) + 1;
    setCart(next);
    show("Giỏ hàng");
  }
  const nav = ["Trang chủ", "Sản phẩm", "Ưu đãi", "Bộ sưu tập", "Báo lỗi"];
  function visit(n, group = 0) {
    go(paths[n] + (group ? "?nhom=" + encodeURIComponent(tabs[group]) : ""));
  }
  useEffect(() => {
    document.body.style.overflow = panel ? "hidden" : "";
    if (panel) {
      document.querySelector(".panel")?.scrollTo(0, 0);
      suggesting(false);
    }
    const esc = (e) => {
      if (e.key === "Escape" && panel) closePanel();
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [panel]);
  const min = Number(params.get("min")) || 0,
    max = params.get("max") === null ? Infinity : Number(params.get("max"));
  const sale = params.get("sale");
  const products = featured.filter(
    (p) =>
      (!category || p.category === tabs[category]) &&
      ((section !== nav[2] && !sale) || p.old) &&
      p.price >= min &&
      p.price <= max &&
      normalize(p.name + " " + p.category).includes(normalize(query)),
  );
  if (sort)
    products.sort((a, b) =>
      sort === "low"
        ? a.price - b.price
        : sort === "high"
          ? b.price - a.price
          : b.id - a.id,
    );
  const visible = item
    ? catalog
        .filter((p) => p.category === item.category && p.id !== item.id)
        .slice(0, 4)
    : products.slice(0, limit);
  function follow(e, action) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey)
      return;
    e.preventDefault();
    action();
  }
  const links = nav.map((n) => (
    <a
      href={paths[n]}
      aria-current={section === n ? "page" : undefined}
      key={n}
      className={section === n ? "active" : ""}
      onClick={(e) => follow(e, () => visit(n))}
    >
      {n}
    </a>
  ));
  return (
    <div id="top">
      <header>
        <div className="wrap row">
          <button
            className="mobile"
            aria-label="Menu"
            onClick={() => show("Menu")}
          >
            <Menu />
          </button>
          <button className="logo" onClick={() => visit(nav[0])}>
            <i />
            <i />
            <i />
            Mono
          </button>
          <nav>{links}</nav>
          <div className="actions">
            {!home && (
              <button
                className="headerChat"
                aria-label="Trao đổi về ticket"
                title="Báo lỗi và trao đổi về ticket"
                onClick={() => show("Báo lỗi")}
              >
                <MessageCircleMore size={22} />
              </button>
            )}
            <label className="search">
              <Search size={20} />
              <input
                placeholder="Tìm sản phẩm..."
                onFocus={() => suggesting(true)}
                onBlur={() => suggesting(false)}
                value={query}
                onChange={(e) => {
                  const q = e.target.value;
                  suggesting(true);
                  go(
                    "/san-pham" + (q ? "?q=" + encodeURIComponent(q) : ""),
                    section === "Sản phẩm" && !item,
                  );
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") suggesting(false);
                  if (e.key === "Enter") suggesting(false);
                  if (e.key === "Enter")
                    document.getElementById("catalog")?.scrollIntoView();
                }}
              />
            </label>
            {suggest && query.trim() && products.length > 0 && (
              <div
                className="suggestions"
                onMouseDown={(e) => e.preventDefault()}
              >
                {products.slice(0, 4).map((p) => (
                  <button
                    key={p.id}
                    onClick={() => {
                      suggesting(false);
                      open(p);
                    }}
                  >
                    <Photo id={p.id} />
                    <span>{p.name}</span>
                    {money(p.price)}
                  </button>
                ))}
                <button
                  onClick={() => {
                    suggesting(false);
                    document.getElementById("catalog")?.scrollIntoView();
                  }}
                >
                  Xem {products.length} kết quả <ArrowRight size={15} />
                </button>
              </div>
            )}
            <button
              aria-label="Tài khoản"
              className={account?.email ? "signedIn" : ""}
              onClick={() => show("Tài khoản")}
            >
              <UserRound />
            </button>
            <button aria-label="Yêu thích" onClick={() => show("Yêu thích")}>
              <Heart
                key={likes.join("-")}
                fill={likes.length ? "currentColor" : "none"}
              />
            </button>
            <button
              className="cartIcon"
              aria-label="Giỏ hàng"
              onClick={() => show("Giỏ hàng")}
            >
              <ShoppingBag />
              <b key={JSON.stringify(cart)}>
                {lines.reduce((n, p) => n + p.qty, 0)}
              </b>
            </button>
          </div>
        </div>
      </header>
      {home && <Showcase open={open} blocked={!!panel || !!query} />}
      <main className={"wrap" + (home ? "" : " inside")} key={page.path}>
        {!home && <Crumbs name={section} item={item} kit={kit} visit={visit} />}
        {item && (
          <ProductPage
            buy={buy}
            compare={
              <CompareButton p={item} selected={selected} choose={choose} />
            }
            p={item}
            quantity={cart[item.id] || 0}
            liked={likes.includes(item.id)}
            like={like}
            add={add}
            show={show}
          />
        )}
        {section === "Ưu đãi" && <Deals />}
        {section === "Giới thiệu" && <About visit={visit} />}
        {section === "Báo lỗi" && <Help show={show} />}
        {section === "Bộ sưu tập" &&
          (kit ? (
            <Kit kit={kit} cart={cart} open={open} bundle={bundle} />
          ) : (
            <Collections go={go} />
          ))}
        {section === "Không tìm thấy trang" && (
          <>
            <h1>Không tìm thấy trang</h1>
            <button className="primary" onClick={() => visit("Trang chủ")}>
              Về trang chủ
            </button>
          </>
        )}
        {section === "Sản phẩm" && !item && (
          <div className="catalogTitle">
            <h1>{query ? "Kết quả tìm kiếm" : "Sản phẩm"}</h1>
            {!query && (
              <button onClick={() => visit("Bộ sưu tập")}>
                Xem bộ sưu tập <ArrowRight size={18} />
              </button>
            )}
          </div>
        )}
        {(listing || item) && (
          <section
            id="catalog"
            className={section === "Sản phẩm" && !item ? "fullCatalog" : ""}
          >
            {item ? (
              <h2>Cùng danh mục</h2>
            ) : (
              <>
                <div className="row heading">
                  <h2>
                    {query
                      ? "Kết quả tìm kiếm"
                      : section === nav[2]
                        ? "Ưu đãi"
                        : category
                          ? tabs[category]
                          : section === "Sản phẩm"
                            ? "Tất cả sản phẩm"
                            : "Sản phẩm nổi bật"}
                  </h2>
                  <div className="tabs">
                    {tabs.map((t, i) => {
                      return (
                        <button
                          key={t}
                          aria-pressed={category === i}
                          className={category === i ? "chosen" : ""}
                          onClick={(e) => {
                            moveIndicator(
                              e.currentTarget.parentElement.querySelector(
                                ".chosen .tabBar",
                              ),
                              e.currentTarget.querySelector(".tabBar"),
                            );
                            update({ nhom: i ? tabs[i] : "", limit: null });
                          }}
                        >
                          {t}
                          <i className="tabBar" aria-hidden />
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="row tools">
                  <span aria-live="polite">{products.length} sản phẩm</span>
                  <Filters params={params} update={update} />
                  <select
                    aria-label="Sắp xếp sản phẩm"
                    value={sort}
                    onChange={(e) => {
                      update({ sort: e.target.value, limit: null });
                    }}
                  >
                    <option value="">Nổi bật</option>
                    <option value="latest">Mới nhất</option>
                    <option value="low">Giá thấp đến cao</option>
                    <option value="high">Giá cao đến thấp</option>
                  </select>
                </div>
              </>
            )}
            {listing && (min || params.has("max") || sale) ? (
              <div className="activeFilters">
                {min || params.has("max") ? (
                  <button
                    onClick={() =>
                      update({ min: null, max: null, limit: null })
                    }
                  >
                    {money(min)} –{" "}
                    {isFinite(max) ? money(max) : "Không giới hạn"}{" "}
                    <X size={13} />
                  </button>
                ) : null}
                {sale && (
                  <button onClick={() => update({ sale: null, limit: null })}>
                    Giảm giá <X size={13} />
                  </button>
                )}
              </div>
            ) : null}
            <div className="grid">
              {visible.map((p) => (
                <article key={p.id} data-sku={p.id}>
                  <div className="tile">
                    <a
                      className="image"
                      href={"/san-pham/" + slug(p)}
                      onClick={(e) => follow(e, () => open(p))}
                    >
                      <Photo id={p.id} />
                    </a>
                    {(p.old || p.id >= 32) && (
                      <span className={p.old ? "sale" : "new"}>
                        {p.old
                          ? "-" + Math.round(100 * (1 - p.price / p.old)) + "%"
                          : "Mới"}
                      </span>
                    )}
                    <button
                      className="heart"
                      aria-label={"Yêu thích " + p.name}
                      aria-pressed={likes.includes(p.id)}
                      onClick={() => like(p.id)}
                    >
                      <Heart
                        size={19}
                        fill={likes.includes(p.id) ? "currentColor" : "none"}
                      />
                    </button>
                  </div>
                  <div className="row info">
                    <button onClick={() => open(p)}>{p.name}</button>
                    <button
                      aria-label={"Thêm " + p.name}
                      onClick={() => add(p)}
                    >
                      <Plus size={19} />
                    </button>
                  </div>
                  <Price p={p} />
                  <CompareButton p={p} selected={selected} choose={choose} />
                </article>
              ))}
            </div>
            {listing && products.length > 12 && (
              <div className="load">
                <span>
                  Đang hiển thị {visible.length} / {products.length} sản phẩm
                </span>
                <div>
                  <i
                    style={{
                      width: (visible.length / products.length) * 100 + "%",
                    }}
                  />
                </div>
                {visible.length < products.length ? (
                  <button onClick={() => update({ limit: limit + 12 })}>
                    Xem thêm <Plus size={17} />
                  </button>
                ) : (
                  <button
                    onClick={() => {
                      update({ limit: null });
                      document.querySelector("#catalog").scrollIntoView();
                    }}
                  >
                    Thu gọn <Minus size={17} />
                  </button>
                )}
              </div>
            )}
            {listing && !products.length && (
              <p>
                Không tìm thấy sản phẩm.{" "}
                <button onClick={() => visit(nav[1])}>Xem tất cả</button>
              </p>
            )}
          </section>
        )}
        {(home || item) && (
          <Recent
            ids={recent.filter((id) => catalog[id] && id !== item?.id)}
            open={open}
            clear={() => saveRecent([])}
          />
        )}
        {home && <Collections go={go} preview />}
      </main>
      <Footer tabs={tabs} visit={visit} show={show} />
      <button
        className={home ? "chat" : "chat innerChat"}
        aria-label="Trao đổi về ticket"
        title="Báo lỗi và trao đổi về ticket"
        onClick={() => show("Báo lỗi")}
      >
        <MessageCircleMore size={25} />
      </button>
      {selected.length > 0 && !panel && (
        <ComparisonTray
          selected={selected}
          show={show}
          clear={() => select([])}
        />
      )}
      {panel && (
        <div className="shade" onClick={closePanel}>
          <section
            role="dialog"
            aria-modal="true"
            aria-label={panel}
            onClick={(e) => e.stopPropagation()}
            className={"panel" + (panel === "So sánh" ? " comparePanel" : "")}
          >
            <div className="row title" key={panel}>
              <h2>
                {protectedPanel && account && !account.email
                  ? "Đăng nhập"
                  : protectedPanel && account?.email && !account.name
                    ? "Hoàn tất đăng ký"
                    : panel === "Báo lỗi"
                      ? "Ticket"
                      : panel}
              </h2>
              <button aria-label="Đóng" onClick={closePanel}>
                <X />
              </button>
            </div>
            {panel === "So sánh" && (
              <Compare
                selected={selected}
                choose={choose}
                open={open}
                add={add}
                visit={visit}
              />
            )}
            {panel === "Hướng dẫn" && <Guide show={show} />}
            {panel === "Menu" && (
              <div className="menu">
                {links}
                <button onClick={() => visit("Giới thiệu")}>Giới thiệu</button>
              </div>
            )}
            {["Giỏ hàng", "Yêu thích"].includes(panel) && (
              <>
                {(panel === "Giỏ hàng"
                  ? lines
                  : catalog.filter((p) => likes.includes(p.id))
                ).map((p) => (
                  <div className="line row" key={p.id}>
                    <Photo id={p.id} />
                    <div>
                      <button className="lineName" onClick={() => open(p)}>
                        {p.name}
                      </button>
                      <Price p={p} />
                      {p.qty ? (
                        <div className="qty">
                          <button
                            aria-label="Giảm"
                            onClick={() => change(p.id, -1)}
                          >
                            <Minus size={15} />
                          </button>
                          <span key={p.qty}>{p.qty}</span>
                          <button
                            aria-label="Tăng"
                            onClick={() => change(p.id, 1)}
                          >
                            <Plus size={15} />
                          </button>
                        </div>
                      ) : (
                        <button onClick={() => add(p)}>Thêm vào giỏ</button>
                      )}
                    </div>
                    <button
                      aria-label="Xóa"
                      onClick={() =>
                        p.qty ? change(p.id, -p.qty) : like(p.id)
                      }
                    >
                      <X size={18} />
                    </button>
                  </div>
                ))}
                {panel === "Giỏ hàng" && lines.length > 0 ? (
                  <>
                    <Bill
                      lines={lines}
                      demo={account?.demo}
                      coupon={activeCoupon}
                      setCoupon={setCoupon}
                    />
                    <button
                      className="primary"
                      onClick={() => {
                        setDirect(null);
                        show("Đặt hàng");
                      }}
                    >
                      Đặt hàng <ArrowRight size={18} />
                    </button>
                  </>
                ) : (
                  <>
                    {(panel === "Giỏ hàng" || !likes.length) && (
                      <p>Chưa có sản phẩm nào.</p>
                    )}
                    <button className="primary" onClick={() => visit(nav[1])}>
                      Tiếp tục mua sắm
                    </button>
                  </>
                )}
              </>
            )}
            {protectedPanel &&
              (!account ? (
                <p>Đang kiểm tra tài khoản…</p>
              ) : account.error ? (
                <aside>
                  {account.error}
                  <button onClick={refresh}>Thử lại</button>
                </aside>
              ) : !account.email || !account.name || panel === "Tài khoản" ? (
                <Account
                  panel={panel}
                  account={account}
                  refresh={refresh}
                  show={show}
                />
              ) : panel === "Đơn hàng & ticket" ? (
                <Tickets
                  key={account.owner || account.email}
                  account={account}
                  show={show}
                  reorder={reorder}
                />
              ) : (
                <Support
                  product={item?.name}
                  config={account}
                  key={account.owner || account.email}
                  cart={basket}
                  coupon={activeCoupon}
                  show={show}
                  order={panel === "Đặt hàng"}
                  done={() => {
                    if (!direct) {
                      setCart({});
                      setCoupon("");
                    }
                    setDirect(null);
                    show("Báo lỗi");
                  }}
                />
              ))}
          </section>
        </div>
      )}
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
