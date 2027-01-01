import { Icon } from "@/components/ui";
import { site } from "@/lib/site";

// "Email us, and here's what to send" card for rental companies. The button opens an email with the list filled in.
export function EmailUs({ subject, items, button, note }: { subject: string; items: string[]; button: string; note: React.ReactNode }) {
  const body = items.map((t) => `${t}:`).join("\n\n");
  const href = `mailto:${site.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return (
    <div className="card max-w-3xl p-6 sm:p-8">
      <p className="leading-7">
        Write to <a href={href} className="link">{site.email}</a> and include:
      </p>
      <ul className="mt-4 space-y-2 leading-7">
        {items.map((t) => (
          <li key={t} className="flex gap-2">
            <Icon name="check" size={18} className="mt-1 shrink-0 text-gold" /> {t}
          </li>
        ))}
      </ul>
      <a href={href} className="btn-primary mt-6">{button}</a>
      <p className="mt-4 text-sm text-muted">{note}</p>
    </div>
  );
}
