import { ImageResponse } from "next/og";
import { logoDataUri, logoWidth } from "@/components/brand/logo-svg";
import { site } from "@/lib/site";

export const ogSize = { width: 1200, height: 630 };

// Shared social card for local and event pages.
export function ogCard({ eyebrow, title, footer }: { eyebrow: string; title: string; footer: string }) {
  const [before, em, after] = title.includes("*") ? title.split("*") : [title, "", ""];
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#4a2f5c",
          color: "#f6eef9",
          padding: 80,
          fontFamily: "serif",
          border: "14px solid #3a2449",
        }}
      >
        <div style={{ fontSize: 24, letterSpacing: 8, color: "#d9bfe8", textTransform: "uppercase", display: "flex" }}>
          {eyebrow}
        </div>
        <div style={{ fontSize: 86, lineHeight: 1.05, display: "flex", flexWrap: "wrap" }}>
          <span>{before}</span>
          {em ? <span style={{ color: "#d9bfe8", fontStyle: "italic", margin: "0 18px" }}>{em}</span> : null}
          {after ? <span>{after}</span> : null}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: 28, color: "#c6aed6" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={logoDataUri("dark")} alt={`${site.name} logo`} width={logoWidth(56)} height={56} />
          <span>{footer}</span>
        </div>
      </div>
    ),
    ogSize,
  );
}
