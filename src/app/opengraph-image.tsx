import { ImageResponse } from "next/og";
import { logoDataUri, logoWidth } from "@/components/brand/logo-svg";
import { site } from "@/lib/site";

export const alt = "Beyond Chiavari logo: event rentals in Chicago and the suburbs";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#fdfbfc",
          color: "#4a2f5c",
          padding: 80,
          borderBottom: "18px solid #834ea0",
          fontFamily: "serif",
        }}
      >
        <img src={logoDataUri("light")} alt={`${site.name} logo`} width={logoWidth(120)} height={120} />
        <div style={{ fontSize: 64, lineHeight: 1.1, display: "flex", flexDirection: "column" }}>
          <span>Chairs, tables, linens and tents</span>
          <span style={{ color: "#834ea0" }}>for every Chicago event.</span>
        </div>
        <div style={{ fontSize: 30, color: "#9a66ae", display: "flex" }}>Free quotes from local rental shops · beyondchiavari.com</div>
      </div>
    ),
    size,
  );
}
