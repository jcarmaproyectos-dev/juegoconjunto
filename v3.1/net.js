import {invalidateNavigation} from './navigation.js';
export async function connectOnline({name,realm,faction,difficulty,color,endpoint=location.origin,onState,onNotice=()=>{},onChat=()=>{},onStatus=()=>{}}){
  const url=new URL('/api/v3/session',endpoint);
  if(url.origin!==location.origin)throw Error('Abre el juego desde el servidor del mundo.');
  for(const [key,value] of Object.entries({name,realm,faction,difficulty,color}))if(value)url.searchParams.set(key,value);
  const response=await fetch(url,{method:'POST',signal:AbortSignal.timeout(7000)});
  if(!response.ok||response.headers.get('content-type')?.includes('text/html'))throw Error('Servidor de mundo indisponible. Abre el juego desde el Worker.');
  url.pathname='/api/v3/world';url.search='';url.protocol=url.protocol==='https:'?'wss:':'ws:';
  let socket,seq=0,state,closed=false,retries=0,timer,pulse,lastMove=0;
  const send=data=>{if(socket?.readyState===1&&state)socket.send(JSON.stringify({...data,seq:++seq}));};
  const session={action:(i,action,key,point)=>send({type:'action',i,action,key,point}),
    move(dx,dy,sprint=false){const now=performance.now();if(now-lastMove>=125){lastMove=now;send({type:'move',dx,dy,sprint});}},
    chat:text=>send({type:'chat',text}),close(){closed=true;clearTimeout(timer);clearInterval(pulse);socket?.close();}};
  return new Promise((resolve,reject)=>{
    function open(){
      socket=new WebSocket(url);
      let ready=false;
      const timeout=setTimeout(()=>socket.close(),8000);
      socket.onmessage=event=>{
        const m=JSON.parse(event.data);
        if(m.type==='welcome'){clearTimeout(timeout);seq=m.seq;ready=true;retries=0;state=m.state;clearInterval(pulse);pulse=setInterval(()=>send({type:'sync'}),800);onStatus('Conectado');onState(state,m.peers);resolve(session);}
        if(m.type==='patch'&&state){Object.assign(state,m.realm,m.body);for(const [i,c] of m.cells)state.cells[i]=c;if(m.cells.length)invalidateNavigation(state);onState(state,m.peers);if(m.message)onNotice(m.message);}
        if(m.type==='presence'&&state)onState(state,m.peers);
        if(m.type==='chat')onChat(m.name,m.text);
      };
      socket.onclose=event=>{
        clearTimeout(timeout);
        clearInterval(pulse);
        if(closed)return;
        if(event.code===1000||(!ready&&!state&&retries===0)){onStatus('Desconectado');reject(Error('No se pudo abrir el mundo online.'));return;}
        if(retries>=5){onStatus('Desconectado. Vuelve al menú para reconectar.');return;}
        onStatus('Reconectando…');timer=setTimeout(open,Math.min(8000,500*2**retries++));
      };
    }
    open();
  });
}
