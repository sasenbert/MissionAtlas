import * as T from 'three';
import { box, paint, tube } from './geometry';

function placard(title: string, detail: string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#d7d5c9';
  ctx.fillRect(0,0,512,144);
  ctx.strokeStyle = ctx.fillStyle = '#15181d';
  ctx.lineWidth = 6;
  ctx.strokeRect(5,5,502,134);
  ctx.font = 'bold 53px monospace';
  ctx.fillText(title,20,64,470);
  ctx.font = '34px monospace';
  ctx.fillText(detail,20,113,470);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 8;
  return new T.MeshBasicMaterial({map});
}

export function fittings(room: T.Group) {
  const hose = paint(0x171b22,0,.65,'rubber'), blue = paint(0x18588b), tape = paint(0xb4a987,0,.75,'textile');
  const alloy = paint(0x7f858c,.6,.34), trim = paint(0x343840);
  const light = new T.MeshBasicMaterial({color:0x9fe0c8});
  for (const sign of [-1,1]) {
    const rack = new T.Group();
    rack.rotation.y = -sign * Math.PI * 5 / 16;
    rack.translateZ(-1.535);
    room.add(rack);
    for (const [k,name] of ['STOWAGE','CREW SYS','VENTILATION'].entries()) {
      const y = -.73 + k*.58;
      box(rack,[.49,.51,.034],[0,y,0],trim);
      box(rack,[.454,.474,.026],[0,y,.024],alloy);
      const label = new T.Mesh(new T.PlaneGeometry(.31,.087),placard(name,(sign<0?'PORT':'STBD')+'   0'+(k+1)));
      label.position.set(0,y+.142,.04);
      rack.add(label);
      for (let j=0;j<8;j++) {
        box(rack,[.34,.014,.016],[0,y+.052-j*.031,.041],hose);
      }
      for (const a of [-1,1]) for (const b of [-1,1]) {
        box(rack,[.019,.019,.016],[a*.204,y+b*.21,.04],tape);
      }
    }
    for (let i=0;i<5;i++) {
      const x = sign*(1.015+i*.021);
      tube(room,[[x,-1.12,-.78],[x,-.56,-.88],[x,.03,-.94],
        [x,.62,-.955],[x,.87,-.93],[x*.75,.954,-1.25],[x*.12,.97,-1.48]],.009,
        i===2 ? blue : i===4 ? tape : hose);
    }
    for (const y of [-.4,.05,.38,.72]) {
      box(room,[.134,.028,.052],[sign*1.058,y,-.932],alloy);
    }
    const keypad = new T.Group();
    keypad.position.set(.66*sign,-.51,-1.01);
    keypad.rotation.x = -.67;
    room.add(keypad);
    box(keypad,[.39,.23,.09],[0,0,0],trim);
    for(let i=0;i<6;i++) for(let j=0;j<3;j++) {
      box(keypad,[.047,.048,.019],[i*.059-.147,j*.062-.062,.054],hose);
      box(keypad,[.021,.006,.003],[i*.059-.147,j*.062-.062,.065],j===2?light:tape);
    }
  }
}
