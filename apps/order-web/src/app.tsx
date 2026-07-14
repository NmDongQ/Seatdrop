import {
  ArrowLeft,
  Check,
  ChevronRight,
  MapPin,
  Minus,
  Phone,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  WifiOff,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import type { CreateOrderInput, MenuItem, Order } from "@shared/types";
import { OrderApi, type MenuResult } from "./api";
import MenuArt from "./menu-art";

type View = "menu" | "checkout" | "success";
type PaymentMode = "upi_demo" | "pay_at_seat";

interface SeatDraft {
  block: string;
  zone: DeliveryZone | "";
}

type DeliveryZone = "front" | "middle" | "rear";

interface SavedDraft {
  cart: Record<string, number>;
  phone: string;
  selectedStore: string;
  block: string;
  zone: DeliveryZone | "";
}

const DRAFT_KEY = "seatdrop-qr-draft-v1";
const STORE_LABELS: Record<string, { name: string; description: string }> = {
  vendor_a: { name: "Cold drinks", description: "Water and soft drinks" },
  vendor_b: { name: "Indian favourites", description: "Hot stadium meals" },
  vendor_c: { name: "Match snacks", description: "Burgers, nachos and popcorn" },
};
const DELIVERY_ZONES: Array<{ value: DeliveryZone; label: string; description: string }> = [
  { value: "front", label: "Front", description: "Near the field" },
  { value: "middle", label: "Middle", description: "Centre rows" },
  { value: "rear", label: "Rear", description: "Upper/back rows" },
];

function cleanSeatPart(value: string | null): string {
  return value?.trim().replace(/[^A-Za-z0-9-]/g, "").slice(0, 12) ?? "";
}

function isDeliveryZone(value: unknown): value is DeliveryZone {
  return value === "front" || value === "middle" || value === "rear";
}

function readSeat(saved: SavedDraft): SeatDraft {
  const query = new URLSearchParams(window.location.search);
  const queryBlock = cleanSeatPart(query.get("block") ?? query.get("section"));
  const queryZone = query.get("zone");
  const block = queryBlock || saved.block;
  return {
    block,
    zone: isDeliveryZone(queryZone)
      ? queryZone
      : queryBlock && queryBlock !== saved.block
        ? ""
        : saved.zone,
  };
}

function readDraft(): SavedDraft {
  try {
    const draft = JSON.parse(localStorage.getItem(DRAFT_KEY) ?? "null") as Partial<SavedDraft> | null;
    const cart = Object.fromEntries(
      Object.entries(draft?.cart ?? {}).flatMap(([id, quantity]) =>
        Number.isInteger(quantity) && quantity > 0 && quantity <= 20 ? [[id, quantity]] : [],
      ),
    );
    return {
      cart,
      phone: typeof draft?.phone === "string" ? draft.phone : "+91 ",
      selectedStore: typeof draft?.selectedStore === "string" ? draft.selectedStore : "",
      block: cleanSeatPart(typeof draft?.block === "string" ? draft.block : null),
      zone: isDeliveryZone(draft?.zone) ? draft.zone : "",
    };
  } catch {
    return { cart: {}, phone: "+91 ", selectedStore: "", block: "", zone: "" };
  }
}

function seatLabel(seat: SeatDraft): string {
  if (!seat.block) return "Block not set";
  const zone = DELIVERY_ZONES.find((candidate) => candidate.value === seat.zone)?.label;
  return zone ? `Block ${seat.block} · ${zone}` : `Block ${seat.block} · Choose position`;
}

function normalizePhone(value: string): string {
  const digits = value.replace(/\D/g, "");
  if (digits.length === 10) return `+91${digits}`;
  if (digits.startsWith("91")) return `+${digits}`;
  return value.trim();
}

function validIndianMobile(value: string): boolean {
  return /^\+91[6-9]\d{9}$/.test(normalizePhone(value));
}

function newOrderKey(): string {
  const suffix = typeof crypto.randomUUID === "function"
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `qr-order-${suffix}`;
}

function readableError(error: unknown): string {
  if (!navigator.onLine) return "You are offline. Reconnect and tap Place order again; your cart is saved.";
  if (error instanceof Error && error.message) return error.message;
  return "The order could not be placed. Please try again.";
}

export default function App({ coreUrl }: { coreUrl: string }) {
  const api = useMemo(() => new OrderApi(coreUrl), [coreUrl]);
  const saved = useMemo(readDraft, []);
  const blockLocked = useMemo(() => {
    const query = new URLSearchParams(window.location.search);
    return Boolean(cleanSeatPart(query.get("block") ?? query.get("section")));
  }, []);
  const [view, setView] = useState<View>("menu");
  const [seat, setSeat] = useState<SeatDraft>(() => readSeat(saved));
  const [menuResult, setMenuResult] = useState<MenuResult | null>(null);
  const [menuError, setMenuError] = useState<string | null>(null);
  const [loadingMenu, setLoadingMenu] = useState(true);
  const [selectedStore, setSelectedStore] = useState(saved.selectedStore);
  const [cart, setCart] = useState<Record<string, number>>(saved.cart);
  const [phone, setPhone] = useState(saved.phone);
  const [payment, setPayment] = useState<PaymentMode>("upi_demo");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const requestKeyRef = useRef<string | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [confirmedTotal, setConfirmedTotal] = useState(0);
  const [online, setOnline] = useState(navigator.onLine);

  const menu = menuResult?.items ?? [];
  const stores = useMemo(() => [...new Set(menu.map((item) => item.store_id))], [menu]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadingMenu(true);
    void api
      .menu(controller.signal)
      .then((result) => {
        setMenuResult(result);
        setMenuError(null);
      })
      .catch((error: unknown) => {
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          setMenuError(readableError(error));
        }
      })
      .finally(() => setLoadingMenu(false));
    return () => controller.abort();
  }, [api]);

  useEffect(() => {
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  useEffect(() => {
    if (stores.length === 0) return;
    if (!stores.includes(selectedStore)) setSelectedStore(stores[0]);
    setCart((current) => {
      const validIds = new Set(menu.map((item) => item.id));
      return Object.fromEntries(
        Object.entries(current).filter(([id, quantity]) => validIds.has(id) && quantity > 0),
      );
    });
  }, [menu, selectedStore, stores]);

  useEffect(() => {
    try {
      localStorage.setItem(
        DRAFT_KEY,
        JSON.stringify({ cart, phone, selectedStore, block: seat.block, zone: seat.zone } satisfies SavedDraft),
      );
    } catch {
      // The active in-memory cart remains usable when storage is unavailable.
    }
  }, [cart, phone, seat.block, seat.zone, selectedStore]);

  const cartItems = useMemo(
    () =>
      menu
        .filter((item) => (cart[item.id] ?? 0) > 0)
        .map((item) => ({ item, quantity: cart[item.id] })),
    [cart, menu],
  );
  const cartCount = cartItems.reduce((sum, entry) => sum + entry.quantity, 0);
  const cartTotal = cartItems.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0);
  const cartStore = cartItems[0]?.item.store_id;
  const visibleMenu = menu.filter((item) => item.store_id === selectedStore);

  const changeQuantity = (item: MenuItem, delta: number) => {
    if (cartStore && cartStore !== item.store_id) return;
    requestKeyRef.current = null;
    setSubmitError(null);
    setCart((current) => {
      const quantity = Math.max(0, Math.min(20, (current[item.id] ?? 0) + delta));
      const next = { ...current };
      if (quantity === 0) delete next[item.id];
      else next[item.id] = quantity;
      return next;
    });
  };

  const retryMenu = () => {
    setLoadingMenu(true);
    setMenuError(null);
    void api
      .menu()
      .then(setMenuResult)
      .catch((error: unknown) => setMenuError(readableError(error)))
      .finally(() => setLoadingMenu(false));
  };

  const placeOrder = async () => {
    if (!validIndianMobile(phone)) {
      setPhoneError("Enter a valid 10-digit Indian mobile number.");
      return;
    }
    if (!seat.block || !seat.zone) {
      setSubmitError("Choose your seating block and whether you are in the front, middle or rear.");
      return;
    }
    if (cartItems.length === 0) {
      setSubmitError("Your cart is empty.");
      return;
    }

    const key = requestKeyRef.current ?? newOrderKey();
    requestKeyRef.current = key;
    setSubmitting(true);
    setSubmitError(null);
    setPhoneError(null);

    const rawMessage = `QR ${seatLabel(seat)} | ${cartItems
      .map(({ item, quantity }) => `${item.id} x${quantity}`)
      .join(", ")} | payment=${payment}`;
    const payload: CreateOrderInput = {
      customer_phone: normalizePhone(phone),
      seat: {
        raw: seatLabel(seat),
        section: seat.block,
        row: seat.zone,
        seat_no: null,
      },
      items: cartItems.map(({ item, quantity }) => ({
        name: item.id,
        quantity,
        options: null,
        raw: `${item.name} x${quantity}`,
      })),
      parse_confidence: 1,
      needs_clarification: false,
      clarification_reason: null,
      raw_message: rawMessage,
    };

    try {
      const created = await api.createOrder(payload, key);
      setOrder(created);
      setConfirmedTotal(cartTotal);
      setView("success");
      setCart({});
      requestKeyRef.current = null;
      try {
        localStorage.removeItem(DRAFT_KEY);
      } catch {
        // Storage cleanup is optional after the in-memory cart is cleared.
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      setSubmitError(readableError(error));
    } finally {
      setSubmitting(false);
    }
  };

  if (view === "success" && order) {
    return (
      <main className="success-view">
        <div className="success-mark"><Check size={34} strokeWidth={3} /></div>
        <p className="eyebrow">ORDER RECEIVED</p>
        <h1>We’re sending it to your block.</h1>
        <p className="success-copy">The runner has your block and position. Keep this page open for the order reference.</p>

        <section className="receipt" aria-label="Order receipt">
          <div><span>Order</span><strong>#{order.order_id.slice(0, 8).toUpperCase()}</strong></div>
          <div><span>Delivery</span><strong>{seatLabel(seat)}</strong></div>
          <div><span>Items</span><strong>{order.items.reduce((sum, item) => sum + item.quantity, 0)}</strong></div>
          <div><span>Total</span><strong>₹{confirmedTotal}</strong></div>
        </section>

        <div className="status-line"><span /> Waiting for vendor acceptance</div>
        <button className="primary-button" type="button" onClick={() => setView("menu")}>
          Start another order <ChevronRight size={19} />
        </button>
      </main>
    );
  }

  return (
    <div className="app-shell">
      {!online && (
        <div className="offline-banner" role="status"><WifiOff size={16} /> Offline · your cart is saved</div>
      )}

      <header className="topbar">
        {view === "checkout" ? (
          <button className="icon-button" type="button" onClick={() => setView("menu")} aria-label="Back to menu">
            <ArrowLeft size={21} />
          </button>
        ) : <div className="brand-mark" aria-hidden="true">S</div>}
        <div className="brand-copy">
          <strong>SeatDrop</strong>
          <span>Stadium delivery</span>
        </div>
        {view === "menu" && cartCount > 0 && (
          <button className="cart-shortcut" type="button" onClick={() => setView("checkout")}>
            <ShoppingBag size={18} /> <span>{cartCount}</span>
          </button>
        )}
      </header>

      <div className="seat-strip">
        <MapPin size={18} />
        <div><span>DELIVERY AREA</span><strong>{seatLabel(seat)}</strong></div>
      </div>

      {view === "menu" ? (
        <main className="menu-view">
          <section className="menu-intro">
            <p className="eyebrow">LIVE MATCH MENU</p>
            <h1>Skip the queue.<br />Stay with the match.</h1>
            <p>Choose one concession stand per order for faster delivery.</p>
          </section>

          {menuResult?.source === "cache" && (
            <div className="cache-notice" role="status"><WifiOff size={16} /> Showing the last saved menu</div>
          )}

          {loadingMenu ? (
            <div className="loading-state"><RefreshCw className="spin" size={22} /> Loading today’s menu</div>
          ) : menuError && menu.length === 0 ? (
            <div className="error-state">
              <strong>Menu unavailable</strong><span>{menuError}</span>
              <button type="button" onClick={retryMenu}><RefreshCw size={17} /> Try again</button>
            </div>
          ) : (
            <>
              <nav className="store-tabs" aria-label="Concession stands">
                {stores.map((store) => {
                  const locked = Boolean(cartStore && cartStore !== store);
                  return (
                    <button
                      key={store}
                      type="button"
                      className={selectedStore === store ? "active" : ""}
                      disabled={locked}
                      onClick={() => setSelectedStore(store)}
                    >
                      {STORE_LABELS[store]?.name ?? store}
                    </button>
                  );
                })}
              </nav>

              <div className="section-heading">
                <div><h2>{STORE_LABELS[selectedStore]?.name ?? "Menu"}</h2><p>{STORE_LABELS[selectedStore]?.description}</p></div>
                <span>{visibleMenu.length} items</span>
              </div>

              <section className="menu-grid" aria-label="Menu items">
                {visibleMenu.map((item) => {
                  const quantity = cart[item.id] ?? 0;
                  return (
                    <article className="menu-card" key={item.id}>
                      <MenuArt itemId={item.id} />
                      <div className="menu-card-body">
                        <div><h3>{item.name}</h3><strong>₹{item.price}</strong></div>
                        {quantity === 0 ? (
                          <button className="add-button" type="button" onClick={() => changeQuantity(item, 1)} aria-label={`Add ${item.name}`}>
                            <Plus size={20} />
                          </button>
                        ) : (
                          <div className="stepper" aria-label={`${item.name} quantity`}>
                            <button type="button" onClick={() => changeQuantity(item, -1)} aria-label={`Remove one ${item.name}`}><Minus size={16} /></button>
                            <strong>{quantity}</strong>
                            <button type="button" onClick={() => changeQuantity(item, 1)} aria-label={`Add one ${item.name}`}><Plus size={16} /></button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </section>
            </>
          )}
        </main>
      ) : (
        <main className="checkout-view">
          <p className="eyebrow">CHECKOUT</p>
          <h1>Confirm your delivery</h1>

          <section className="checkout-section">
            <div className="checkout-title"><MapPin size={19} /><h2>Delivery area</h2></div>
            <div className="delivery-inputs">
              <label className="block-field">
                <span>Seating block</span>
                <input
                  value={seat.block}
                  inputMode="text"
                  maxLength={12}
                  placeholder="e.g. A or East-2"
                  readOnly={blockLocked}
                  onChange={(event) => {
                    requestKeyRef.current = null;
                    setSeat((current) => ({ ...current, block: cleanSeatPart(event.target.value) }));
                  }}
                />
              </label>
              <fieldset className="zone-fieldset">
                <legend>Where are you in the block?</legend>
                <div className="zone-options">
                  {DELIVERY_ZONES.map((zone) => (
                    <button
                      key={zone.value}
                      type="button"
                      className={seat.zone === zone.value ? "selected" : ""}
                      aria-pressed={seat.zone === zone.value}
                      onClick={() => {
                        requestKeyRef.current = null;
                        setSeat((current) => ({ ...current, zone: zone.value }));
                      }}
                    >
                      <span>{zone.label}</span>
                      <small>{zone.description}</small>
                      {seat.zone === zone.value && <Check size={17} />}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
          </section>

          <section className="checkout-section">
            <div className="checkout-title"><Phone size={19} /><h2>Mobile number</h2></div>
            <label className="phone-field">
              <span>India +91</span>
              <input
                value={phone}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                aria-invalid={Boolean(phoneError)}
                onChange={(event) => {
                  requestKeyRef.current = null;
                  setPhone(event.target.value.slice(0, 18));
                  setPhoneError(null);
                }}
              />
            </label>
            {phoneError && <p className="field-error">{phoneError}</p>}
          </section>

          <section className="checkout-section">
            <div className="checkout-title"><ShieldCheck size={19} /><h2>Payment</h2></div>
            <div className="payment-options" role="radiogroup" aria-label="Payment method">
              <button type="button" role="radio" aria-checked={payment === "upi_demo"} className={payment === "upi_demo" ? "selected" : ""} onClick={() => { setPayment("upi_demo"); requestKeyRef.current = null; }}>
                <span>UPI</span><small>Demo authorization</small>{payment === "upi_demo" && <Check size={18} />}
              </button>
              <button type="button" role="radio" aria-checked={payment === "pay_at_seat"} className={payment === "pay_at_seat" ? "selected" : ""} onClick={() => { setPayment("pay_at_seat"); requestKeyRef.current = null; }}>
                <span>Pay at seat</span><small>Fallback option</small>{payment === "pay_at_seat" && <Check size={18} />}
              </button>
            </div>
            {payment === "upi_demo" && <p className="demo-note">Prototype mode: no real payment will be charged.</p>}
          </section>

          <section className="order-summary">
            <div className="checkout-title"><ShoppingBag size={19} /><h2>Order summary</h2></div>
            {cartItems.map(({ item, quantity }) => (
              <div className="summary-row" key={item.id}>
                <span>{quantity}× {item.name}</span><strong>₹{item.price * quantity}</strong>
              </div>
            ))}
            <div className="summary-total"><span>Total</span><strong>₹{cartTotal}</strong></div>
          </section>

          {submitError && <div className="submit-error" role="alert"><X size={17} />{submitError}</div>}
          <button className="primary-button" type="button" disabled={submitting} onClick={() => void placeOrder()}>
            {submitting ? <><RefreshCw className="spin" size={19} /> Placing order</> : <>Place order · ₹{cartTotal}<ChevronRight size={19} /></>}
          </button>
          <p className="retry-note">A retry uses the same secure request ID, so it cannot create a duplicate order.</p>
        </main>
      )}

      {view === "menu" && cartCount > 0 && (
        <div className="cart-bar">
          <button type="button" onClick={() => setView("checkout")}>
            <span className="cart-count">{cartCount}</span>
            <span><small>{STORE_LABELS[cartStore ?? ""]?.name}</small><strong>View order · ₹{cartTotal}</strong></span>
            <ChevronRight size={21} />
          </button>
        </div>
      )}
    </div>
  );
}
