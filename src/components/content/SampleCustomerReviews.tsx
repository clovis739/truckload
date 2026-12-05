import samples from '@/content/sample-customer-reviews.json';
import {Stars} from '@/components/Stars';
import {getT} from '@/i18n/server';
import {ReviewAvatar} from './ReviewAvatar';
import {ReviewScroller} from './ReviewScroller';


export async function SampleCustomerReviews({className='container-pp py-10'}:{className?:string}){
  if(process.env.NODE_ENV!=='development')return null;
  const t=await getT();
  return <section data-sample-reviews className={className}>
    <h2 className="text-balance text-2xl font-bold text-ink">{t(' Customer reviews')}</h2>
    <p className="mt-2 max-w-3xl text-pretty text-sm text-muted">{t(samples.disclosure)}</p>
    <ReviewScroller>{samples.reviews.map(review=><li key={review.id} className="card flex w-[min(82vw,22rem)] shrink-0 flex-col p-5">
      <div className="flex items-center gap-3"><ReviewAvatar seed={review.id}/><div><p className="font-semibold text-ink">{review.author}</p><span className="text-xs font-medium text-muted">{t('Sample review')}</span></div></div>
      <div className="mt-3 flex items-center gap-2"><Stars value={review.rating} size="h-4 w-4" filledClassName="fill-yellow-400 text-yellow-400"/><span className="text-xs font-semibold tabular-nums text-ink">{review.rating}/5</span></div>
      <p className="mt-3 text-xs font-semibold text-ink">{t(review.topic)}</p>
      <p className="mt-2 text-sm leading-relaxed text-ink/80">{review.text}</p>
    </li>)}</ReviewScroller>
  </section>;
}
