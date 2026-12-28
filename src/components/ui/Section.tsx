import Image from "next/image";
import { Reveal } from "../Reveal";

export type Tone = "default" | "sand" | "dark" | "white";

const tones: Record<Tone, string> = {
  default: "",
  white: "bg-surface",
  sand: "tone-sand",
  dark: "tone-dark bg-espresso",
};

// Hand-painted watercolor floral spray (public/brand/floral-spray.webp), used as a soft corner accent
// on sand-toned sections: a real design touch rather than a flat tint. Decorative only (aria-hidden),
// kept out of the document flow so it never crowds the text or buttons above it.
function FloralAccent({ corner }: { corner: "tl" | "br" }) {
  return (
    <Image
      src="/brand/floral-spray.webp"
      alt=""
      aria-hidden
      width={360}
      height={360}
      className={`pointer-events-none absolute hidden h-auto w-40 select-none opacity-80 sm:block md:w-56 ${
        corner === "tl" ? "-top-8 -left-8" : "-bottom-8 -right-8 rotate-180"
      }`}
    />
  );
}

// Standard page section: optional eyebrow, title, intro and a right-aligned action.
export function Section({
  id,
  eyebrow,
  title,
  intro,
  action,
  tone = "default",
  center = false,
  floral = false,
  className = "",
  children,
}: {
  id?: string;
  eyebrow?: React.ReactNode;
  title?: React.ReactNode;
  intro?: React.ReactNode;
  action?: React.ReactNode;
  tone?: Tone;
  center?: boolean;
  /** Adds a soft watercolor floral accent in the section's corners (sand-toned sections only). */
  floral?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const hasHead = eyebrow || title || intro || action;
  return (
    <section id={id} className={`relative overflow-hidden ${tones[tone]} ${className}`}>
      {floral && tone === "sand" && (
        <>
          <FloralAccent corner="tl" />
          <FloralAccent corner="br" />
        </>
      )}
      <div className="container-x section-y relative">
        {hasHead && (
          <Reveal
            className={`flex flex-wrap gap-6 ${center ? "flex-col items-center text-center" : "items-end justify-between"}`}
          >
            <div className={center ? "max-w-3xl" : "max-w-2xl"}>
              {eyebrow && <p className="eyebrow">{eyebrow}</p>}
              {title && <h2 className="display-2 mt-3">{title}</h2>}
              {intro && <p className="lede mt-4">{intro}</p>}
            </div>
            {action}
          </Reveal>
        )}
        {children && <div className={hasHead ? "mt-10 md:mt-12" : ""}>{children}</div>}
      </div>
    </section>
  );
}
