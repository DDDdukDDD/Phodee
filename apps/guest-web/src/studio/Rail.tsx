const ICONS = {
  studio: <><rect x="3" y="4" width="18" height="16" /><path d="m3 16 5-5 5 5 3-3 5 5" /><circle cx="16" cy="9" r="1.6" /></>,
  sent: <path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" />,
  events: <><rect x="3" y="5" width="18" height="16" /><path d="M3 10h18M8 2v5M16 2v5" /></>,
  prep: <><circle cx="12" cy="12" r="9" /><path d="m8 12 3 3 5-6" /></>,
  plans: <><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.5" cy="8.5" r="1.5" /></>,
  requests: <><path d="M3 13v7h18v-7l-3-9H6z" /><path d="M3 13h5l1.5 3h5L16 13h5" /></>,
};

export interface RailItem {
  id: string;
  icon: keyof typeof ICONS;
  label: string;
  /** Something here needs a person. */
  alert?: string;
}

/** Main menu: a column on the left, or a bar at the bottom of upright screens. */
export function Rail(props: { items: RailItem[]; current: string; onGo: (id: string) => void }) {
  return (
    <nav className="rail" aria-label="เมนูหลัก">
      {props.items.map((m) => (
        <button
          type="button"
          key={m.id}
          aria-current={props.current === m.id ? "page" : undefined}
          onClick={() => props.onGo(m.id)}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">{ICONS[m.icon]}</svg>
          {m.label}
          {m.alert && <em>{m.alert}</em>}
        </button>
      ))}
    </nav>
  );
}
