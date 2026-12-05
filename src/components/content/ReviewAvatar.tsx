/** Decorative illustrations, never photographs or claimed portraits of reviewers. */
export function ReviewAvatar({seed}:{seed:string}){
  let hash=0;for(const char of seed)hash=(Math.imul(hash,31)+char.charCodeAt(0))>>>0;
  const skins=['#f1c7a5','#c98c65','#8e583e','#643f32'];
  const shirts=['#315b72','#656044','#755584','#a75b47','#40745f'];
  const backgrounds=['#e6edf1','#eeede5','#eee7f1','#f3e8e2','#e5eee8'];
  const color=hash%shirts.length;
  return <svg aria-hidden="true" focusable="false" viewBox="0 0 64 64" className="h-12 w-12 shrink-0 rounded-full">
    <circle cx="32" cy="32" r="32" fill={backgrounds[color]}/>
    <path d="M8 64v-7c0-13 11-20 24-20s24 7 24 20v7" fill={shirts[color]}/>
    <path d="M26 35h12v11c-4 4-8 4-12 0" fill={skins[hash%skins.length]}/>
    <ellipse cx="32" cy="27" rx="14" ry="17" fill={skins[hash%skins.length]}/>
    {hash%3===0?<path d="M18 27V18C18 3 47 4 47 21v9l-6-11c-7 6-14 4-18 1l-5 7Z" fill="#302a29"/>:hash%3===1?<path d="M18 24C13 8 29 5 38 9c12 1 11 12 8 19l-5-10-18 1Z" fill="#51402f"/>:<path d="M17 28V18c1-15 30-15 31 0v24l-7-7V19H23v16l-6 7Z" fill="#322c2b"/>}
    <circle cx="27" cy="27" r="1.2" fill="#302a29"/><circle cx="37" cy="27" r="1.2" fill="#302a29"/>
    <path d="M28 34q4 4 8 0" fill="none" stroke="#6f4038" strokeWidth="1.5" strokeLinecap="round"/>
    {hash%4===0&&<g fill="none" stroke="#302a29" strokeWidth="1.2"><rect x="22" y="23" width="9" height="8" rx="3"/><rect x="33" y="23" width="9" height="8" rx="3"/><path d="M31 26h2"/></g>}
  </svg>;
}
