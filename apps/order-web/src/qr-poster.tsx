import { ExternalLink, MapPin, Printer } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";

function safeParam(query: URLSearchParams, name: string, fallback: string): string {
  return (query.get(name) ?? fallback).trim().replace(/[^A-Za-z0-9-]/g, "").slice(0, 12);
}

export default function QrPoster() {
  const query = useMemo(() => new URLSearchParams(window.location.search), []);
  const section = safeParam(query, "section", "A");
  const row = safeParam(query, "row", "12");
  const seat = safeParam(query, "seat", "34");
  const orderUrl = useMemo(() => {
    const configured = import.meta.env.VITE_PUBLIC_ORDER_URL?.trim();
    const url = new URL(configured || window.location.origin);
    url.search = new URLSearchParams({ section, row, seat }).toString();
    return url.toString();
  }, [row, seat, section]);
  const [qrData, setQrData] = useState("");

  useEffect(() => {
    void QRCode.toDataURL(orderUrl, {
      width: 720,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#0c2418", light: "#ffffff" },
    }).then(setQrData);
  }, [orderUrl]);

  return (
    <main className="poster-page">
      <section className="poster-sheet">
        <div className="poster-brand"><span>S</span><strong>SeatDrop</strong></div>
        <p className="eyebrow">ORDER TO YOUR SEAT</p>
        <h1>Scan. Order.<br />Stay with the match.</h1>
        <p className="poster-copy">Food and drinks delivered from the concession stand to this seat.</p>
        <div className="poster-qr">
          {qrData ? <img src={qrData} alt={`Order QR for section ${section}, row ${row}, seat ${seat}`} /> : <span>Preparing QR…</span>}
        </div>
        <div className="poster-seat"><MapPin size={22} /><strong>Section {section} · Row {row} · Seat {seat}</strong></div>
        <p className="poster-foot">No app. No sign-up. UPI and pay-at-seat options.</p>
      </section>
      <div className="poster-actions">
        <button type="button" onClick={() => window.print()}><Printer size={18} /> Print poster</button>
        <a href={orderUrl}><ExternalLink size={18} /> Test order link</a>
      </div>
    </main>
  );
}
