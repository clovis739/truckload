/** Only canonical public document paths belong in a search sitemap. */
export function isSitemapPath(path:string){
 if(!path.startsWith('/')||path.startsWith('//')||/[?#]/.test(path))return false;
 if(/\.[a-z0-9]{2,8}$/i.test(path))return false;
 if(/^\/(?:es\/)?(?:dashboard|admin|api|account|cart|checkout|orders|login|register|forgot-password|reset-password|search|status|maintenance|offline|reports|sell|sellers|messages|auctions|buy-now|bids|__not-found)(?:\/|$)/i.test(path))return false;
 if(/^\/(?:es\/)?(?:Homepage|liquidation-pallets-columbus-ohio)\/?$/i.test(path))return false;
 if(/^\/(?:es\/)?blog\/(?:remex-|auction-bidding-strategy(?:\/|$))/.test(path))return false;
 if(/^\/(?:es\/)?help\/(?:how-bidding-works|paying-for-won-auctions|retracting-a-bid)\/?$/.test(path))return false;
 // Product descriptions are English-only; their Spanish duplicates explicitly send noindex.
 if(/^\/es\/lots\/[^/]+\/?$/.test(path))return false;
 return true;
}
