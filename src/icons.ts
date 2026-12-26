import {
  createElement, Orbit, ArrowLeft, ArrowDown, ExternalLink, BookOpen, Play, Pause, RotateCcw,
  ChevronLeft, ChevronRight, SkipBack, SkipForward, X, Crosshair, Earth, PanelsTopLeft,
  Route, Video, Activity, List, MapPin, Radio, Tags, Telescope, Rocket,
} from 'lucide';
import './icons.css';

const icons = {
  Orbit, ArrowLeft, ArrowDown, ExternalLink, BookOpen, Play, Pause, RotateCcw,
  ChevronLeft, ChevronRight, SkipBack, SkipForward, X, Crosshair, Earth, PanelsTopLeft,
  Route, Video, Activity, List, MapPin, Radio, Tags, Telescope, Rocket,
};

function icon(name:keyof typeof icons) {
  return createElement(icons[name], {
    class:'atlas-icon', width:18, height:18, 'stroke-width':1.8,
    'aria-hidden':'true', focusable:'false',
  });
}

export function mountIcons(root:ParentNode) {
  root.querySelectorAll<HTMLElement>('[data-icon]').forEach(control=>{
    const name=control.dataset.icon as keyof typeof icons;
    if(!Object.hasOwn(icons,name) || control.querySelector(':scope > .atlas-icon'))return;
    if(control.hasAttribute('data-trailing'))control.append(icon(name));
    else control.prepend(icon(name));
  });
}

export function playbackLabel(button:HTMLElement,label:'Play'|'Pause'|'Replay'){
  if(button.dataset.playback===label)return;
  button.dataset.playback=label;
  button.replaceChildren(icon(label==='Replay'?'RotateCcw':label),label);
}
