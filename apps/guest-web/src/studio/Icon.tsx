const SHAPES = {
  plus: <path d="M12 5v14M5 12h14" />,
  camera: <><path d="M3 8h4l2-3h6l2 3h4v11H3z" /><circle cx="12" cy="13" r="3.5" /></>,
  search: <><circle cx="11" cy="11" r="6" /><path d="m20 20-4.5-4.5" /></>,
  close: <path d="m6 6 12 12M18 6 6 18" />,
  move: <><path d="M3 6h6l2 2h10v11H3z" /><path d="M9 13.5h6M12.5 11l2.5 2.5-2.5 2.5" /></>,
  qr: <><path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4z" /><path d="M14 14h2v2h-2zM18 18h2v2h-2zM18 14h2M14 20v-2" /></>,
  more: <path strokeWidth="3" d="M5 12h.01M12 12h.01M19 12h.01" />,
  brush: <><path d="M4 20c3 0 5-1 5-4a3 3 0 0 0-3-3c-2 0-3 2-2 7z" /><path d="M9 14 19 4l2 2L11 16" /></>,
  back: <path d="M9 14 4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3" />,
  phone: <path d="M7 2h10v20H7zM11 18.5h2" />,
  folder: <path d="M3 6h7l2 3h9v11H3z" />,
  image: <path d="M3 5h18v14H3zM3 16l5-5 5 5 3-3 5 4" />,
  calendar: <path d="M3 6h18v15H3zM3 11h18M8 3v5M16 3v5" />,
  card: <path d="M7 3h10v18H7zM10 7h4M10 11h4M10 15h4" />,
  sent: <path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" />,
  team: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-4 3-6 6.5-6s6.5 2 6.5 6M18 8v6M15 11h6" /></>,
  latest: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
};

/** Thin line icons, drawn to match the main menu. */
export const Icon = ({ name }: { name: keyof typeof SHAPES }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{SHAPES[name]}</svg>
);
