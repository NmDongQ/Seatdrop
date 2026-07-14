import { ExternalLink, MapPin, Printer, TriangleAlert } from "lucide-react";
import QRCode from "qrcode";
import { useEffect, useMemo, useState } from "react";

function safeParam(query: URLSearchParams, name: string, fallback: string): string {
  return (query.get(name) ?? fallback).trim().replace(/[^A-Za-z0-9-]/g, "").slice(0, 12);
}

export default function QrPoster() {
  const query = useMemo(() => new URLSearchParams(window.location.search), []);
  const block = safeParam(query, "block", safeParam(query, "section", "A"));
  const orderUrl = useMemo(() => {
    const configured = import.meta.env.VITE_PUBLIC_ORDER_URL?.trim();
    const url = new URL(configured || window.location.origin);
    url.search = new URLSearchParams({ block }).toString();
    return url.toString();
  }, [block]);
  const localOnly = ["localhost", "127.0.0.1", "::1"].includes(new URL(orderUrl).hostname);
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
        <p className="eyebrow">ORDER TO YOUR BLOCK</p>
        <h1>Scan. Order.<br />Stay with the match.</h1>
        <p className="poster-copy">Food and drinks delivered to the front, middle or rear of this seating block.</p>
        <div className="poster-qr">
          {qrData ? <img src={qrData} alt={`Order QR for block ${block}`} /> : <span>Preparing QR…</span>}
        </div>
        <div className="poster-seat"><MapPin size={22} /><strong>Block {block} · Choose your position after scanning</strong></div>
        <p className="poster-foot">Use the same QR throughout this block. No app or sign-up.</p>
      </section>
      {localOnly ? (
        <div className="poster-warning" role="alert">
          <TriangleAlert size={19} />
          <span>This QR contains localhost and will not open on a phone. Set VITE_PUBLIC_ORDER_URL to your Mac LAN address or hosted URL.</span>
        </div>
      ) : null}
      <div className="poster-actions">
        <button type="button" onClick={() => window.print()}><Printer size={18} /> Print poster</button>
        <a href={orderUrl}><ExternalLink size={18} /> Test order link</a>
      </div>
    </main>
  );
}
