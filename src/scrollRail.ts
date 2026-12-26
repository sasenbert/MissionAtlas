export function scrollRail(jump:(top:number)=>void){
  const rail=document.createElement('div');
  rail.className='rail';
  rail.setAttribute('aria-hidden','true');
  const thumb=rail.appendChild(document.createElement('i'));
  document.body.append(rail);
  const range=()=>Math.max(1,document.documentElement.scrollHeight-innerHeight);
  const travel=()=>rail.clientHeight-thumb.offsetHeight;
  const paint=()=>thumb.style.transform='translateY('+travel()*scrollY/range()+'px)';
  let grab=0;
  function seek(event:PointerEvent){
    const ratio=(event.clientY-grab)/Math.max(1,travel());
    jump(ratio*range());
  }
  rail.onpointerdown=e=>{
    if(e.button!==0)return;
    rail.setPointerCapture(e.pointerId);
    grab=e.target===thumb?e.clientY-thumb.getBoundingClientRect().top:thumb.offsetHeight/2;
    seek(e);
  };
  rail.onpointermove=e=>{if(rail.hasPointerCapture(e.pointerId))seek(e)};
  window.addEventListener('scroll',paint,{passive:true});
  new ResizeObserver(paint).observe(document.body);
  window.addEventListener('resize',paint);
}
