const $ = selector => document.querySelector(selector);
const tau = Math.PI * 2;
const teal = 'var(--teal)';
applyTheme();
$('#theme').onclick = () => {
  preference = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  applyTheme();
  try { localStorage.setItem('enzo-theme',preference); } catch {}
};

// Illustrative diagrams. The radio traces are schematic, not recorded measurements.
const captions = [
  ['Le réseau MPLS relie les sites A et B.','Le trafic du site A emprunte une autre liaison vers C.'],
  ['Le bastion centralise et trace la session d’administration.','Le pare-feu bloque la connexion directe au serveur.'],
  ['Radio FM · Exemple à 100 MHz','Wi-Fi · Exemple à 2,4 GHz']
];
function diagram(index,alt) {
  const label = (x,y,text) => '<text x="'+x+'" y="'+y+'" text-anchor="middle" fill="currentColor" font-family="monospace" font-size="17">'+text+'</text>';
  const line = (d,active=true) => '<path d="'+d+'" stroke="currentColor" fill="none" stroke-width="'+(active?3:1.5)+'" opacity="'+(active?1:.28)+'"/>' +
    (active ? '<path class="flow" d="'+d+'" stroke="var(--flow)" fill="none" stroke-width="4" stroke-dasharray="10 90"/>' : '');
  const node = (x,y,name,on=true) => '<circle cx="'+x+'" cy="'+y+'" r="20" fill="'+(on?teal:'var(--panel)')+'" stroke="currentColor"/><circle cx="'+x+'" cy="'+y+'" r="5" fill="'+(on?'var(--on-teal)':teal)+'"/>'+label(x,y+47,name);
  if(index===0) return line('M56 126H219')+line('M219 126L400 50',!alt)+line('M219 126L400 190',alt)+
    node(56,126,'Site A')+node(219,126,'MPLS')+node(400,50,'Site B',!alt)+node(400,190,'Site C',alt);
  if(index===1) return line('M58 156L240 60L422 156',!alt)+line('M58 156H220',alt)+
    node(58,156,'Admin')+node(240,60,'Bastion',!alt)+node(422,156,'Serveur',!alt)+
    (alt?line('M230 146l20 20m0 -20l-20 20',false)+label(240,202,'Bloqué'):'');
  let grid='',wave='M';
  for(let i=40;i<=440;i+=40) grid+=line('M'+i+' 36v168',false);
  for(let i=40;i<=200;i+=40) grid+=line('M40 '+i+'h400',false);
  for(let i=0;i<=400;i++) wave+=(40+i)+' '+(120-68*Math.sin(i*tau*(alt?12:4)/400))+' ';
  return grid+'<path class="trace" d="'+wave+'" stroke="currentColor" fill="none" stroke-width="3"/>'+label(240,238,'Temps · échelle illustrative');
}
document.querySelectorAll('.demo').forEach((box,i)=>{
  const buttons = box.querySelectorAll('button');
  function select(option) {
    buttons.forEach((b,j)=>b.setAttribute('aria-pressed',j===option));
    box.querySelector('svg').innerHTML = diagram(i,option);
    box.querySelector('p').textContent = captions[i][option];
  }
  buttons.forEach((b,j)=>b.onclick=()=>select(j));
  select(0);
});

const reveal = new IntersectionObserver(entries=>{
  for(const entry of entries) if(entry.isIntersecting) {
    entry.target.classList.add('seen');
    reveal.unobserve(entry.target);
  }
});
document.querySelectorAll('.reveal').forEach(el=>reveal.observe(el));
const menu = $('#menu'), contents = $('#sommaire');
function toggle(open) {
  menu.setAttribute('aria-expanded',open);
  contents.hidden = !open;
  menu.textContent = open ? '×' : '☰';
}
menu.onclick = ()=>toggle(contents.hidden);
document.addEventListener('click',e=>{if(!menu.contains(e.target)) toggle(false)});
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && !contents.hidden) { toggle(false); menu.focus(); }
});
const topButton = $('#back-to-top');
topButton.onclick = ()=>window.scrollTo(0,0);
const anchors = [...document.querySelectorAll('nav a,.contact')];
function update() {
  topButton.classList.toggle('visible',scrollY>500);
  $('#progress').style.width = 100*scrollY/(document.documentElement.scrollHeight-innerHeight)+'%';
  const current = anchors.filter(a=>$(a.hash).getBoundingClientRect().top<=100).pop();
  anchors.forEach(a=>a.classList.toggle('active',a===current));
}
addEventListener('scroll',update,{passive:true});
update();

const form = $('#contact-form');
const submit = form.querySelector('button[type="submit"]');
const feedback = $('#form-message');
let requestId;
form.addEventListener('input', () => {
  requestId = undefined;
  feedback.textContent = '';
});
form.onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled) return;
  const fields = Object.fromEntries(new FormData(form));
  if (![fields.name, fields.email, fields.message].every(value => value.trim())) {
    feedback.textContent = 'Veuillez compléter tous les champs.';
    return;
  }
  const controls = form.querySelectorAll('input, textarea');
  submit.disabled = true;
  controls.forEach(field => field.readOnly = true);
  feedback.textContent = 'Envoi en cours…';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  const uncertain = 'Envoi non confirmé. Votre texte est conservé. Réessayez sans modifier le message ou contactez-moi par e-mail.';
  try {
    // Reuse the key if a response was lost after the provider accepted the mail.
    requestId ??= crypto.randomUUID();
    const response = await fetch(form.action, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...fields, requestId }), signal: controller.signal,
      redirect: 'error', credentials: 'omit'
    });
    const result = await response.json().catch(() => null);
    if (response.status === 200 && result?.code === 'accepted') {
      form.reset();
      requestId = undefined;
      feedback.textContent = 'Votre message a été accepté pour envoi. Merci !';
    } else {
      const errors = {
        400: 'Vérifiez votre nom, votre adresse e-mail et votre message.',
        413: 'Votre message est trop long. Merci de le raccourcir.',
        429: 'Trop de tentatives. Réessayez dans quelques minutes ou contactez-moi par e-mail.',
        503: 'Formulaire temporairement indisponible. Vous pouvez me contacter directement par e-mail.'
      };
      feedback.textContent = errors[response.status] || uncertain;
    }
  } catch {
    feedback.textContent = uncertain;
  } finally {
    clearTimeout(timer);
    controls.forEach(field => field.readOnly = false);
    submit.disabled = false;
  }
};
