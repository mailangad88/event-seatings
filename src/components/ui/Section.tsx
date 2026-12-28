import Image from "next/image";
import { Reveal } from "../Reveal";

export type Tone = "default" | "sand" | "blush" | "sage" | "dark" | "white";

const tones: Record<Tone, string> = {
  default: "",
  white: "bg-surface",
  sand: "tone-sand",
  blush: "tone-blush",
  sage: "tone-sage",
  dark: "tone-dark bg-espresso",
};
const floralTones = new Set<Tone>(["sand", "blush", "sage"]);

// Hand-painted watercolor floral spray (public/brand/floral-spray.webp), used as a soft accent on
// pastel-toned sections: a real design touch rather than a flat tint. Decorative only (aria-hidden),
// pinned to the section's outer edge (not the text column) and hidden below lg, so it never sits
// over the eyebrow/title or crowds a phone or tablet layout.
function FloralAccent({ side }: { side: "left" | "right" }) {
  return (
    <Image
      src="/brand/floral-spray.webp"
      alt=""
      aria-hidden
      width={360}
      height={360}
      className={`pointer-events-none absolute top-1/2 hidden w-24 -translate-y-1/2 select-none opacity-60 lg:block lg:w-32 ${
        side === "left" ? "-left-6" : "-right-6 rotate-180"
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
  /** Adds a soft watercolor floral accent at the section's outer edges (pastel tones only). */
  floral?: boolean;
  className?: string;
  children?: React.ReactNode;
}) {
  const hasHead = eyebrow || title || intro || action;
  return (
    <section id={id} className={`relative overflow-hidden ${tones[tone]} ${className}`}>
      {floral && floralTones.has(tone) && (
        <>
          <FloralAccent side="left" />
          <FloralAccent side="right" />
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
