export const WHATSAPP_SUPPORT_URL =
  'https://wa.me/258864562241?text=Ol%C3%A1%20preciso%20de%20ajuda%20no%20servidor';
export const SUPPORT_PHONE_DISPLAY = '864562241';

export function buildWhatsappUrl(phone) {
  const digits = String(phone || SUPPORT_PHONE_DISPLAY).replace(/\D/g, '') || SUPPORT_PHONE_DISPLAY;
  const full = digits.length === 9 ? `258${digits}` : digits;
  return `https://wa.me/${full}?text=Ol%C3%A1%20preciso%20de%20ajuda%20no%20servidor`;
}

export default function SupportButton({ whatsappNumber }) {
  const display = String(whatsappNumber || SUPPORT_PHONE_DISPLAY).trim() || SUPPORT_PHONE_DISPLAY;
  const href = buildWhatsappUrl(display);
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Suporte no WhatsApp ${display}`}
      className="fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 rounded-full bg-[#22C55E] hover:bg-green-600 text-white px-4 py-3 shadow-lg shadow-black/40 font-semibold text-sm transition-transform hover:scale-105 cursor-pointer"
    >
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className="w-5 h-5 shrink-0"
        aria-hidden="true"
      >
        <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2zm5.82 14.23c-.24.68-1.41 1.3-1.94 1.38-.5.07-1.12.1-1.81-.12-.42-.13-.95-.31-1.64-.61-2.89-1.25-4.78-4.16-4.92-4.35-.14-.19-1.17-1.56-1.17-2.97 0-1.42.74-2.11 1-2.4.26-.29.57-.36.76-.36h.55c.18 0 .42-.07.65.5.24.58.82 2 .89 2.14.07.14.12.31.02.5-.1.19-.14.31-.29.48-.14.17-.3.38-.43.51-.14.14-.29.29-.12.58.17.29.74 1.22 1.59 1.98 1.09.97 2.01 1.27 2.3 1.42.29.14.46.12.62-.07.17-.19.72-.84.91-1.12.19-.29.38-.24.65-.14.26.1 1.67.79 1.96.93.29.14.48.22.55.34.07.12.07.69-.17 1.37z" />
      </svg>
      <span className="hidden sm:inline">Suporte</span>
    </a>
  );
}
