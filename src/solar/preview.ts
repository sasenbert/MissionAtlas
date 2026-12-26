export function solarPreview(host:HTMLElement){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  const stage=document.querySelector<HTMLElement>(".stage")!;
  let frame=0,active=false,position=0,last=0;
  let view:ReturnType<typeof import('./sky').sky>|undefined;
  function paint(now:number){
    frame=0;
    if(!active||!view)return;
    const rect=host.getBoundingClientRect();
    const fade=Math.min(1,Math.max(0,rect.top/innerHeight));
    stage.style.opacity=String(fade);
    stage.style.visibility=fade===0?'hidden':'visible';
    const progress=Math.max(0,Math.min(1,-rect.top/Math.max(1,rect.height-innerHeight)));
    const dt=Math.min(.05,(now-last)/1000);
    last=now;
    position=reduced?1:position+(progress-position)*(1-Math.exp(-dt*5.2));
    view.draw(Date.now(),position);
    if(!reduced&&Math.abs(position-progress)>.0001)start();
  }
  window.setInterval(start,1000);
  function start(){if(active&&view&&!frame)frame=requestAnimationFrame(paint)}
  new IntersectionObserver(async ([entry],observer)=>{
    if(!entry.isIntersecting)return;
    observer.disconnect();
    const {sky}=await import('./sky');
    view=sky(host.querySelector('.solar-sky')!,true);
    start();
  },{rootMargin:'0px 0px -2% 0px'}).observe(host);
  new IntersectionObserver(([entry])=>{active=entry.isIntersecting; if(!active){stage.style.opacity='';stage.style.visibility=''} start()}).observe(host);
  addEventListener('scroll',start,{passive:true});
  addEventListener('resize',start);
}
