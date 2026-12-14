"use client";
export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui", display: "grid", placeItems: "center", minHeight: "100vh", color: "#0f1a33" }}>
        <div style={{ textAlign: "center" }}>
          <h1 style={{ fontSize: 22, fontWeight: 600 }}>Something went wrong</h1>
          <p style={{ color: "#4b628f" }}>Please try again. If the problem continues, contact OceanX support.</p>
          <button onClick={reset} style={{ marginTop: 16, padding: "10px 18px", borderRadius: 12, background: "#0f1a33", color: "#fff", border: 0 }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
