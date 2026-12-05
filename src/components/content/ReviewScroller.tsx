"use client";

import {useEffect,useRef,useState,type ReactNode} from 'react';
import {useI18n} from '@/i18n/client';

/** Native horizontal scrolling, with a duplicate track for a seamless visual loop. */
export function ReviewScroller({children}:{children:ReactNode}){
  const {t}=useI18n();
  const viewport=useRef<HTMLDivElement>(null);
  const group=useRef<HTMLUListElement>(null);
  const width=useRef(0);
  const hovered=useRef(false);
  const focused=useRef(false);
  const visible=useRef(false);
  const dragging=useRef(false);
  const resumeAfter=useRef(0);
  const [reducedMotion,setReducedMotion]=useState(true);

  useEffect(()=>{
    const media=window.matchMedia('(prefers-reduced-motion: reduce)');
    const update=()=>setReducedMotion(media.matches);update();
    media.addEventListener('change',update);
    const observer=new ResizeObserver(()=>{width.current=group.current?.getBoundingClientRect().width||0;});
    if(group.current)observer.observe(group.current);
    const intersection=new IntersectionObserver(([entry])=>{visible.current=entry.isIntersecting;});
    if(viewport.current)intersection.observe(viewport.current);
    const release=()=>{if(dragging.current){dragging.current=false;resumeAfter.current=performance.now()+1800;}};
    window.addEventListener('pointerup',release);
    window.addEventListener('pointercancel',release);
    return ()=>{media.removeEventListener('change',update);observer.disconnect();intersection.disconnect();window.removeEventListener('pointerup',release);window.removeEventListener('pointercancel',release);};
  },[]);

  useEffect(()=>{
    const element=viewport.current;
    if(!element||reducedMotion)return;
    let frame=0;let previous=performance.now();let position=element.scrollLeft;
    const advance=(now:number)=>{
      const elapsed=Math.min(now-previous,64);previous=now;
      if(visible.current&&!document.hidden&&!hovered.current&&!focused.current&&!dragging.current&&now>=resumeAfter.current&&width.current>element.clientWidth){
        position=(position+elapsed*0.03)%width.current;
        element.scrollLeft=position;
      }else position=element.scrollLeft;
      frame=requestAnimationFrame(advance);
    };
    frame=requestAnimationFrame(advance);
    return ()=>cancelAnimationFrame(frame);
  },[reducedMotion]);

  return <div className="mt-5 min-w-0" onPointerEnter={event=>{if(event.pointerType==='mouse')hovered.current=true;}} onPointerLeave={()=>{hovered.current=false;}}
    onFocusCapture={event=>{focused.current=event.target.matches(':focus-visible');}} onBlurCapture={event=>{if(!event.currentTarget.contains(event.relatedTarget))focused.current=false;}}>
    <div ref={viewport} role="region" aria-label={t('Review carousel')} tabIndex={0} data-lenis-prevent
      onPointerDown={()=>{dragging.current=true;focused.current=false;}} onWheel={()=>{resumeAfter.current=performance.now()+1800;}}
      onKeyDown={event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key))resumeAfter.current=performance.now()+1800;}}
      className="overflow-x-auto rounded-xl pb-2 outline-offset-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="flex w-max">
        <ul ref={group} className="flex shrink-0 items-stretch gap-4 pr-4">{children}</ul>
        <ul aria-hidden="true" inert className="flex shrink-0 items-stretch gap-4 pr-4 motion-reduce:hidden">{children}</ul>
      </div>
    </div>
  </div>;
}
