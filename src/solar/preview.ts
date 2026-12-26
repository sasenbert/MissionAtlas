export function solarPreview(host:HTMLElement){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let frame=0,active=false;
  let view:ReturnType<typeof import('./sky').sky>|undefined;
  function paint(){
    frame=0;
    if(!active||!view)return;
    const rect=host.getBoundingClientRect();
    const progress=Math.max(0,Math.min(1,-rect.top/Math.max(1,rect.height-innerHeight)));
    view.draw(Date.now(),reduced?1:progress);
  }
  window.setInterval(start,1000);
  function start(){if(active&&view&&!frame)frame=requestAnimationFrame(paint)}
  new IntersectionObserver(async ([entry],observer)=>{
    if(!entry.isIntersecting)return;
    observer.disconnect();
    const {sky}=await import('./sky');
    view=sky(host.querySelector('.solar-sky')!,true);
    start();
  },{rootMargin:'500px'}).observe(host);
  new IntersectionObserver(([entry])=>{active=entry.isIntersecting;start()}).observe(host);
  addEventListener('scroll',start,{passive:true});
  addEventListener('resize',start);
}
