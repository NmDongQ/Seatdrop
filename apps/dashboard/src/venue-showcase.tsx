import {
  ArrowRight,
  BarChart3,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  HandPlatter,
  LayoutDashboard,
  MapPin,
  Menu,
  Minus,
  PackageCheck,
  Pause,
  Plus,
  QrCode,
  Search,
  ShieldCheck,
  ShoppingBag,
  Star,
  TicketCheck,
  TrendingUp,
  UserRound,
  UsersRound,
  Wifi,
  X,
} from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import "./venue-showcase.css";

type View = "opportunities" | "analytics" | "customer" | "orders" | "scorecard";
type EventMode = "cricket" | "concert";
type CustomerStep = "menu" | "checkout" | "success" | "review";
type OrderStage = "new" | "accepted" | "ready" | "delivered";
type Persona = "vendor" | "customer" | "venue";

const NAV_ITEMS: Array<{ id: View; label: string; caption: string; icon: ReactNode }> = [
  { id: "opportunities", label: "Opportunities", caption: "Bookings & tenders", icon: <Search /> },
  { id: "analytics", label: "Demand & stock", caption: "Peak forecast", icon: <TrendingUp /> },
  { id: "customer", label: "Customer preview", caption: "Exact-seat ordering", icon: <QrCode /> },
  { id: "orders", label: "Vendor orders", caption: "Mobile operations", icon: <LayoutDashboard /> },
  { id: "scorecard", label: "Venue control", caption: "Sales, reviews & vendors", icon: <BarChart3 /> },
];

const EVENT_COPY = {
  cricket: {
    name: "Delhi Cricket Night",
    date: "24 Aug · 6:30 PM",
    attendance: "38,000",
    accent: "#dff47a",
    vendor: "Delhi Match Bites",
    stall: "E-12",
  },
  concert: {
    name: "Pulse India Live",
    date: "31 Aug · 7:00 PM",
    attendance: "42,000",
    accent: "#ff9b79",
    vendor: "Capital Street Kitchen",
    stall: "E-08",
  },
};

const MENU_ITEMS = {
  cricket: [
    { id: "momos", name: "Steamed veg momos", note: "Six pieces · red chutney", price: 160, art: "momos" },
    { id: "lays", name: "Lay’s Magic Masala", note: "India’s favourite · 52 g", price: 50, art: "lays" },
    { id: "lassi", name: "Chilled mango lassi", note: "Fresh yoghurt · 300 ml", price: 120, art: "lassi" },
  ],
  concert: [
    { id: "momos", name: "Tandoori veg momos", note: "Six pieces · mint chutney", price: 190, art: "momos" },
    { id: "lays", name: "Lay’s Magic Masala", note: "India’s favourite · 52 g", price: 50, art: "lays" },
    { id: "lassi", name: "Classic sweet lassi", note: "Fresh yoghurt · 300 ml", price: 110, art: "lassi" },
  ],
};

const OPPORTUNITIES = [
  {
    badge: "BOOKING-BASED",
    badgeTone: "green",
    venue: "Jawaharlal Nehru Stadium",
    title: "Pulse India Live · F&B stalls",
    meta: "31 Aug 2026 · New Delhi",
    attendance: "42K expected",
    deadline: "Closes in 3 days",
    status: "Selected",
    image: "jln",
    photo: "/showcase/venue-jln-strip-v2.jpg",
  },
  {
    badge: "SEALED TENDER",
    badgeTone: "orange",
    venue: "Arun Jaitley Stadium",
    title: "Cricket hospitality concessions",
    meta: "Sep–Oct 2026 · New Delhi",
    attendance: "5 match days",
    deadline: "Closes 26 Jul",
    status: "View tender",
    image: "cricket",
    photo: "/showcase/venue-arun-jaitley-strip-v2.jpg",
  },
  {
    badge: "BOOKING-BASED",
    badgeTone: "violet",
    venue: "Indira Gandhi Arena",
    title: "National indoor finals · food court",
    meta: "14 Sep 2026 · New Delhi",
    attendance: "14K expected",
    deadline: "New opportunity",
    status: "View details",
    image: "arena",
    photo: "/showcase/venue-indira-gandhi-strip-v2.jpg",
  },
];

function BrandMark() {
  return (
    <div className="vs-brand-mark" aria-label="SeatDrop">
      <span>SD</span>
    </div>
  );
}

function Pill({ children, tone = "neutral" }: { children: ReactNode; tone?: string }) {
  return <span className={`vs-pill vs-pill-${tone}`}>{children}</span>;
}

function Metric({ label, value, delta, icon }: { label: string; value: string; delta: string; icon: ReactNode }) {
  return (
    <article className="vs-metric">
      <div className="vs-metric-icon">{icon}</div>
      <div>
        <span>{label}</span>
        <strong>{value}</strong>
        <small>{delta}</small>
      </div>
    </article>
  );
}

function AudienceBanner({ children }: { children: ReactNode }) {
  return <section className="vs-audience-banner"><h2>{children}</h2></section>;
}

function OpportunitiesView({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="vs-view-stack">
      <AudienceBanner>Vendor view</AudienceBanner>

      <section className="vs-toolbar">
        <div className="vs-search-box">
          <Search />
          <span>Search venue, event or city</span>
        </div>
        <button type="button"><MapPin /> Delhi NCR <ChevronDown /></button>
        <button type="button"><CalendarDays /> Next 90 days <ChevronDown /></button>
      </section>

      <section className="vs-section-head">
        <div>
          <span className="vs-kicker">CURATED FOR DELHI MATCH BITES</span>
          <h3>Venue opportunities</h3>
        </div>
        <button className="vs-text-button" type="button">View all 12 <ArrowRight /></button>
      </section>

      <div className="vs-opportunity-grid">
        {OPPORTUNITIES.map((opportunity, index) => (
          <article className={`vs-opportunity-card ${index === 0 ? "is-featured" : ""}`} key={opportunity.title}>
            <div className={`vs-opportunity-art vs-art-${opportunity.image}`}>
              <img src={opportunity.photo} alt={`${opportunity.venue} venue`} />
              <span>{opportunity.venue.split(" ").map((word) => word[0]).join("").slice(0, 3)}</span>
              {index === 0 ? <Pill tone="dark">SELECTED</Pill> : null}
            </div>
            <div className="vs-opportunity-body">
              <Pill tone={opportunity.badgeTone}>{opportunity.badge}</Pill>
              <span className="vs-card-venue"><MapPin /> {opportunity.venue}</span>
              <h4>{opportunity.title}</h4>
              <p>{opportunity.meta}</p>
              <div className="vs-card-stats">
                <span><UsersRound /> {opportunity.attendance}</span>
                <span><Clock3 /> {opportunity.deadline}</span>
              </div>
              <button className={index === 0 ? "vs-primary-button" : "vs-secondary-button"} type="button" onClick={index === 0 ? onOpen : undefined}>
                {opportunity.status} <ChevronRight />
              </button>
            </div>
          </article>
        ))}
      </div>

      <p className="vs-demo-note"><ShieldCheck /> Demo opportunities based on public venue formats. No live application is submitted.</p>
    </div>
  );
}

function AnalyticsView({ eventMode }: { eventMode: EventMode }) {
  const event = EVENT_COPY[eventMode];
  const demand = eventMode === "cricket"
    ? [22, 31, 46, 79, 128, 86, 62, 74, 151, 104, 58, 36]
    : [18, 27, 41, 68, 112, 154, 96, 71, 137, 118, 66, 39];
  const labels = ["5:00", "5:30", "6:00", "6:30", "7:00", "7:30", "8:00", "8:30", "9:00", "9:30", "10:00", "10:30"];
  const chartWidth = 840;
  const chartHeight = 280;
  const plot = { left: 54, right: 22, top: 28, bottom: 42 };
  const maxDemand = 180;
  const innerWidth = chartWidth - plot.left - plot.right;
  const innerHeight = chartHeight - plot.top - plot.bottom;
  const peakValue = Math.max(...demand);
  const peakIndex = demand.indexOf(peakValue);
  const peak = { value: peakValue, label: labels[peakIndex] };
  const slotWidth = innerWidth / demand.length;
  const points = demand.map((value, index) => ({
    x: plot.left + slotWidth * index + slotWidth / 2,
    y: plot.top + innerHeight - (value / maxDemand) * innerHeight,
    value,
    label: labels[index],
  }));
  const linePath = points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
  const areaPath = `${linePath} L ${points.at(-1)!.x} ${plot.top + innerHeight} L ${points[0].x} ${plot.top + innerHeight} Z`;
  const capacityY = plot.top + innerHeight - (110 / maxDemand) * innerHeight;
  const inventory = eventMode === "cricket"
    ? [
        { name: "Steamed veg momos", current: 84, needed: 132, action: "Prep +50 portions", status: "Shortage risk" },
        { name: "Lay’s Magic Masala", current: 132, needed: 98, action: "Stock is sufficient", status: "Healthy" },
        { name: "Chilled mango lassi", current: 46, needed: 82, action: "Chill +40 bottles", status: "Shortage risk" },
      ]
    : [
        { name: "Tandoori veg momos", current: 72, needed: 126, action: "Prep +60 portions", status: "Shortage risk" },
        { name: "Lay’s Magic Masala", current: 118, needed: 91, action: "Stock is sufficient", status: "Healthy" },
        { name: "Classic sweet lassi", current: 54, needed: 88, action: "Chill +40 bottles", status: "Shortage risk" },
      ];
  const menuPerformance = eventMode === "cricket"
    ? [
        { name: "Steamed veg momos", art: "momos", sold: 428, revenue: "₹68.5K", share: 42 },
        { name: "Lay’s Magic Masala", art: "lays", sold: 316, revenue: "₹15.8K", share: 31 },
        { name: "Chilled mango lassi", art: "lassi", sold: 274, revenue: "₹32.9K", share: 27 },
      ]
    : [
        { name: "Tandoori veg momos", art: "momos", sold: 451, revenue: "₹85.7K", share: 44 },
        { name: "Lay’s Magic Masala", art: "lays", sold: 298, revenue: "₹14.9K", share: 29 },
        { name: "Classic sweet lassi", art: "lassi", sold: 286, revenue: "₹31.5K", share: 27 },
      ];
  const totalItemsSold = menuPerformance.reduce((total, item) => total + item.sold, 0);

  return (
    <div className="vs-view-stack">
      <AudienceBanner>Vendor view</AudienceBanner>
      <section className="vs-demand-head">
        <div><span className="vs-kicker">LIVE DEMAND FORECAST</span><h2>Prepare before the rush.</h2><p>{event.name} · Orders grouped in 30-minute windows</p></div>
        <div className="vs-next-peak"><span>NEXT PEAK</span><strong>{peak.label} · {peak.value} orders</strong><small>Kitchen capacity: 110 orders / 30 min</small></div>
      </section>

      <section className="vs-panel vs-demand-chart-card">
        <div className="vs-panel-head"><div><span className="vs-kicker">POPULAR ORDER TIMES</span><h3>How busy the stall gets throughout the event</h3></div><div className="vs-chart-legend"><span><i /> Expected traffic</span><span><i /> Kitchen capacity</span></div></div>
        <svg className="vs-demand-chart" viewBox={`0 0 ${chartWidth} ${chartHeight}`} role="img" aria-label={`Forecast orders peak at ${peak.label} with ${peak.value} orders in 30 minutes`}>
          <title>Popular order times</title>
          <desc>A line shows expected orders per 30 minutes compared with kitchen capacity.</desc>
          {[0, 60, 120, 180].map((tick) => {
            const y = plot.top + innerHeight - (tick / maxDemand) * innerHeight;
            return <g key={tick}><line x1={plot.left} x2={chartWidth - plot.right} y1={y} y2={y} /><text x={plot.left - 12} y={y + 4} textAnchor="end">{tick}</text></g>;
          })}
          <line className="vs-capacity-line" x1={plot.left} x2={chartWidth - plot.right} y1={capacityY} y2={capacityY} />
          <text className="vs-capacity-label" x={chartWidth - plot.right} y={capacityY - 8} textAnchor="end">capacity 110</text>
          <path className="vs-demand-area" d={areaPath} />
          <path className="vs-demand-line" d={linePath} />
          {points.map((point, index) => {
            const isPeak = index === peakIndex;
            return <g className={isPeak ? "is-peak" : ""} key={point.label}><circle cx={point.x} cy={point.y} r={isPeak ? 6 : 4} /><text className="vs-x-label" x={point.x} y={chartHeight - 14} textAnchor="middle">{index % 2 === 0 ? point.label : ""}</text>{isPeak ? <text className="vs-peak-label" x={point.x} y={point.y - 16} textAnchor="middle">{point.value} orders</text> : null}</g>;
          })}
        </svg>
      </section>

      <section className="vs-panel vs-menu-performance">
        <div className="vs-panel-head"><div><span className="vs-kicker">MENU PERFORMANCE</span><h3>What guests are ordering</h3></div><Pill tone="neutral">{totalItemsSold.toLocaleString()} ITEMS SOLD</Pill></div>
        <div className="vs-menu-performance-grid">
          {menuPerformance.map((item, index) => (
            <article className="vs-menu-product" key={item.name}>
              <FoodArt variant={item.art} />
              <div className="vs-menu-product-copy"><span>#{index + 1} BY VOLUME</span><h4>{item.name}</h4><div><strong>{item.sold}</strong><span>sold</span><small>{item.revenue} sales</small></div></div>
              <div className="vs-menu-share"><span><i style={{ width: `${item.share}%` }} /></span><strong>{item.share}% of items</strong></div>
            </article>
          ))}
        </div>
      </section>

      <section className="vs-panel vs-inventory-plan">
        <div className="vs-panel-head"><div><span className="vs-kicker">INVENTORY PLAN</span><h3>Stock required before the {peak.label} peak</h3></div><Pill tone="neutral">BASED ON SALES MIX + FORECAST</Pill></div>
        <div className="vs-inventory-head"><span>Menu item</span><span>Current / needed</span><span>Coverage</span><span>Recommended action</span></div>
        {inventory.map((item) => {
          const coverage = Math.min(100, Math.round((item.current / item.needed) * 100));
          const atRisk = item.current < item.needed;
          return (
            <div className="vs-inventory-row" key={item.name}>
              <div><strong>{item.name}</strong><span>{item.status}</span></div>
              <div><strong>{item.current} / {item.needed}</strong><span>units</span></div>
              <div className="vs-stock-coverage"><span><i style={{ width: `${coverage}%` }} /></span><strong>{coverage}%</strong></div>
              <div><Pill tone={atRisk ? "orange" : "green"}>{item.action}</Pill></div>
            </div>
          );
        })}
      </section>
    </div>
  );
}

function FoodArt({ variant }: { variant: string }) {
  return (
    <div className={`vs-food-art vs-food-${variant}`}>
      <span className="plate" />
      <span className="food-shape" />
      <span className="garnish" />
    </div>
  );
}

function CustomerView({ eventMode }: { eventMode: EventMode }) {
  const event = EVENT_COPY[eventMode];
  const items = MENU_ITEMS[eventMode];
  const [step, setStep] = useState<CustomerStep>("menu");
  const [cart, setCart] = useState<Record<string, number>>({ [items[0].id]: 1 });
  const [rating, setRating] = useState(5);
  const total = useMemo(() => items.reduce((sum, item) => sum + item.price * (cart[item.id] ?? 0), 0), [cart, items]);

  const updateCart = (id: string, delta: number) => {
    setCart((current) => ({ ...current, [id]: Math.max(0, (current[id] ?? 0) + delta) }));
  };

  return (
    <div className="vs-view-stack">
      <AudienceBanner>Spectator view</AudienceBanner>
      <div className="vs-customer-stage">
      <section className="vs-customer-story">
        <Pill tone="lime">CUSTOMER EXPERIENCE</Pill>
        <h2>From the QR to<br />Row 12, Seat 34.</h2>
        <p>The venue QR already knows the block. Guests only add their exact row and seat, then order without leaving the action.</p>
        <div className="vs-story-steps">
          <div className="active"><span>01</span><strong>Scan permanent venue QR</strong></div>
          <div><span>02</span><strong>Enter exact seat</strong></div>
          <div><span>03</span><strong>Order & track delivery</strong></div>
        </div>
        <div className="vs-fixed-qr-card"><QrCode /><div><span>PERMANENT LOCATION</span><strong>JLN · EAST BLOCK A</strong><small>Same QR for every event</small></div></div>
      </section>

      <div className="vs-phone-wrap">
        <div className="vs-phone-label"><span>Interactive customer preview</span><Pill tone="green">LIVE UI</Pill></div>
        <div className="vs-phone">
          <div className="vs-phone-top"><span>9:41</span><i /><Wifi /></div>
          {step === "menu" ? (
            <div className="vs-mobile-screen">
              <header className="vs-mobile-header">
                <div className="vs-mobile-brand"><BrandMark /><span>SeatDrop</span></div>
                <button type="button"><ShoppingBag /><b>{Object.values(cart).reduce((sum, value) => sum + value, 0)}</b></button>
              </header>
              <section className="vs-mobile-event" style={{ "--event-accent": event.accent } as React.CSSProperties}>
                <Pill tone="dark">NOW SERVING</Pill>
                <h3>{event.name}</h3>
                <span>{event.date} · JLN Stadium</span>
              </section>
              <section className="vs-seat-strip">
                <div><MapPin /><span>YOUR DELIVERY SEAT</span></div>
                <strong>East A <i /> Row 12 <i /> Seat 34</strong>
                <button type="button">Edit</button>
              </section>
              <div className="vs-mobile-section-head"><div><span>East concourse</span><h4>Match favourites</h4></div><small>8–12 min</small></div>
              <div className="vs-food-list">
                {items.map((item) => (
                  <article key={item.id}>
                    <FoodArt variant={item.art} />
                    <div><h5>{item.name}</h5><p>{item.note}</p><strong>₹{item.price}</strong></div>
                    {(cart[item.id] ?? 0) > 0 ? (
                      <div className="vs-quantity"><button type="button" onClick={() => updateCart(item.id, -1)}><Minus /></button><span>{cart[item.id]}</span><button type="button" onClick={() => updateCart(item.id, 1)}><Plus /></button></div>
                    ) : <button className="vs-add" type="button" onClick={() => updateCart(item.id, 1)}><Plus /></button>}
                  </article>
                ))}
              </div>
              <button className="vs-mobile-cta" type="button" onClick={() => setStep("checkout")} disabled={total === 0}><span>View order</span><strong>₹{total}</strong></button>
            </div>
          ) : null}

          {step === "checkout" ? (
            <div className="vs-mobile-screen vs-checkout-screen">
              <button className="vs-mobile-back" type="button" onClick={() => setStep("menu")}><X /></button>
              <span className="vs-mobile-kicker">DELIVER TO YOUR SEAT</span>
              <h3>Confirm your location</h3>
              <p>Your block came from the venue QR. Add the row and seat printed on your ticket.</p>
              <label><span>Section</span><input value="East A" readOnly /><ShieldCheck /></label>
              <div className="vs-field-row">
                <label><span>Row</span><input value="12" readOnly /></label>
                <label><span>Seat</span><input value="34" readOnly /></label>
              </div>
              <div className="vs-order-summary"><span>{Object.values(cart).reduce((sum, value) => sum + value, 0)} items · Demo UPI</span><strong>₹{total}</strong></div>
              <button className="vs-mobile-cta static" type="button" onClick={() => setStep("success")}><span>Place demo order</span><ArrowRight /></button>
            </div>
          ) : null}

          {step === "success" ? (
            <div className="vs-mobile-screen vs-success-screen">
              <div className="vs-success-icon"><PackageCheck /></div>
              <Pill tone="green">ORDER #SD-1284</Pill>
              <h3>We’re bringing it<br />to your seat.</h3>
              <p>East A · Row 12 · Seat 34</p>
              <div className="vs-order-track">
                <span className="done"><Check /> Order confirmed</span>
                <span className="done"><Check /> Vendor preparing</span>
                <span className="current"><HandPlatter /> Runner R-03 assigned</span>
                <span><MapPin /> Delivered</span>
              </div>
              <div className="vs-eta"><span>Estimated arrival</span><strong>8 min</strong></div>
              <button className="vs-mobile-cta static" type="button" onClick={() => setStep("review")}><span>Preview delivered state</span><ArrowRight /></button>
            </div>
          ) : null}

          {step === "review" ? (
            <div className="vs-mobile-screen vs-review-screen">
              <div className="vs-review-check"><Check /></div>
              <span className="vs-mobile-kicker">DELIVERED · VERIFIED ORDER</span>
              <h3>How was your order?</h3>
              <p>Rate the food separately from the seat delivery.</p>
              <div className="vs-stars" aria-label={`${rating} stars`}>
                {[1, 2, 3, 4, 5].map((star) => <button type="button" onClick={() => setRating(star)} key={star}><Star fill={star <= rating ? "currentColor" : "none"} /></button>)}
              </div>
              <div className="vs-review-tags"><button className="selected" type="button">Tasty</button><button type="button">Good value</button><button className="selected" type="button">Fast delivery</button><button type="button">Accurate order</button></div>
              <label className="vs-review-note"><span>Anything else?</span><textarea placeholder="Optional note for the vendor" /></label>
              <button className="vs-mobile-cta static" type="button" onClick={() => setStep("menu")}><span>Submit review</span><ArrowRight /></button>
            </div>
          ) : null}
        </div>
      </div>
      </div>
    </div>
  );
}

function OrdersView({ eventMode }: { eventMode: EventMode }) {
  const event = EVENT_COPY[eventMode];
  const [stage, setStage] = useState<OrderStage>("new");
  const nextStage: Record<OrderStage, OrderStage | null> = { new: "accepted", accepted: "ready", ready: "delivered", delivered: null };
  const buttonCopy: Record<OrderStage, string> = { new: "Accept order", accepted: "Mark ready", ready: "Hand to runner", delivered: "Delivered" };
  const lane = stage === "new" ? "new" : stage === "accepted" ? "preparing" : stage === "ready" ? "ready" : "completed";

  const orderCard = (
    <article className="vs-live-order">
      <div className="vs-order-top"><Pill tone={stage === "new" ? "orange" : stage === "ready" ? "green" : "neutral"}>{stage === "new" ? "NEW · 00:42" : stage.toUpperCase()}</Pill><span>#SD-1284</span></div>
      <div className="vs-seat-badge"><span>EXACT SEAT</span><strong>East A · Row 12 · Seat 34</strong></div>
      <ul><li><b>1×</b> Steamed veg momos</li><li><b>1×</b> Chilled mango lassi</li></ul>
      <div className="vs-order-total"><span>Demo UPI · Paid</span><strong>₹280</strong></div>
      {stage === "ready" ? <div className="vs-runner-chip"><UserRound /><span>Runner R-03</span><small>Aisle 4</small></div> : null}
      <button type="button" disabled={!nextStage[stage]} onClick={() => nextStage[stage] && setStage(nextStage[stage]!)}>{buttonCopy[stage]} {stage !== "delivered" ? <ArrowRight /> : <Check />}</button>
    </article>
  );

  return (
    <div className="vs-view-stack">
      <AudienceBanner>Vendor view</AudienceBanner>
      <section className="vs-vendor-mobile-head">
        <div className="vs-vendor-mobile-brand"><BrandMark /><div><span>LIVE VENDOR</span><strong>{event.vendor}</strong></div></div>
        <button type="button" aria-label="Vendor menu"><Menu /></button>
        <div className="vs-vendor-mobile-event"><span>{event.name}</span><strong>Stall {event.stall} · East concourse</strong></div>
      </section>
      <section className="vs-ops-header">
        <div><Pill tone="green"><span className="vs-live-dot" /> LIVE</Pill><h2>{event.vendor}</h2><p>{event.name} · Stall {event.stall} · East concourse</p></div>
        <div className="vs-ops-actions"><button type="button"><Pause /> Pause orders</button><button type="button"><Menu /> Sold-out menu</button></div>
      </section>
      <div className="vs-ops-metrics">
        <Metric label="Orders today" value="184" delta="+22% vs last event" icon={<ShoppingBag />} />
        <Metric label="Avg. prep time" value="4m 18s" delta="Inside 6 min target" icon={<Clock3 />} />
        <Metric label="Queue capacity" value="68%" delta="16 of 24 slots" icon={<TrendingUp />} />
        <Metric label="Event GMV" value="₹31.8K" delta="Demo data" icon={<CircleDollarSign />} />
      </div>
      <section className="vs-order-board">
        <div className="vs-order-lane lane-new"><header><div><span className="vs-lane-dot" /><h3>New orders</h3></div><b>{lane === "new" ? 3 : 2}</b></header>{lane === "new" ? orderCard : null}<div className="vs-ghost-order"><span /><span /><span /></div></div>
        <div className="vs-order-lane lane-preparing"><header><div><span className="vs-lane-dot" /><h3>Preparing</h3></div><b>{lane === "preparing" ? 5 : 4}</b></header>{lane === "preparing" ? orderCard : null}<div className="vs-ghost-order"><span /><span /><span /></div></div>
        <div className="vs-order-lane lane-ready"><header><div><span className="vs-lane-dot" /><h3>Ready for runner</h3></div><b>{lane === "ready" ? 3 : 2}</b></header>{lane === "ready" ? orderCard : null}<div className="vs-runner-status"><UsersRound /><div><strong>4 runners active</strong><span>East zone · next pickup 1 min</span></div></div></div>
      </section>
      {lane === "completed" ? <div className="vs-complete-toast"><CheckCircle2 /><div><strong>Order delivered to Row 12, Seat 34</strong><span>The verified review prompt is now available to the customer.</span></div><button type="button" onClick={() => setStage("new")}>Replay demo</button></div> : null}
    </div>
  );
}

function ScorecardView({ eventMode }: { eventMode: EventMode }) {
  const vendorRows = [
    { name: "Delhi Match Bites", sales: "₹1.94L", orders: "516", rating: "4.6", score: 92, decision: "Invite again", tone: "green", quality: 92, accuracy: 97, prep: 91, stock: 94 },
    { name: "Capital Street Kitchen", sales: "₹1.61L", orders: "428", rating: "4.4", score: 86, decision: "Monitor", tone: "orange", quality: 88, accuracy: 94, prep: 87, stock: 90 },
    { name: "North Gate Snacks", sales: "₹1.27L", orders: "340", rating: "3.7", score: 64, decision: "Do not shortlist", tone: "red", quality: 74, accuracy: 86, prep: 64, stock: 78 },
  ];
  const [selectedVendorIndex, setSelectedVendorIndex] = useState(eventMode === "concert" ? 1 : 0);
  const selectedVendor = vendorRows[selectedVendorIndex];
  return (
    <div className="vs-view-stack">
      <AudienceBanner>Venue management view</AudienceBanner>
      <section className="vs-admin-metrics" aria-label="Food and beverage sales summary">
        <Metric label="F&B sales" value="₹4.82L" delta="+18% vs previous event" icon={<CircleDollarSign />} />
        <Metric label="Verified orders" value="1,284" delta="31% digital capture" icon={<ShoppingBag />} />
        <Metric label="Average order" value="₹375" delta="+₹42 vs counter orders" icon={<TrendingUp />} />
        <Metric label="Guest rating" value="4.7 / 5" delta="From 864 reviews" icon={<Star />} />
      </section>
      <section className="vs-panel vs-vendor-table">
        <div className="vs-panel-head"><div><span className="vs-kicker">VENDOR CONTROL</span><h3>Select a vendor to inspect its score</h3></div><Pill tone="neutral">LIVE EVENT · 3 VENDORS</Pill></div>
        <div className="vs-table-head"><span>Vendor</span><span>Sales</span><span>Orders</span><span>Rating</span><span>Score</span><span>Venue status</span></div>
        {vendorRows.map((row, index) => <button className={`vs-table-row ${selectedVendorIndex === index ? "is-selected" : ""}`} type="button" aria-pressed={selectedVendorIndex === index} onClick={() => setSelectedVendorIndex(index)} key={row.name}><span><i className={`vendor-dot tone-${index}`} />{row.name}</span><span>{row.sales}</span><span>{row.orders}</span><span><Star fill="currentColor" /> {row.rating}</span><span><b className={`vs-table-score score-${row.tone}`}>{row.score}</b></span><span><Pill tone={row.tone}>{row.decision}</Pill></span></button>)}
      </section>
      <div className="vs-score-grid">
        <section className="vs-panel vs-vendor-score">
          <div className="vs-panel-head"><div><span className="vs-kicker">VENDOR SCORE DETAIL</span><h3>{selectedVendor.name}</h3></div><Pill tone={selectedVendor.tone}>VIEWING · {selectedVendorIndex + 1} OF 3</Pill></div>
          <div className="vs-score-number"><strong>{selectedVendor.score}</strong><span>/100</span><small>Selected from the vendor table above</small></div>
          <div className="vs-score-bars">
            <div><span>Food quality <b>{selectedVendor.rating} / 5</b></span><i><em style={{ width: `${selectedVendor.quality}%` }} /></i></div>
            <div><span>Order accuracy <b>{selectedVendor.accuracy}%</b></span><i><em style={{ width: `${selectedVendor.accuracy}%` }} /></i></div>
            <div><span>Prep SLA <b>{selectedVendor.prep}%</b></span><i><em style={{ width: `${selectedVendor.prep}%` }} /></i></div>
            <div><span>Stock reliability <b>{selectedVendor.stock}%</b></span><i><em style={{ width: `${selectedVendor.stock}%` }} /></i></div>
          </div>
        </section>
        <section className="vs-panel vs-review-panel">
          <div className="vs-panel-head"><div><span className="vs-kicker">VERIFIED REVIEWS</span><h3>What guests noticed</h3></div><button className="vs-text-button" type="button">View all <ArrowRight /></button></div>
          <div className="vs-review-summary"><div><strong>76%</strong><span>Tasty</span></div><div><strong>71%</strong><span>Fast delivery</span></div><div><strong>68%</strong><span>Good value</span></div></div>
          <blockquote><div className="vs-quote-stars">★★★★★</div><p>“Hot food arrived before the next over. Seat number was spot on.”</p><footer>Verified order · East A, Row 12</footer></blockquote>
          <blockquote><div className="vs-quote-stars">★★★★☆</div><p>“Quick delivery. Would like one more vegetarian combo.”</p><footer>Verified order · East B, Row 8</footer></blockquote>
        </section>
      </div>
    </div>
  );
}

export default function VenueShowcase() {
  const [view, setView] = useState<View>("opportunities");
  const [eventMode, setEventMode] = useState<EventMode>("cricket");
  const event = EVENT_COPY[eventMode];
  const persona: Persona = view === "scorecard" ? "venue" : view === "customer" ? "customer" : "vendor";
  const account = persona === "venue"
    ? { initials: "JO", name: "JLN Operations", caption: "Venue administrator" }
    : persona === "customer"
      ? { initials: "GA", name: "Guest preview", caption: "Customer experience" }
      : { initials: "DM", name: "Delhi Match Bites", caption: "Verified vendor" };

  return (
    <div className="vs-demo-page">
      <nav className="vs-demo-switcher" aria-label="Demo screen switcher">
        <span>DEMO SCREENS</span>
        <div>
          {NAV_ITEMS.map((item) => (
            <button className={view === item.id ? "active" : ""} type="button" key={item.id} onClick={() => setView(item.id)}>
              {item.label}
            </button>
          ))}
        </div>
      </nav>

      <div className={`vs-shell vs-role-${persona}`}>
      <aside className="vs-sidebar">
        <div className="vs-brand"><BrandMark /><div><strong>SeatDrop</strong><span>VENUE COMMERCE OS</span></div></div>
        <div className="vs-venue-switcher"><span>PERMANENT VENUE</span><button type="button"><div className="vs-venue-avatar">JLN</div><div><strong>Jawaharlal Nehru</strong><small>New Delhi · 60K seats</small></div><ChevronDown /></button></div>
        <div className="vs-sidebar-principle"><QrCode /><div><span>VENUE-BOUND QR</span><strong>Events rotate.<br />SeatDrop stays.</strong></div></div>
        <div className="vs-user"><div className="vs-avatar">{account.initials}</div><div><strong>{account.name}</strong><span>{account.caption}</span></div><ChevronDown /></div>
      </aside>

      <main className="vs-main">
        <header className="vs-topbar">
          <div className="vs-top-title"><span>{NAV_ITEMS.find((item) => item.id === view)?.caption}</span><h1>{NAV_ITEMS.find((item) => item.id === view)?.label}</h1></div>
          <div className="vs-event-switch">
            <span>ACTIVE EVENT</span>
            <div><button className={eventMode === "cricket" ? "active" : ""} type="button" onClick={() => setEventMode("cricket")}>Cricket</button><button className={eventMode === "concert" ? "active" : ""} type="button" onClick={() => setEventMode("concert")}>Concert</button></div>
          </div>
          <div className="vs-active-event"><i style={{ background: event.accent }} /><div><strong>{event.name}</strong><span>{event.date}</span></div><TicketCheck /></div>
        </header>

        <div className={`vs-content vs-content-${view}`}>
          {view === "opportunities" ? <OpportunitiesView onOpen={() => { setEventMode("concert"); setView("analytics"); }} /> : null}
          {view === "analytics" ? <AnalyticsView eventMode={eventMode} /> : null}
          {view === "customer" ? <CustomerView key={eventMode} eventMode={eventMode} /> : null}
          {view === "orders" ? <OrdersView key={eventMode} eventMode={eventMode} /> : null}
          {view === "scorecard" ? <ScorecardView eventMode={eventMode} /> : null}
        </div>
      </main>
      </div>
    </div>
  );
}
