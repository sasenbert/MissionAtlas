export function meter(host:HTMLElement,label:string){
  const element=document.createElement('div');
  element.className='load-meter';
  element.setAttribute('role','status');
  const status=element.appendChild(document.createElement('span'));
  host.append(element);
  host.setAttribute('aria-busy','true');
  let value=0;
  function update(text:string,ratio:number){
    status.textContent=text;
    value=Math.max(value,Math.min(1,ratio));
    element.style.setProperty('--loaded',String(value));
  }
  update(label,.04);
  function finish(){
    update('Ready',1);
    host.removeAttribute('aria-busy');
    element.classList.add('complete');
    setTimeout(()=>element.remove(),400);
  }
  return {update,finish};
}
