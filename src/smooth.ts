import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

export function smooth() {
  const lenis=new Lenis({lerp:.115,anchors:true,autoRaf:true});
  window.addEventListener('pageshow',()=>lenis.resize());
}
