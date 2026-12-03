import Script from "next/script";
import type { Locale } from "@/i18n/config";

/** Brand accent (--color-signal in globals.css): Smartsupp uses it for the bubble, header and visitor messages. */
const BRAND_COLOR = "#0b45c4";

/**
 * Smartsupp live chat. Rendered from the root layout when a chat key is set (Admin → Settings → Business
 * profile → Live chat) and the viewer isn't staff (staff answer chats from the Smartsupp dashboard / app).
 *
 * Styled to match the store: brand-blue bubble on the bottom right, lined up with the WhatsApp button on the
 * bottom left (16px from the edges on phones, 24px from sm up), and the widget speaks the visitor's language
 * (English / Spanish). Nothing about the visitor is sent automatically: the privacy policy says they choose
 * what to share in the chat.
 *
 * Loaded "lazyOnload" (after the page is idle) so it never slows down the first paint.
 * The widget hides while one of our own dialogs is open (html.pp-modal-open, see globals.css).
 * Logo, greeting, agent photos and opening hours are set in Smartsupp itself (Settings → Chat box).
 */
export function LiveChat({ chatKey, locale }: { chatKey: string; locale: Locale }) {
  const init = `
var _smartsupp = _smartsupp || {};
_smartsupp.key = ${JSON.stringify(chatKey)};
_smartsupp.color = ${JSON.stringify(BRAND_COLOR)};
_smartsupp.orientation = 'right';
_smartsupp.offsetX = window.innerWidth < 640 ? 16 : 24;
_smartsupp.offsetY = window.innerWidth < 640 ? 16 : 24;
_smartsupp.zIndex = 55;
window.smartsupp||(function(d) {
  var s,c,o=smartsupp=function(){ o._.push(arguments)};o._=[];
  s=d.getElementsByTagName('script')[0];c=d.createElement('script');
  c.type='text/javascript';c.charset='utf-8';c.async=true;
  c.src='https://www.smartsuppchat.com/loader.js?';s.parentNode.insertBefore(c,s);
})(document);
smartsupp('language', ${JSON.stringify(locale)});
`;
  return <Script id="smartsupp-chat" strategy="lazyOnload" dangerouslySetInnerHTML={{ __html: init }} />;
}
