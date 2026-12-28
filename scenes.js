(() => {
  const root = document.documentElement;
  const motionButton = document.querySelector('#motion');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const mobile = matchMedia('(max-width:760px)');
  const hero = document.querySelector('#accueil');
  const art = hero.querySelector('.architecture');
  const intro = hero.querySelector('.intro');
  const consoleView = document.querySelector('.console');
  const glint = consoleView.querySelector('.glint');
  const stage = document.querySelector('.stage');
  const copy = document.querySelector('.kaji-copy');
  const steps = [...document.querySelectorAll('.steps article')];
  const sheets = [...document.querySelectorAll('.sheets div')].reverse();
  const views = [...document.querySelectorAll('.selectors button')];
  views.forEach((button,index) => button.onclick = () => {
    views.forEach(b => b.setAttribute('aria-pressed',String(b===button)));
    stage.classList.toggle('create',index===1);
  });

  const migration = stage.querySelector('.migration');
  const migrate = migration.querySelector('button');
  const audit = migration.querySelector('[role="status"]');
  migrate.onclick = () => {
    const moved = migration.classList.toggle('moved');
    migrate.textContent = moved ? 'Réinitialiser la simulation' : 'Migrer vers le nœud B';
    audit.textContent = moved
      ? 'Journal d’audit · VM 01 migrée du nœud A vers le nœud B'
      : 'Journal d’audit · VM 01 sur le nœud A';
  };

  // One plane per pane of glass, with opposing gradients for the bevel and face.
  const panes = Array.from({length:18},(_,i)=>{
    const x=34+i*36, y=429-i*41+i*i*.78;
    return `<g transform="translate(${x} ${y}) skewY(-32)">
      <rect x="0" y="0" width="207" height="1000" rx="14" fill="url(#face)" stroke="url(#edge)" stroke-width="2"/>
      <rect x="2" y="2" width="10" height="998" rx="5" fill="url(#edge)"/>
      <path d="M16 3H190Q204 3 204 18V994" fill="none" stroke="var(--shine)" stroke-opacity=".68" stroke-width="2"/>
      <path d="M14 8V989" fill="none" stroke="#003f48" stroke-opacity=".42" stroke-width="3"/>
    </g>`;
  }).join('');
  art.innerHTML = `<svg viewBox="0 0 820 860" preserveAspectRatio="xMidYMid slice">
    <defs>
      <linearGradient id="face" x1="0" y1="0" x2=".28" y2="1">
        <stop stop-color="var(--shine)" stop-opacity=".47"/>
        <stop offset=".17" stop-color="var(--glass)" stop-opacity=".22"/>
        <stop offset=".39" stop-color="#00353f" stop-opacity=".7"/>
        <stop offset=".48" stop-color="var(--glass)" stop-opacity=".74"/>
        <stop offset=".65" stop-color="var(--shine)" stop-opacity=".43"/>
        <stop offset="1" stop-color="#002e36" stop-opacity=".9"/>
      </linearGradient>
      <linearGradient id="edge" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="var(--shine)"/><stop offset=".14" stop-color="#39a4a8"/>
        <stop offset=".52" stop-color="#003c42"/><stop offset=".8" stop-color="#a1fff1"/>
      </linearGradient>
    </defs><g transform="rotate(13 410 430)">${panes}</g>
  </svg>`;

  const clamp = n => Math.max(0,Math.min(1,n));
  let pending=false;
  function paint() {
    pending=false;
    if(root.classList.contains('static')) return;
    const h=innerHeight;
    const heroBox=hero.getBoundingClientRect();
    const stageBox=stage.getBoundingClientRect();
    // Measure the layout independently of the animated text offset.
    const start=steps[0].parentElement.getBoundingClientRect().top;
    const offsets=steps.map(step=>(start+step.offsetTop)/h);
    if(heroBox.bottom>0){
      const p=clamp(scrollY/heroBox.height);
      art.style.transform=`translate3d(0,${p*14}%,0) scale(${1+p*.15})`;
      intro.style.transform=`translateY(${p*-45}px)`;
    }
    if(stageBox.top<h+80 && stageBox.bottom>-80) {
      const t=clamp((stageBox.top+stageBox.height*.5-h*.46)/(h*.74));
      const angle=mobile.matches ? 14 : 32;
      consoleView.style.transform=`rotateX(${t*angle*.65}deg) rotateY(${-t*angle}deg) rotateZ(${t*4}deg) scale(${1-t*.23})`;
      // The highlight is 230% wide and travels by the excess 130% of the console.
      glint.style.transform=`translateX(${-t*130/2.3}%)`;
      copy.style.transform=`translateY(${mobile.matches?0:t*56}px)`;
    }
    const onMobile=mobile.matches;
    const selected=Math.max(0,offsets.filter(y=>y<.56).length-1);
    steps.forEach((step,i)=>{
      const p=clamp((offsets[i]-.51)*2);
      step.style.transform=onMobile ? 'none' : `translateY(${p*34}px)`;
      sheets[i].classList.toggle('selected',i===selected);
      const progress=clamp(.65-offsets[i]);
      const shift=onMobile ? 'var(--sheet-shift, 0%)' : (i===selected ? '8%' : '0%');
      sheets[i].style.transform=`translateY(${(i-1.5)*30-12*progress}%) rotateX(55deg) rotateZ(${-29+5*progress}deg) translateX(${shift})`;
    });
  }
  function queue() {
    if(!pending && !root.classList.contains('static')) {
      pending=true;
      requestAnimationFrame(paint);
    }
  }
  function mode() {
    const off=reduced.matches || motionButton.getAttribute('aria-pressed')==='true';
    root.classList.toggle('static',off);
    if(off) {
      [art,intro,consoleView,glint,copy,...steps,...sheets].forEach(el=>el.style.removeProperty('transform'));
      sheets.forEach(el=>el.classList.remove('selected'));
    } else queue();
  }
  motionButton.onclick=()=>{
    const paused=motionButton.getAttribute('aria-pressed')!=='true';
    motionButton.setAttribute('aria-pressed',String(paused));
    motionButton.title=paused?'Reprendre les animations':'Suspendre les animations';
    mode();
  };
  reduced.addEventListener('change',mode);
  addEventListener('resize',queue);
  addEventListener('scroll',queue,{passive:true});
  mode();
})();

(() => {
  const dialog = document.querySelector('#film');
  const opener = document.querySelector('.film-open');
  const player = dialog.querySelector('video');
  const status = dialog.querySelector('.film-status');
  const textButton = dialog.querySelector('.film-bottom button');
  const description = dialog.querySelector('#film-description');

  function showText(open) {
    description.hidden = !open;
    textButton.setAttribute('aria-expanded', String(open));
  }
  textButton.onclick = () => showText(description.hidden);
  player.onerror = () => {
    if (dialog.open && player.hasAttribute('src')) {
      status.textContent = 'Lecture impossible. Consultez la version texte ou téléchargez le film.';
    }
  };
  opener.onclick = () => {
    status.textContent = '';
    dialog.showModal();
    dialog.scrollTop = 0;
    player.src = dialog.querySelector('a[download]').href;
    player.play().catch(error => {
      if (dialog.open && error.name === 'NotAllowedError') {
        status.textContent = 'Utilisez le bouton de lecture pour démarrer la vidéo.';
      }
    });
  };
  player.onplaying = () => { status.textContent = ''; };
  dialog.querySelector('.film-close').onclick = () => dialog.close();
  dialog.addEventListener('close', () => {
    player.pause();
    player.removeAttribute('src');
    player.load();
    showText(false);
    opener.focus({preventScroll:true});
  });
})();
