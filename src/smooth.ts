import {scrollRail} from './scrollRail';
import Lenis from 'lenis';
import 'lenis/dist/lenis.css';

export function smooth() {
  const lenis=new Lenis({lerp:.115,anchors:true,autoRaf:true});
  scrollRail(top=>lenis.scrollTo(top,{immediate:true,force:true}));
  window.addEventListener('pageshow',()=>lenis.resize());
}
