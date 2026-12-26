// The demo video. seek(t) draws the moment t, so every frame is exact. Times come from build/film.json.
const get=async f=>(await fetch(f)).json(),[F,BOX,SAID,CAP,TAM,STORY]=await Promise.all(['build/film.json','shots/boxes.json','narration.json','captions.json','voice/hinglish.json','shared/sample-stories.json'].map(get));
const cl=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),mix=(a,b,k)=>a+(b-a)*k,out=x=>1-(1-x)**3,expo=x=>x>=1?1:1-2**(-10*x),inn=x=>x**3,io=x=>x<.5?4*x**3:1-(-2*x+2)**3/2,lin=x=>x;
const P=(t,a,d,e=out)=>e(cl((t-a)/d)),spr=(t,a,f=1.6,z=7)=>t<a?0:1-Math.exp(-z*(t-a))*Math.cos(2*Math.PI*f*(t-a)),rnd=n=>{const x=Math.sin(n*127.1+31.7)*43758.5453;return x-Math.floor(x)};
const key=(t,ks,e=io)=>{if(t<=ks[0][0])return ks[0][1];for(let i=1;i<ks.length;i++)if(t<=ks[i][0])return mix(ks[i-1][1],ks[i][1],e((t-ks[i-1][0])/(ks[i][0]-ks[i-1][0])));return ks.at(-1)[1]};
const stage=document.querySelector('#stage'),el=(p,c='',h='',st='',tag='div')=>{const e=document.createElement(tag);e.className=c;e.innerHTML=h;e.style.cssText+=st;p.append(e);return e};
const set=(e,{x=0,y=0,s=1,r=0,rx=0,ry=0,o=1,b=0,p=0})=>{e.style.transform=`${p?`perspective(${p}px) `:''}translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotateX(${rx.toFixed(3)}deg) rotateY(${ry.toFixed(3)}deg) rotate(${r.toFixed(3)}deg) scale(${s.toFixed(4)})`;e.style.opacity=cl(o).toFixed(3);e.style.filter=b>.3?`blur(${b.toFixed(1)}px)`:'';e.style.visibility=o<=.002?'hidden':''};
const wait=[],img=(p,n)=>{const i=new Image();i.src=n;p.append(i);wait.push(i.decode());return i},scenes=[];
const S=n=>F.scenes.find(s=>s.name==n),scene=(n,bg,build)=>{const e=el(stage,'sc','',`background:${bg}`),{a,z}=S(n);scenes.push({a,z,e,f:build(e,z-a)})};
// When a clip starts and ends, inside its scene.
const at=n=>{const c=F.cues.find(c=>c.name==n);return c.at-S(c.scene).a},till=n=>{const c=F.cues.find(c=>c.name==n);return c.end-S(c.scene).a};
// words that snap up out of a blur; *word* red, ^word^ yellow
function line(p,text,{x=960,y,size=110,align='center',col='#2b1d14'}){const l=el(p,'ln','',`left:${x}px;top:${y}px;font-size:${size}px;color:${col};transform:translate(${align=='center'?'-50%':'0'},-50%)`);
 const ws=text.split(' ').map(w=>el(l,/\*/.test(w)?'v':/\^/.test(w)?'y':'',w.replace(/[*^]/g,''),'','span'));
 return(t,a,z=1e9,step=.1)=>ws.forEach((w,i)=>{const k=P(t,a+i*step,.55,expo),q=P(t,z+i*.025,.28,inn);set(w,{y:(1-k)*size*.75-q*size,x:(1-k)*size*.3,o:P(t,a+i*step,.14,lin)*(1-q),b:(1-k)*16+q*14})})}
// Tara. Her mouth follows the loudness of the real recording.
const V=F.cues.filter(c=>/^(hinglish|asked|tamil)/.test(c.name));
const loud=t=>{for(const v of V){const i=Math.floor((t-v.at)*60);if(i>=0&&i<v.env.length)return v.env[i]}return 0};
function tara(p,w=600){const s=w/84,e=el(p,'a','',`width:${w}px;height:${80*s}px`);
 e.innerHTML=`<svg viewBox="12 13 84 80" width=${w} stroke="#2b1d14"><g class=h><path fill=none stroke-width=5 d="M36 30V18H72V30"/></g><rect x=14 y=30 width=80 height=60 rx=8 fill="#c8452d" stroke-width=3 /><rect x=22 y=37 width=64 height=11 fill="#ffd27a" stroke-width=2 /><g stroke="#2b1d1466" stroke-width=.7>${Array.from({length:12},(_,i)=>`<path d="M${27+i*5} 45V${i%3?43:41}"/>`).join('')}</g><rect class=n x=0 y=38 width=2 height=9 fill="#c8452d" stroke=none /><rect x=22 y=53 width=64 height=30 fill="#fff7e6" stroke-width=2 /><g fill="#2b1d14" stroke=none><ellipse class=l cx=39 cy=63 rx=5 ry=5 /><ellipse class=r cx=69 cy=63 rx=5 ry=5 /></g><path class=m fill="#8f2c1b" stroke=none /></svg>`;
 const q=c=>e.querySelector('.'+c),n=q('n'),l=q('l'),r=q('r'),m=q('m');
 e.face=(t,{now=0,dial=.35,look=0,sleep=0}={})=>{const v=loud(now),bl=t%3.1<.13?.12:1,ry=mix(5,.7,sleep)*bl;n.setAttribute('x',24+dial*58);for(const[c,x]of[[l,39],[r,69]]){c.setAttribute('ry',ry);c.setAttribute('cx',x+look*2)}
  const open=mix(4,11,v),w2=mix(9,7.5,v),y=mix(72,70,v);m.setAttribute('d',`M${54-w2} ${y}H${54+w2}A${w2} ${open} 0 0 1 ${54-w2} ${y}Z`);e.v=v};e.face(0);return e}
// rings of sound
function rings(p,cx,cy,col='#c8452d'){const r=[0,1,2].map(()=>el(p,'a','',`left:${cx}px;top:${cy}px;width:700px;height:700px;margin:-350px;border-radius:50%;border:7px solid ${col}`));return(t,o=1)=>r.forEach((q,i)=>{const k=(t*.75+i/3)%1;set(q,{s:.6+k*1.3,o:(1-k)*.5*o})})}
const card=(p,who,tag,text,w)=>el(p,'card',`<b>${who}<i>${tag}</i></b><p>${text}</p>`,w?`width:${w}px`:'');
const NIGHT='radial-gradient(1200px 800px at 50% 45%,#3c2415,#160d08 75%)',PAPER='radial-gradient(1500px 1000px at 50% 40%,#fbf1dc,#f1dfbb)';


// 1 the scroll
const FEED=[['Rahul','Bhai match shaam 6 baje hai. Ball tu laa raha hai na?'],['StyleKart','Weekend sale! Flat 60% off on shoes.'],['PhotoGram','Neha and 14 others liked your photo.'],['Building Group','कल सुबह 10 से 12 बजे तक पानी नहीं आएगा।'],['QuickBasket','Your order is arriving between 7 PM and 8 PM.'],['Aai','घरी येताना दूध आणि कोथिंबीर घेऊन ये.'],['Priya (Design)','Review moved from 3 PM to 4:30 PM today.'],['College Gang','Rahul sent 12 photos'],['StyleKart','Last chance! Sale ends tonight.'],['PhotoGram','You have 9 new followers.']];
scene('scroll',NIGHT,e=>{e.classList.add('night');const cs=Array.from({length:44},(_,i)=>card(e,FEED[i%10][0],i?Math.ceil(i*1.4)+' min':'now',FEED[i%10][1],620)),dim=el(e,'a','','inset:0;background:#160d08');
 const a=line(e,'You check ^one^ message.',{y:230,size:120,col:'#fff0d6'}),b=line(e,'Twenty minutes, *gone.*',{y:540,size:170,col:'#fff0d6'});
 return t=>{a(t,.35,2.35);cs.forEach((c,i)=>{const at=i?2.45+3.2*(1-(1-i/44)**.62)*.95:.9,k=spr(t,at,1.3,6),col=i%3-1,q=P(t,7.55,.6,inn),x=i?650+col*640+(rnd(i)-.5)*70:650,y=i?mix(1150,-60+rnd(i+9)*1040,cl(k,0,1.2)):mix(1100,440,k),pan=i?0:-P(t,2.6,.8)*0;
   set(c,{x:mix(x,650,q),y:mix(y+pan,470,q),r:(i?(rnd(i+3)-.5)*16:0)*(1-q)+q*(rnd(i)-.5)*200,s:mix(1,.05,q),o:P(t,at,.08,lin)*(1-P(t,8,.15,lin)),b:q*8})});
  dim.style.opacity=.78*P(t,5.75,.35)*(1-P(t,7.4,.3));b(t,5.85,7.4,.13)}});

// 2 meet Tara
scene('meet','#ffd27a',(e,len)=>{const d=['#c8452d','#fff7e6','#ffd27a'].map(c=>el(e,'a','',`left:960px;top:450px;width:2400px;height:2400px;margin:-1200px;border-radius:50%;background:${c}`)),rg=rings(e,480,470);
 const cs=FEED.slice(0,7).map(([w,m])=>card(e,w,'',m,560)),T=tara(e,580),w=el(e,'a','',"left:890px;top:190px;font:700 260px/1 Georgia,serif;letter-spacing:-.03em;white-space:nowrap"),ls=[...'Tarang'].map(c=>el(w,'',c,'display:inline-block','span')),s=line(e,'Your day, *on* *air.*',{x:905,y:570,size:104,align:'left'}),u=line(e,'Notifications in. One minute of radio out.',{x:908,y:690,size:46,align:'left'});
 return(t,g)=>{d.forEach((q,i)=>set(q,{s:P(t,i*.09,.7)}));const k=spr(t,.25,1.5,5.5);rg(t,P(t,1.4,.5));T.face(t,{now:g,dial:key(t,[[.4,0],[1.2,.95],[1.8,.2],[2.3,.62]]),look:key(t,[[2.3,0],[2.7,1]]),sleep:1-P(t,.9,.2)});
  const gulp=Math.max(0,...cs.map((_,i)=>{const q=t-(3.5+i*.32);return q>0?Math.exp(-q*9):0}));set(T,{x:190,y:mix(1100,150,k),r:(1-k)*-25+Math.sin(t*3)*1.2,s:1+gulp*.05});
  cs.forEach((c,i)=>{const a=2.75+i*.32,q=P(t,a,.75,inn),side=[-1,1,0][i%3];set(c,{x:mix(200+side*520,200,q),y:mix(-260,360,q),s:mix(.9,.12,q),r:side*14*(1-q),o:t>a&&q<1?1:0})});
  ls.forEach((l,i)=>{const z=spr(t,1+i*.07);set(l,{y:(1-z)*200,r:(1-z)*14,o:P(t,1+i*.07,.1,lin)})});s(t,1.85,1e9,.13);u(t,5.4,1e9,.09)}});

// A framed part of the real website. `put` sets its place; `cam` its zoom and offset in page pixels.
const CUR='<svg viewBox="0 0 24 24"><path d="M5 2l14 11-6.5.8 3.7 7-2.9 1.5-3.6-7.1L5 19z" fill="#fff" stroke="#2b1d14" stroke-width="1.6" stroke-linejoin="round"/></svg>';
function panel(p,w,h,files,cssW){const e=el(p,'win','',`width:${w}px;height:${h}px`),is=files.map(f=>{const i=img(e,f);i.style.width=cssW+'px';return i});
 e.show=n=>is.forEach((i,k)=>i.style.visibility=k==n?'':'hidden');e.cam=(x,y,z)=>{is.forEach(i=>i.style.transform=`scale(${z.toFixed(4)}) translate(${(-x).toFixed(2)}px,${(-y).toFixed(2)}px)`);e.z=[x,y,z]};
 e.box=(m,[x,y,bw,bh],pad=0)=>{const[cx,cy,z]=e.z;m.style.left=(x-pad-cx)*z+'px';m.style.top=(y-pad-cy)*z+'px';m.style.width=(bw+2*pad)*z+'px';m.style.height=(bh+2*pad)*z+'px'};e.show(0);e.cam(0,0,1);return e}
// The home page: a slow push towards one button, then a click on it.
function press(e,id,click){const w=panel(e,1400,785,['shots/home.png'],1280),m=el(w,'mark'),c=el(e,'cur',CUR),b=BOX[id],bx=b[0]+b[2]/2,by=b[1]+Math.min(b[3],30)/2+8;
 return(t,from=0,on=1)=>{const k=P(t,from,1.5,io),z=mix(1.094,1.75,k),vw=1400/z,vh=785/z,x=cl(mix(0,bx-vw*.62,k),0,1280-vw),y=cl(mix(0,by-vh*.55,k),0,800-vh);w.cam(x,y,z);set(w,{x:260,y:85,o:on});
  w.box(m,b,5);const ds=t-click;m.style.opacity=P(t,from+1.1,.3,lin);m.style.background=ds>0&&ds<.25?'#ffd27a55':'#0000';
  const q=P(t,Math.max(from+.7,click-1.3),1,io),tx=265+(bx-x)*z,ty=90+(by-y)*z;set(c,{x:mix(1500,tx,q),y:mix(950,ty,q),s:ds>0&&ds<.18?.82:1,o:on*P(t,Math.max(from+.7,click-1.3),.15,lin)})}}
// The news on the left as she says it, and the messages it came from on the right.
function studio(e,name){const lines=name=='hinglish'?TAM.lines:ASKED,n=lines.length,L=panel(e,800,785,lines.map((_,i)=>`shots/${name}-${i}.png`),488),R=panel(e,800,785,['shots/inbox.png'],488),
  veil=BOX.inbox.map(()=>el(R,'veil')),mk=BOX.inbox.map(()=>el(R,'mark'));
 return(t,from)=>{const on=t>=from?1:0;let i=0;for(let k=0;k<n;k++)if(t>=at(`${name}-${k}`)-.12)i=k;const[now,full]=BOX[`${name}-${i}`],prev=BOX[`${name}-${Math.max(0,i-1)}`][0],k=P(t,at(`${name}-${i}`)-.12,.5,io),y0=b=>Math.max(0,b[1]+b[3]+20-785/1.62);
  L.show(i);L.cam(-4,mix(y0(prev),y0(now),k),1.62);R.cam(-6,30,1.56);const a=lines[i].sourceIds;
  BOX.inbox.forEach((b,j)=>{const hit=a.includes(STORY[j].id);R.box(veil[j],b);R.box(mk[j],b,-1);veil[j].style.opacity=a.length&&!hit?k*.85:0;mk[j].style.opacity=hit?k:0});
  const p=P(t,from,.5,expo);set(L,{x:mix(-900,130,p),y:85,o:on});set(R,{x:mix(1950,990,p),y:85,o:on});}}
const ASKED=(await get('voice/asked.json')).lines;

// 3 the website and the messages
scene('try',PAPER,(e,len)=>{const click=len-.55,go=press(e,'play',click),R=panel(e,800,785,['shots/inbox.png'],488),mk=el(R,'mark'),TAG=['Hinglish','Marathi','English','English','Hindi','English','English'],tg=BOX.inbox.map((b,i)=>el(e,'chip',TAG[i],'height:62px;font-size:32px;padding:0 26px'));
 return t=>{const a=P(t,1.9,.6,expo),z=P(t,7,.45,inn),x=mix(mix(1950,400,a),-1000,z);go(t,6.9,1-P(t,2,.35,lin)*(1-P(t,7,.3,lin)));R.cam(-12,42,1.55);set(R,{x,y:85});mk.style.opacity=0;
  tg.forEach((c,i)=>{const b=BOX.inbox[i],k=spr(t,3.6+i*.28,1.5,7);set(c,{x:x+830,y:90+(b[1]+b[3]/2-42)*1.55-31,s:k,o:P(t,3.6+i*.28,.08,lin)*(1-P(t,6.95,.2,lin))})})}});

// 4 one whole bulletin
scene('bulletin',PAPER,e=>{const st=studio(e,'hinglish'),rg=rings(e,960,430),T=tara(e,430),w=line(e,'Tuning in…',{x:960,y:775,size:70});
 return(t,g)=>{const q=P(t,.8,.32,inn);rg(t,1-q);T.face(t,{now:g,dial:.5+.5*Math.sin(t*5)});set(T,{x:745,y:220-q*900,o:1-q});w(t,.05,.75);st(t,1.12)}});

// 5 how a line is checked
scene('check',PAPER,(e,len)=>{const q0=line(e,'Can you *trust* it?',{y:430,size:170}),D=[['Sarvam 105B','Draft 1'],['Sarvam 105B','Draft 2'],['Gemma, on Token Factory','Draft 3']].map(([w,n])=>el(e,'card',`<b style="font-size:38px">${n}</b><p style="font:600 30px Fig;color:#7a5a3c;margin-bottom:22px">${w}</p>${[100,92,97,70].map(k=>`<div style="height:20px;border-radius:9px;background:#e6d2a8;margin:20px 0;width:${k}%"></div>`).join('')}`,'width:470px;height:380px;padding:34px'));
 const h=line(e,'2 models, 3 drafts',{y:170,size:100}),src=card(e,'Priya (Design)','the message','Review moved from 3 PM to 4:30 PM today. Same meeting link.',760),good=card(e,'Draft line','example','“Priya’s review is now at <u>4:30 PM</u>.”',760),bad=card(e,'Draft line','example','“Priya’s review is at <u>3 PM</u>.”',760),pr=el(e,'chip','Prism compares','background:#c8452d;color:#fff'),ok=el(e,'chip','✓ True. It goes on air','background:#2f7d4f;color:#fff'),no=el(e,'chip','✕ Wrong. Dropped','background:#2b1d14;color:#fff');
 const a=at('guide-check'),n=till('guide-check')-a,b1=a+n*.27,b2=a+n*.44,b3=a+n*.75;
 return t=>{q0(t,a+.9,b1-.3);h(t,b1,b2-.1);D.forEach((c,i)=>{const k=spr(t,b1+.15+i*.3,1.4,7),q=P(t,b2-.1,.35,inn);set(c,{x:185+i*540,y:mix(1000,300,k)-q*200,r:(i-1)*2,o:P(t,b1+.15+i*.3,.1,lin)*(1-q)})});
  const k=P(t,b2+.15,.6,expo);set(src,{x:mix(-800,110,k),y:330,o:k});set(pr,{x:330,y:235,s:spr(t,b2+.5,1.5,7),o:P(t,b2+.5,.1,lin)});
  const kg=P(t,b2+.8,.6,expo),kb=P(t,b2+1.1,.6,expo),dq=P(t,b3+1.1,.9,inn);set(good,{x:mix(1950,1050,kg),y:170,o:kg});set(bad,{x:mix(1950,1050,kb),y:520+dq*700,r:dq*14,o:kb*(1-dq)});
  set(ok,{x:1090,y:345,s:spr(t,b2+2.4,1.5,7),o:P(t,b2+2.4,.1,lin)});set(no,{x:1090,y:695,s:spr(t,b3,1.5,7),o:P(t,b3,.1,lin)})}});

// 6 ask for some of the news
scene('ask',PAPER,e=>{const c=till('guide-ask')+.1,go=press(e,'ask',c),st=studio(e,'asked'),r=panel(e,560,785,['shots/listening.png'],420),a=at('request'),z=at('asked-0')-.55,qt=el(e,'card','<b style="font-size:32px">You say</b><p style="font-size:62px;font-weight:700">“सिर्फ family की खबर सुनाओ”</p><p style="font:600 38px Fig;color:#7a5a3c">Just tell me the family news</p>','width:920px;padding:40px 48px'),wv=Array.from({length:30},()=>el(e,'a','','width:16px;border-radius:9px;background:#c8452d')),nt=el(e,'by','','left:1010px;top:760px;width:800px;font-size:36px;color:#7a5a3c');nt.textContent='Saaras hears it. Prism works out what you meant.';
 return t=>{const l=t>c+.25&&t<z;go(t,.2,t<=c+.25?1:0);r.cam(-20,0,1.24);set(r,{x:240,y:85,o:l?1:0});const k=spr(t,a,1.4,7);set(qt,{x:900,y:170,s:k,o:l?P(t,a,.1,lin):0});nt.style.opacity=l?P(t,a+1,.3,lin):0;
  wv.forEach((w,j)=>{const live=t>a&&t<till('request')?1:.12,h=16+130*live*Math.abs(Math.sin(t*9+j*.9)*Math.sin(j*.7+t*4));w.style.height=h+'px';set(w,{x:950+j*29,y:630-h/2,o:l?1:0})});st(t,z)}});

// 7 the to-do list
scene('todo',PAPER,e=>{const n=till('guide-todo'),c=2.7,go=press(e,'todo',c),L=panel(e,880,690,['shots/todo.png'],488),GL=['Attend the review, today at 4:30 PM','Bring the ball for the match, 6 PM','Buy milk and coriander on the way home','Store water before 10 tomorrow morning'],gs=GL.map(g=>el(e,'by',g,'left:0;top:0;font-size:36px;color:#7a5a3c;white-space:nowrap')),tk=el(L,'a','✓','font-size:52px;font-weight:800;line-height:1;color:#c8452d'),hd=el(e,'tag','In English');
 return t=>{go(t,.1,t<=c+.3?1:0);const k=P(t,c+.3,.6,expo);L.cam(-14,-14,1.7);set(L,{x:mix(1950,130,k),y:110,o:t>c+.3?1:0});set(hd,{x:1070,y:118,o:P(t,c+1,.3,lin)});gs.forEach((g,i)=>{const b=BOX.tasks[i];set(g,{x:1070,y:115+(b[1]+b[3]/2+14)*1.7-22,o:P(t,c+1+i*.3,.3,lin)})});
  const b=BOX.tasks[2];set(tk,{x:(16+16+14)*1.7-14,y:(b[1]+14+14)*1.7-10,s:spr(t,n+.7,1.5,7),o:P(t,n+.7,.08,lin)})}});

// 8 tell her, show her
scene('tell',PAPER,e=>{const a=at('guide-tell'),n=till('guide-tell')-a,h=a+n*.42,l1=line(e,'Tell Tara',{x:130,y:190,size:100,align:'left'}),l2=line(e,'Show Tara',{x:1040,y:190,size:100,align:'left'}),raw=card(e,'You say','example','“Umm… bijli ka… bijli ka bill bharna hai”',720),cl2=card(e,'Tara keeps','','Bijli ka bill bharna hai',720),n1=el(e,'by','Dictate tidies it up','left:140px;top:765px;font-size:36px;color:#7a5a3c'),nt=el(e,'card','<b style="font-size:48px;color:#c8452d">NOTICE</b><p style="font-size:46px">Society meeting<br>Sunday, 11 AM<br>Clubhouse</p>','width:560px;padding:44px;border-radius:12px'),sc=el(e,'a','','width:600px;height:10px;border-radius:9px;background:#c8452d;box-shadow:0 0 40px 10px #c8452d88'),n2=el(e,'by','Document AI reads the words','left:1050px;top:765px;font-size:36px;color:#7a5a3c'),dv=el(e,'a','','left:955px;top:140px;width:6px;height:680px;border-radius:5px;background:#e0cda2');
 return t=>{l1(t,.2);l2(t,h);set(raw,{x:130,y:300,s:spr(t,a+.4,1.4,7),o:P(t,a+.4,.1,lin)});set(cl2,{x:130,y:560,s:spr(t,a+1.9,1.4,7),o:P(t,a+1.9,.1,lin)});n1.style.opacity=P(t,a+2.1,.3,lin);dv.style.opacity=P(t,h-.2,.3,lin);const k=spr(t,h+.3,1.4,7);set(nt,{x:1050,y:310,r:2+(1-k)*14,s:k,o:P(t,h+.3,.1,lin)});set(sc,{x:1035,y:mix(330,690,.5-.5*Math.cos((t-h-1)*2.6)),r:2,o:t>h+1?P(t,h+1,.2,lin):0});n2.style.opacity=P(t,h+.9,.3,lin)}});

// 9 languages
const LANG=['Hinglish','हिन्दी','मराठी','English','ગુજરાતી','বাংলা','தமிழ்','తెలుగు','ಕನ್ನಡ','മലയാളം','ਪੰਜਾਬੀ','ଓଡ଼ିଆ'];
scene('languages','#ffd27a',e=>{const h=line(e,'Any language in. *Yours* *out.*',{y:118,size:92}),rg=rings(e,960,520),T=tara(e,400),cs=LANG.map(l=>el(e,'chip',l,'font-size:44px;height:86px'));
 return(t,g)=>{h(t,.2);rg(t,P(t,.8,.4));T.face(t,{now:g,dial:key(t,[[.4,.6],[1.2,.1]])});set(T,{x:760,y:325,s:spr(t,.25,1.5,6)*(1+T.v*.04)});cs.forEach((c,i)=>{const k=P(t,.5+i*.16,.7,expo),a=i/12*Math.PI*2+t*.07-1.2,on=i==6&&t>at('tamil-0')-.5;c.style.background=on?'#c8452d':'#fff7e6';c.style.color=on?'#fff':'#2b1d14';set(c,{x:960-c.offsetWidth/2+Math.cos(a)*690*k,y:480+Math.sin(a)*275*k,s:on?1.25:1,o:P(t,.5+i*.16,.1,lin)})})}});

// 10 own voice, and a live talk
scene('voice',PAPER,(e,len)=>{const h=len*.5,l1=line(e,'Your own voice',{x:130,y:150,size:84,align:'left'}),w=panel(e,650,672,['shots/voice.png'],460),l2=line(e,'Talk to Tara live',{x:1040,y:150,size:84,align:'left'}),T=tara(e,400),n=el(e,'by','Up to three minutes, about your news','left:1090px;top:780px;font-size:34px;color:#7a5a3c');
 return(t,g)=>{l1(t,.2);w.cam(4,4,1.44);const k=P(t,.3,.7,expo);set(w,{x:mix(-800,130,k),y:215});l2(t,h);T.face(t,{now:g,dial:.62});set(T,{x:1190,y:mix(1000,300,spr(t,h,1.4,6)),o:t>h?1:0});n.style.opacity=P(t,h+.5,.3,lin)}});

// 11 the Android app
scene('android',PAPER,e=>{const a=at('guide-android'),n=till('guide-android')-a,ph=el(e,'phn','<div></div>','height:800px'),sc=ph.firstChild,i0=img(sc,'app/tune.png'),i1=img(sc,'app/air1.png'),h=line(e,'She reads your *real* notifications',{x:720,y:140,size:72,align:'left'});sc.style.height='772px';
 const R=[['','Family chat','You choose which apps she may read',.2],['off','Bank app','Banking and payment apps cannot be turned on',.38],['off','“123456 is your OTP”','Looks like a one-time code, so your phone drops it',.66]].map(([c,b,s,f])=>[el(e,'row '+c,`<div>${b}<small>${s}</small></div><i></i>`,'height:150px'),a+n*f]),x=el(e,'by','Examples. No filter is perfect, so leave sensitive apps off.','left:730px;top:800px;font-size:30px;color:#7a5a3c');R[2][0].querySelector('i').remove();
 return t=>{set(ph,{x:150,y:mix(1000,82,P(t,.1,.7,expo)),r:-1.5});i1.style.opacity=P(t,1.2,.2,lin);h(t,.4,1e9,.08);R.forEach(([r,q],i)=>{const k=spr(t,q,1.3,7);set(r,{x:720+(1-k)*400,y:240+i*185,o:P(t,q,.1,lin)})});x.style.opacity=P(t,a+n*.75,.3,lin)}});

// 12 the widget and her name
scene('widget','#ffd27a',(e,len)=>{const a=at('guide-widget'),h=a+1.9,w=img(e,'app/widget.png'),b=el(e,'card','<p style="font-size:110px;font-weight:800;line-height:1.1">“Tara!”</p>','padding:34px 60px'),n1=el(e,'by','On your home screen','left:150px;top:620px;font-size:42px'),n2=el(e,'by','Listened for on the phone, offline','left:1150px;top:620px;font-size:42px');w.className='a';w.style.cssText+='width:860px;border-radius:58px;box-shadow:0 26px 60px #2b1d1450';
 return t=>{set(w,{x:140,y:320,s:spr(t,.2,1.4,7),r:-1});n1.style.opacity=P(t,.6,.3,lin);set(b,{x:1200,y:350,s:spr(t,h,1.4,7),r:3,o:P(t,h,.1,lin)});n2.style.opacity=P(t,h+.3,.3,lin)}});

// 13 what runs it
const PRO=[['Saaras','hears your requests'],['Dictate','tidies your reminders'],['Document AI','reads photos of notices'],['Mayura','translates messages'],['Prism','ranks and checks the news'],['Sarvam 105B','writes two drafts'],['Token Factory','runs Gemma’s third draft'],['Bulbul','is Tara’s voice'],['Voice cloning','reads it in your voice'],['Voice Agents','holds live talks'],['Cowork','makes your to-do list']];
scene('sarvam','#c8452d',e=>{const h=line(e,'^11^ Sarvam products, one little radio',{y:115,size:92,col:'#fff7e6'}),T=tara(e,190),cs=PRO.map(([b,p])=>el(e,'prod',`<b>${b}</b><p>${p}</p>`));
 return t=>{h(t,.2);T.face(t,{dial:(t*.3)%1});cs.forEach((c,i)=>{const k=spr(t,.8+i*.42,1.4,7);set(c,{x:90+(i%4)*440,y:240+(i>>2)*195,s:k,o:P(t,.8+i*.42,.08,lin)})});set(T,{x:90+3*440+115,y:620,s:spr(t,.5,1.5,6)})}});

// 14 goodbye
scene('end',PAPER,(e,len)=>{const rg=rings(e,470,450),T=tara(e,540),w=el(e,'a','Tarang',"left:850px;top:130px;font:700 240px/1 Georgia,serif;letter-spacing:-.03em"),s=line(e,'Scroll less. *Live* *more.*',{x:862,y:470,size:92,align:'left'}),u=el(e,'chip','tarang.kunalshetty567.workers.dev','background:#c8452d;color:#fff;height:96px;border-radius:50px;font-size:44px'),n=el(e,'by','Free to try in your browser. Android app and code on GitHub.','left:868px;top:715px;font-size:34px;color:#7a5a3c');
 return(t,g)=>{const k=spr(t,.1,1.4,6);rg(t,P(t,.4,.4));T.face(t,{dial:.62,look:P(t,3,.3)});set(T,{x:200,y:mix(1000,165,k),r:Math.sin(t*2)*1.5});const z=spr(t,.3);set(w,{y:(1-z)*160,o:P(t,.3,.12,lin)});s(t,1.2,1e9,.16);set(u,{x:858,y:570,s:spr(t,4.6,1.5,7),o:P(t,4.6,.08,lin)});n.style.opacity=P(t,5.2,.4,lin)}});

// Captions for every word, and who is speaking.
const cap=el(stage,'','','','div');cap.id='cap';const t1=el(cap,'t1'),t2=el(cap,'t2'),who=el(cap,'who'),fc=tara(cap,118);fc.classList.add('face');fc.classList.remove('a');
const LINES=F.cues.flatMap(c=>{const g=c.name.startsWith('guide-'),parts=g?SAID[c.name.slice(6)].match(/[^.?!]+[.?!]+/g).map(s=>[s.trim(),'']):CAP[c.name],all=parts.reduce((n,p)=>n+p[0].length,0);let from=c.at;return parts.map(([a,b],i)=>{const to=i==parts.length-1?c.end+.25:from+(c.end-c.at)*a.length/all,q={a:from,z:to,t1:a,t2:b,who:g?'':c.name=='request'?'You':'Tara'};from=to;return q})});
const chap=el(stage,'','');chap.id='chap';const CH={try:'1 · Press Play',bulletin:'2 · Listen',check:'3 · Checked before it airs',ask:'4 · Ask for what you want',todo:'5 · Get a to-do list',tell:'6 · Tell her, show her',languages:'7 · Twelve languages',voice:'8 · Your voice, or a live talk',android:'9 · On Android',widget:'9 · On Android'};
function captions(g){const q=LINES.find(l=>g>=l.a-.05&&g<l.z);t1.textContent=q?q.t1:'';t2.textContent=q?q.t2:'';who.textContent=q?q.who:'';const t=q?.who=='Tara';fc.style.visibility=t?'':'hidden';fc.face(g,{now:g,dial:.62});t1.style.top=q?.t2?'26px':'0';t1.style.height=q?.t2?'':'180px';t1.style.display=q?.t2?'block':'grid';t1.style.placeItems='center';t2.style.top='96px';
 t1.style.fontSize=q&&q.t1.length>85?'38px':'44px';if(q?.t2&&t1.scrollHeight>60){t1.style.top='8px';t2.style.top='112px'}t2.style.fontSize=q&&q.t2.length>72?'32px':'36px'}
await Promise.all([document.fonts.load('800 60px Baloo'),document.fonts.load('800 60px Baloo','त'),document.fonts.load('600 60px Fig'),...wait]);
window.length=F.length;
window.seek=async t=>{for(const s of scenes){const on=t>=s.a&&t<s.z;s.e.style.display=on?'block':'none';if(on){s.f(t-s.a,t);s.e.style.opacity=1}}const s=F.scenes.find(s=>t>=s.a&&t<s.z);chap.textContent=CH[s?.name]??'';chap.style.visibility=CH[s?.name]?'':'hidden';captions(t);stage.style.opacity=1-P(t,F.length-.8,.7,lin)};
await seek(0);window.ready=true;
