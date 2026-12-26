export function motion() {
  const items = [...document.querySelectorAll<HTMLElement>('.story figure:not(:has(.range))')];
  const visible = new Set<HTMLElement>();
  let frame=0;
  function paint() {
    frame=0;
    const height=innerHeight;
    for(const item of visible) {
      const box=item.getBoundingClientRect();
      const depth=Math.max(-1,Math.min(1,(box.top+box.height/2-height/2)/height));
      item.style.setProperty('--pitch',depth*10+'deg');
      item.style.setProperty('--lift',depth*24+'px');
    }
    document.body.style.setProperty('--drift',-scrollY/Math.max(1,document.body.scrollHeight)*7+'vh');
  }
  const schedule=()=>{if(!frame)frame=requestAnimationFrame(paint)};
  const observer=new IntersectionObserver(entries=>{
    for(const entry of entries){
      const item=entry.target as HTMLElement;
      if(entry.isIntersecting)visible.add(item);
      else visible.delete(item);
    }
    schedule();
  },{rootMargin:'100px'});
  for(const item of items){
    observer.observe(item);
    item.onpointermove=e=>{
      if(e.pointerType!=='mouse')return;
      const r=item.getBoundingClientRect();
      item.style.setProperty('--mx',((e.clientX-r.left)/r.width-.5)*10+'deg');
      item.style.setProperty('--my',(.5-(e.clientY-r.top)/r.height)*9+'deg');
    };
    item.onpointerleave=()=>{
      item.style.removeProperty('--mx');
      item.style.removeProperty('--my');
    };
  }
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',schedule);
}
