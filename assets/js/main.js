const $=(s,root=document)=>root.querySelector(s);
const $$=(s,root=document)=>[...root.querySelectorAll(s)];
window.addEventListener('load',()=>setTimeout(()=>$('#loader')?.classList.add('hide'),380));
$('#year').textContent=new Date().getFullYear();

let supabaseClient=null;
function getSupabaseClient(){
  if(supabaseClient)return supabaseClient;
  if(!window.supabase||!window.PJ_SUPABASE_URL||!window.PJ_SUPABASE_ANON_KEY)return null;
  supabaseClient=window.supabase.createClient(window.PJ_SUPABASE_URL,window.PJ_SUPABASE_ANON_KEY);
  return supabaseClient;
}

const safe=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const safeHttpUrl=value=>{try{const u=new URL(String(value||'').trim());return ['https:','http:'].includes(u.protocol)?u.href:null}catch(_){return null}};
const categoryVisualClass=cat=>cat==='app'?'visual-purple':cat==='creative'?'visual-pink':'visual-blue';
const activeFilter=()=>$('.filter.active')?.dataset.filter||'all';

let publicToastTimer;
function showPublicToast(text){
  const el=$('#publicToast');
  if(!el)return;
  el.textContent=text;
  el.classList.remove('hidden');
  clearTimeout(publicToastTimer);
  publicToastTimer=setTimeout(()=>el.classList.add('hidden'),2600);
}

/* Live IST clock */
function updateClock(){
  const el=$('#liveClock');
  if(!el)return;
  try{
    el.textContent=new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit',hour12:true}).format(new Date())+' IST';
  }catch(_){}
}
updateClock();
setInterval(updateClock,30000);

/* Scroll progress bar + active nav link */
const progressBar=$('#scrollProgress');
const navLinks=$$('.desktop-nav a[href^="#"]');
const trackedSections=navLinks.map(a=>document.querySelector(a.getAttribute('href'))).filter(Boolean);
let scrollTicking=false;
window.addEventListener('scroll',()=>{
  if(scrollTicking)return;
  scrollTicking=true;
  requestAnimationFrame(()=>{
    const doc=document.documentElement;
    const max=doc.scrollHeight-doc.clientHeight;
    if(progressBar)progressBar.style.transform='scaleX('+(max>0?Math.min(1,Math.max(0,scrollY/max)):0)+')';
    const pos=scrollY+140;
    let currentId='';
    for(const sec of trackedSections){if(sec.offsetTop<=pos)currentId=sec.id;}
    navLinks.forEach(a=>a.classList.toggle('is-active',a.getAttribute('href')==='#'+currentId));
    scrollTicking=false;
  });
},{passive:true});

/* GPU-friendly spotlight hover on pointer devices */
if(window.matchMedia('(hover:hover) and (pointer:fine)').matches){
  let activeSpot=null,rafSpot=null,lastX=0,lastY=0;
  document.addEventListener('pointermove',e=>{
    const card=e.target.closest?.('.spotlight');
    if(!card){activeSpot=null;return}
    activeSpot=card;lastX=e.clientX;lastY=e.clientY;
    if(rafSpot)return;
    rafSpot=requestAnimationFrame(()=>{
      if(activeSpot){
        const r=activeSpot.getBoundingClientRect();
        activeSpot.style.setProperty('--mx',(lastX-r.left)+'px');
        activeSpot.style.setProperty('--my',(lastY-r.top)+'px');
      }
      rafSpot=null;
    });
  },{passive:true});
}

/* Theme toggle */
const savedTheme=localStorage.getItem('pj-theme');
if(savedTheme)document.documentElement.dataset.theme=savedTheme;
const themeBtn=$('#themeToggle');
if(themeBtn){
  themeBtn.textContent=document.documentElement.dataset.theme==='dark'?'☼':'☾';
  themeBtn.addEventListener('click',()=>{
    const next=document.documentElement.dataset.theme==='dark'?'light':'dark';
    document.documentElement.dataset.theme=next;
    localStorage.setItem('pj-theme',next);
    themeBtn.textContent=next==='dark'?'☼':'☾';
  });
}

/* Bilingual EN/HI translations */
const translations={
  en:{navHome:'Home',navAbout:'About',navSkills:'Skills',navProjects:'Projects',navEducation:'Education',navResume:'Resume',navSocial:'Social',navContact:'Contact',letsTalk:"Let's talk ↗",available:'CURIOUS MIND. CREATIVE BUILDER.',hello:"Hello, I'm",heroRole:'Student <b>·</b> Web Developer <b>·</b> Creative Creator',heroDesc:'I turn curiosity into digital experiences. Exploring technology, building for the web, and learning something new every day.',exploreWork:'Explore my work ↗',moreAbout:'More about me',aboutLabel:'THE PERSON BEHIND THE PIXELS',aboutTitle:'A little about <span class="gradient-text">me.</span>',aboutQuote:'Technology has felt like my own world since childhood. I love exploring how things work and turning ideas into something real.',aboutBody:"I'm a BCA student at IGNOU with a strong interest in electronics, technology and web development. I enjoy learning by making things — from small experiments to useful digital projects. My journey is just getting started, and I'm excited about what comes next.",skillsTitle:'Tools of my <span class="gradient-text">trade.</span>',skillsSub:'A growing toolkit for bringing ideas to life.',projectsTitle:"Things I've <span class='gradient-text'>built.</span>",projectsSub:'A selection of experiments and projects. More details will be added as the portfolio grows.',educationTitle:'Learning is a <span class="gradient-text">lifelong thing.</span>',contactTitle:'Let\'s make<br><span class="gradient-text">something real.</span>',contactSub:"Have a project, opportunity or simply want to say hello? I'd be glad to hear from you."},
  hi:{navHome:'होम',navAbout:'परिचय',navSkills:'कौशल',navProjects:'प्रोजेक्ट्स',navEducation:'शिक्षा',navResume:'रेज़्यूमे',navSocial:'सोशल',navContact:'संपर्क',letsTalk:'बात करें ↗',available:'जिज्ञासु सोच। रचनात्मक निर्माता।',hello:'नमस्ते, मैं हूँ',heroRole:'विद्यार्थी <b>·</b> वेब डेवलपर <b>·</b> क्रिएटिव क्रिएटर',heroDesc:'मैं अपनी जिज्ञासा को डिजिटल अनुभवों में बदलता हूँ। टेक्नोलॉजी सीखना, वेब के लिए बनाना और हर दिन कुछ नया जानना मुझे पसंद है।',exploreWork:'मेरे काम देखें ↗',moreAbout:'मेरे बारे में',aboutLabel:'पिक्सल के पीछे का व्यक्ति',aboutTitle:'मेरे बारे में <span class="gradient-text">थोड़ा जानें।</span>',aboutQuote:'बचपन से ही टेक्नोलॉजी की दुनिया मुझे अपनी-सी लगती है। चीजें कैसे काम करती हैं, यह जानना और विचारों को हकीकत में बदलना मुझे पसंद है।',aboutBody:'मैं IGNOU से BCA का विद्यार्थी हूँ। इलेक्ट्रॉनिक्स, टेक्नोलॉजी और वेब डेवलपमेंट में मेरी खास रुचि है। छोटे प्रयोगों से लेकर उपयोगी डिजिटल प्रोजेक्ट्स तक, मैं बनाकर सीखना पसंद करता हूँ। मेरी यात्रा अभी शुरू हुई है।',skillsTitle:'मेरे काम के <span class="gradient-text">औज़ार।</span>',skillsSub:'विचारों को हकीकत बनाने के लिए बढ़ता हुआ कौशल-संग्रह।',projectsTitle:'मेरे बनाए <span class="gradient-text">प्रोजेक्ट्स।</span>',projectsSub:'कुछ प्रयोग और प्रोजेक्ट्स। पोर्टफोलियो बढ़ने के साथ और जानकारी जोड़ी जाएगी।',educationTitle:'सीखना एक <span class="gradient-text">आजीवन यात्रा है।</span>',contactTitle:'आइए कुछ<br><span class="gradient-text">नया बनाते हैं।</span>',contactSub:'कोई प्रोजेक्ट, अवसर या बस नमस्ते कहना चाहते हैं? आपका संदेश पाकर खुशी होगी।'}
};

let lang=localStorage.getItem('pj-language')||'en';
let dynamicProfile=null;
let dynamicProjects=null;
let dynamicDb=null;

function applyDynamicProfileText(){
  if(!dynamicProfile)return;
  const quote=$('.about-note p, .bento-quote p');
  if(quote){
    if(lang==='hi'&&dynamicProfile.about_hi)quote.textContent=dynamicProfile.about_hi;
    else if(dynamicProfile.about_en)quote.textContent=dynamicProfile.about_en;
  }
}

/* Project quick-view modal */
const projectModal=$('#projectModal');
function openProjectModal(p){
  if(!projectModal)return;
  $('#modalCategory').textContent=(p.category||'project').toUpperCase()+(p.featured?' · FEATURED':'');
  $('#modalTitle').textContent=p.title||'Project';
  const desc=(lang==='hi'?(p.description_hi||p.summary_hi||p.description_en||p.summary_en):(p.description_en||p.summary_en||p.description_hi||p.summary_hi))||'More details coming soon.';
  $('#modalDescription').textContent=desc;
  const links=[];
  const liveUrl=safeHttpUrl(p.project_url);
  const codeUrl=safeHttpUrl(p.source_url);
  if(liveUrl)links.push('<a class="button button-small" href="'+safe(liveUrl)+'" target="_blank" rel="noopener noreferrer">Open Live Demo ↗</a>');
  if(codeUrl)links.push('<a class="button button-ghost button-small" href="'+safe(codeUrl)+'" target="_blank" rel="noopener noreferrer">View Source Code ↗</a>');
  $('#modalLinks').innerHTML=links.join('')||'<span class="mono-tag">Overview project</span>';
  projectModal.showModal();
}
$('#closeProjectModal')?.addEventListener('click',()=>projectModal?.close());
projectModal?.addEventListener('click',e=>{if(e.target===projectModal)projectModal.close()});

function renderDynamicProjects(){
  if(!dynamicProjects?.length)return;
  const grid=$('#projectGrid');
  if(!grid)return;
  const filter=activeFilter();
  grid.innerHTML=dynamicProjects.map((p,i)=>{
    const liveUrl=safeHttpUrl(p.project_url);
    const codeUrl=safeHttpUrl(p.source_url);
    const summary=(lang==='hi'?(p.summary_hi||p.summary_en):(p.summary_en||p.summary_hi))||'';
    const hiddenClass=(filter!=='all'&&p.category!==filter)?' hidden':'';
    const links=[
      liveUrl?'<a class="project-tag" href="'+safe(liveUrl)+'" target="_blank" rel="noopener noreferrer" data-project-event="'+safe(p.id)+'">DEMO ↗</a>':'',
      codeUrl?'<a class="project-tag" href="'+safe(codeUrl)+'" target="_blank" rel="noopener noreferrer">CODE ↗</a>':''
    ].filter(Boolean).join('');
    return '<article class="project-card spotlight reveal visible'+hiddenClass+'" data-category="'+safe(p.category)+'" data-project-idx="'+i+'"><div class="project-visual '+categoryVisualClass(p.category)+'"><div class="project-visual-head"><span>'+String(i+1).padStart(2,'0')+' / '+safe(p.category).toUpperCase()+'</span>'+(p.featured?'<span class="featured-pill">★ FEATURED</span>':'')+'</div><strong>'+safe(p.title)+'</strong><i>↗</i></div><div class="project-info"><div><h3>'+safe(p.title)+'</h3><p>'+safe(summary)+'</p></div>'+(links?'<div class="project-links">'+links+'</div>':'')+'</div></article>';
  }).join('');
  grid.querySelectorAll('.project-card').forEach(card=>{
    card.addEventListener('click',e=>{
      if(e.target.closest('a'))return;
      const item=dynamicProjects[Number(card.dataset.projectIdx)];
      if(item)openProjectModal(item);
    });
  });
  if(dynamicDb){
    grid.querySelectorAll('[data-project-event]').forEach(a=>a.addEventListener('click',()=>recordEvent(dynamicDb,'project_click',location.pathname,a.dataset.projectEvent)));
  }
}

function setLanguage(next){
  lang=next;
  localStorage.setItem('pj-language',lang);
  document.documentElement.lang=lang==='hi'?'hi':'en';
  $$('[data-i18n]').forEach(el=>{const value=translations[lang][el.dataset.i18n];if(value)el.innerHTML=value});
  applyDynamicProfileText();
  renderDynamicProjects();
  $('#languageToggle').textContent=lang==='en'?'हि':'EN';
}
$('#languageToggle').addEventListener('click',()=>setLanguage(lang==='en'?'hi':'en'));
setLanguage(lang);

$$('.filter').forEach(btn=>btn.addEventListener('click',()=>{
  $$('.filter').forEach(b=>b.classList.remove('active'));
  btn.classList.add('active');
  const filter=btn.dataset.filter;
  $$('.project-card').forEach(card=>card.classList.toggle('hidden',filter!=='all'&&card.dataset.category!==filter));
}));

$('#menuToggle').addEventListener('click',()=>{
  const open=document.body.classList.toggle('menu-open');
  $('#menuToggle').setAttribute('aria-expanded',String(open));
});
$$('.desktop-nav a').forEach(a=>a.addEventListener('click',()=>{
  document.body.classList.remove('menu-open');
  $('#menuToggle').setAttribute('aria-expanded','false');
}));

/* Copy portfolio link */
$('#copyPortfolioLink')?.addEventListener('click',async()=>{
  try{
    await navigator.clipboard.writeText(location.href.split('#')[0]);
    showPublicToast('Portfolio link copied!');
  }catch(_){
    showPublicToast('Copy failed — please copy from address bar.');
  }
});

/* Contact message char counter */
const msgInput=$('#contactMessageInput');
const msgCount=$('#messageCharCount');
if(msgInput&&msgCount){
  msgInput.addEventListener('input',()=>{msgCount.textContent=msgInput.value.length+' / 5000';});
}

/* Scroll reveal observer */
const observer=new IntersectionObserver(entries=>entries.forEach(entry=>{
  if(entry.isIntersecting){entry.target.classList.add('visible');observer.unobserve(entry.target)}
}),{threshold:.1});
$$('.reveal').forEach(el=>observer.observe(el));

/* Command Palette (Ctrl+K) */
const cmdPalette=$('#cmdPalette');
const cmdInput=$('#cmdInput');
const cmdList=$('#cmdList');
const commands=[
  {label:'Go to Home',hint:'Section',run:()=>{location.hash='#home'}},
  {label:'Go to About',hint:'Section',run:()=>{location.hash='#about'}},
  {label:'Go to Skills',hint:'Section',run:()=>{location.hash='#skills'}},
  {label:'Go to Projects',hint:'Section',run:()=>{location.hash='#projects'}},
  {label:'Go to Education',hint:'Section',run:()=>{location.hash='#education'}},
  {label:'Go to Degrees & Certificates',hint:'Section',run:()=>{location.hash='#certificates'}},
  {label:'Go to Resume',hint:'Section',run:()=>{location.hash='#resume'}},
  {label:'Go to Contact',hint:'Section',run:()=>{location.hash='#contact'}},
  {label:'Ask to Aisha ✦',hint:'AI Assistant',run:()=>openAisha()},
  {label:'Toggle Dark / Light Theme',hint:'Action',run:()=>$('#themeToggle')?.click()},
  {label:'Switch Language (EN / हिंदी)',hint:'Action',run:()=>$('#languageToggle')?.click()},
  {label:'Copy Portfolio Link',hint:'Action',run:()=>$('#copyPortfolioLink')?.click()},
  {label:'Open Admin Console ↗',hint:'Private',run:()=>{location.href='admin.html'}}
];
function renderCommands(q=''){
  if(!cmdList)return;
  const term=q.trim().toLowerCase();
  const filtered=commands.filter(c=>!term||c.label.toLowerCase().includes(term)||c.hint.toLowerCase().includes(term));
  cmdList.innerHTML=filtered.map((c,i)=>'<button type="button" class="cmd-item" data-cmd-idx="'+i+'"><span>'+safe(c.label)+'</span><small>'+safe(c.hint)+'</small></button>').join('')||'<p style="padding:12px;margin:0;color:var(--muted);font-size:12px">No matching commands.</p>';
  cmdList.querySelectorAll('.cmd-item').forEach((btn,i)=>{
    btn.addEventListener('click',()=>{cmdPalette.close();filtered[i].run();});
  });
}
function openCmdPalette(){
  if(!cmdPalette)return;
  cmdInput.value='';
  renderCommands();
  cmdPalette.showModal();
  setTimeout(()=>cmdInput.focus(),30);
}
$('#cmdTrigger')?.addEventListener('click',openCmdPalette);
$('#cmdClose')?.addEventListener('click',()=>cmdPalette?.close());
cmdInput?.addEventListener('input',()=>renderCommands(cmdInput.value));
cmdPalette?.addEventListener('click',e=>{if(e.target===cmdPalette)cmdPalette.close()});
document.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();cmdPalette?.open?cmdPalette.close():openCmdPalette();}
});

/* Certificate Lightbox Modal */
const certModal=$('#certModal');
function parseCertMeta(name){
  const ext=(name.split('.').pop()||'').toLowerCase();
  const base=name.slice(0,Math.max(0,name.length-ext.length-1));
  const parts=base.split('__');
  const clean=s=>(s&&s!=='na')?s.replace(/-/g,' '):'';
  if(parts.length>=4)return{title:clean(parts[1])||'Certificate',issuer:clean(parts[2]),year:clean(parts[3]),ext};
  return{title:clean(base)||'Certificate',issuer:'',year:'',ext};
}
function openCertModal(item){
  if(!certModal)return;
  const meta=[item.issuer,item.year].filter(Boolean).join(' · ')||'VERIFIED CREDENTIAL';
  $('#certModalMeta').textContent=meta.toUpperCase();
  $('#certModalTitle').textContent=item.title;
  $('#certModalOpen').href=item.url;
  const preview=$('#certModalPreview');
  preview.innerHTML=item.isImage
    ?'<img src="'+safe(item.url)+'" alt="'+safe(item.title)+'">'
    :'<div class="cert-modal-pdf"><b style="font-size:32px;display:block;margin-bottom:10px">PDF</b>Verified PDF document — click "Open full file ↗" below to view or download.</div>';
  certModal.showModal();
}
$('#closeCertModal')?.addEventListener('click',()=>certModal?.close());
certModal?.addEventListener('click',e=>{if(e.target===certModal)certModal.close()});

async function loadPublicCertificates(db){
  const grid=$('#certificatesGrid');
  if(!grid)return;
  try{
    const {data,error}=await db.storage.from('portfolio-assets').list('certificates',{limit:50,sortBy:{column:'name',order:'desc'}});
    if(error||!data)return;
    const files=data.filter(f=>f&&f.name&&!f.name.startsWith('.')&&/\.(pdf|jpe?g|png|webp)$/i.test(f.name));
    const badge=$('#certCountBadge');
    if(badge)badge.textContent=files.length+' uploaded';
    if(!files.length)return;
    const items=files.map(f=>{
      const meta=parseCertMeta(f.name);
      const url=db.storage.from('portfolio-assets').getPublicUrl('certificates/'+f.name).data.publicUrl;
      return{...meta,url,name:f.name,isImage:['jpg','jpeg','png','webp'].includes(meta.ext)};
    });
    grid.innerHTML=items.map((item,i)=>
      '<article class="cert-card spotlight reveal visible" data-cert-idx="'+i+'">'+
      '<div class="cert-thumb">'+
      (item.isImage?'<img src="'+safe(item.url)+'" alt="'+safe(item.title)+'" loading="lazy">':'<div class="cert-pdf-badge"><b>PDF</b><span>DOCUMENT</span></div>')+
      '<span class="cert-verified-chip">✓ VERIFIED</span></div>'+
      '<div class="cert-info"><b>'+safe(item.title)+'</b>'+
      '<small>'+safe(item.issuer||'Official credential')+'</small>'+
      '<div class="cert-meta-row"><span>'+safe(item.year||item.ext.toUpperCase())+'</span><span>INSPECT ↗</span></div></div></article>'
    ).join('');
    grid.querySelectorAll('.cert-card').forEach(card=>{
      card.addEventListener('click',()=>{
        const item=items[Number(card.dataset.certIdx)];
        if(item)openCertModal(item);
      });
    });
  }catch(_){}
}

/* Supabase dynamic hydration */
async function connectPortfolioData(){
  const db=getSupabaseClient();
  if(!db)return;
  dynamicDb=db;
  loadPublicCertificates(db);
  const [profile,skills,projects,socials]=await Promise.all([
    db.from('profile').select('*').order('updated_at',{ascending:false}).limit(1).maybeSingle(),
    db.from('skills').select('*').eq('visible',true).order('sort_order'),
    db.from('projects').select('*').eq('published',true).order('sort_order'),
    db.from('social_links').select('*').eq('visible',true).order('sort_order')
  ]);
  if(profile.data){
    const p=profile.data;
    dynamicProfile=p;
    const version=p.updated_at?('?v='+encodeURIComponent(p.updated_at)):'';
    const hero=$('.hero h1');
    if(hero){
      const name=safe(p.display_name||'Pankaj Kumar').split(' ');
      hero.innerHTML=name.length>1?safe(name[0])+'<br><span class="gradient-text">'+safe(name.slice(1).join(' '))+'</span>':safe(name[0]);
    }
    const avatar=$('#heroMonogram');
    if(avatar&&p.avatar_path){
      const image=db.storage.from('portfolio-assets').getPublicUrl(p.avatar_path).data.publicUrl+version;
      avatar.innerHTML='<img src="'+safe(image)+'" alt="Profile photo">';
    }
    const resumePanel=$('.resume-panel');
    if(resumePanel&&p.resume_path){
      const resumeUrl=db.storage.from('portfolio-assets').getPublicUrl(p.resume_path).data.publicUrl+version;
      const status=$('.resume-status',resumePanel);
      if(status){status.innerHTML='<a href="'+safe(resumeUrl)+'" target="_blank" rel="noopener noreferrer">DOWNLOAD RESUME ↗</a>';}
    }
    const role=$('.hero h2');
    if(role)role.textContent=p.professional_title||'Student | Web Developer | Creative Creator';
    const loc=$('.hero-meta span');
    if(loc&&p.location)loc.textContent='⌖ '+p.location+', India';
    applyDynamicProfileText();
    const resumeName=$('.resume-copy h3');
    if(resumeName)resumeName.textContent=p.display_name||'Pankaj Kumar';
  }
  if(skills.data?.length){
    const grid=$('.skill-grid');
    if(grid){
      grid.innerHTML=skills.data.map((s,i)=>'<div class="skill-card spotlight reveal visible"><span>'+String(i+1).padStart(2,'0')+'</span><b>'+safe(s.name)+'</b><small>'+safe(s.category).toUpperCase()+'</small></div>').join('');
    }
    const cnt=String(skills.data.length).padStart(2,'0');
    const statEl=$('#skillStatCount');if(statEl)statEl.innerHTML=cnt+'<span>+</span>';
    const badgeEl=$('#skillsCountBadge');if(badgeEl)badgeEl.textContent=cnt+' skills';
  }
  if(projects.data?.length){
    dynamicProjects=projects.data;
    renderDynamicProjects();
  }
  if(socials.data?.length){
    const grid=$('.social-grid');
    if(grid){
      grid.innerHTML=socials.data.filter(s=>safeHttpUrl(s.url)).map(s=>'<a class="social-card spotlight" href="'+safe(safeHttpUrl(s.url))+'" target="_blank" rel="noopener noreferrer"><b>'+safe(s.platform)+'</b><span>Visit profile</span><small>OPEN ↗</small></a>').join('');
    }
  }
  const form=$('#publicContactForm');
  if(form){
    form.addEventListener('submit',async e=>{
      e.preventDefault();
      const status=$('#contactFormStatus'),data=new FormData(form),button=form.querySelector('button[type="submit"]');
      if(String(data.get('website')||'').trim()){status.textContent='Message could not be sent.';return}
      const last=Number(localStorage.getItem('pj-contact-last-send')||0);
      if(Date.now()-last<60000){status.textContent='Please wait a minute before sending another message.';return}
      const payload={name:String(data.get('name')).trim(),email:String(data.get('email')).trim(),subject:String(data.get('subject')||'').trim()||null,message:String(data.get('message')).trim()};
      if(!payload.name||!payload.email||payload.message.length<5){status.textContent='Please complete the required fields.';return}
      if(button)button.disabled=true;
      status.textContent='Sending…';
      try{
        const {data:result,error}=await db.functions.invoke('submit-contact',{body:{...payload,website:String(data.get('website')||'')}});
        if(error||!result?.ok)throw error||new Error('Contact endpoint unavailable');
        localStorage.setItem('pj-contact-last-send',String(Date.now()));
        status.textContent='Message sent successfully. Thank you!';
        showPublicToast('Message sent to Pankaj!');
        form.reset();
        if(msgCount)msgCount.textContent='0 / 5000';
      }catch(_){
        status.textContent='Could not send your message right now. Please try again later.';
      }finally{
        if(button)button.disabled=false;
      }
    });
  }
}

async function recordEvent(db,eventName,pagePath,projectId){
  if(localStorage.getItem('pj-analytics-consent')!=='yes')return;
  try{
    await db.from('site_events').insert({event_name:eventName,page_path:pagePath,project_id:projectId||null,referrer_host:document.referrer?new URL(document.referrer).host:null});
  }catch(_){}
}

function setupAnalyticsConsent(){
  const banner=$('#analyticsConsent'),choice=localStorage.getItem('pj-analytics-consent');
  if(!choice&&banner)banner.style.display='flex';
  const record=()=>{
    if(localStorage.getItem('pj-analytics-consent')!=='yes')return;
    const db=getSupabaseClient();
    if(!db)return;
    recordEvent(db,'page_view',location.pathname,null);
  };
  $('#analyticsAccept')?.addEventListener('click',()=>{localStorage.setItem('pj-analytics-consent','yes');if(banner)banner.style.display='none';record()});
  $('#analyticsReject')?.addEventListener('click',()=>{localStorage.setItem('pj-analytics-consent','no');if(banner)banner.style.display='none'});
  if(choice==='yes')record();
}

connectPortfolioData().catch(()=>{}).finally(setupAnalyticsConsent);

/* ASK TO AISHA chat */
let openAisha=()=>{};
(function setupAishaChat(){
  const toggle=$('#aishaToggle'),panel=$('#aishaPanel'),form=$('#aishaForm'),input=$('#aishaInput'),messages=$('#aishaMessages'),status=$('#aishaStatus');
  if(!toggle||!panel||!form)return;
  const historyKey='pj-aisha-chat-history';
  const sendBtn=form.querySelector('button[type="submit"]');
  let sending=false;
  let history=[];
  try{
    const saved=JSON.parse(localStorage.getItem(historyKey)||'[]');
    if(Array.isArray(saved))history=saved.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.content==='string').slice(-12).map(m=>({role:m.role,content:m.content.slice(0,1200)}));
  }catch(_){}
  function setOpen(open){
    panel.hidden=!open;
    panel.style.display=open?'flex':'none';
    toggle.setAttribute('aria-expanded',String(open));
    if(open)setTimeout(()=>input.focus(),40);
  }
  openAisha=()=>setOpen(true);
  toggle.addEventListener('click',()=>setOpen(panel.hidden));
  $('#aishaClose')?.addEventListener('click',()=>setOpen(false));
  $('#heroAskBtn')?.addEventListener('click',()=>setOpen(true));
  $('#aishaClear')?.addEventListener('click',()=>{
    history=[];
    try{localStorage.removeItem(historyKey)}catch(_){}
    messages.innerHTML='<p class="aisha-bubble is-assistant">Chat cleared! Kuch naya poochhiye Pankaj ke baare mein. ✨</p>';
    status.textContent='Replies use verified portfolio facts · AI assistant';
  });
  function bubble(text,who){
    const p=document.createElement('p');
    p.textContent=text;
    p.className='aisha-bubble '+(who==='user'?'is-user':'is-assistant');
    messages.appendChild(p);
    messages.scrollTop=messages.scrollHeight;
    return p;
  }
  history.forEach(item=>bubble(item.content,item.role));
  async function askQuestion(message){
    if(sending||!message)return;
    sending=true;
    if(sendBtn)sendBtn.disabled=true;
    input.value='';
    bubble(message,'user');
    const pending=bubble('Aisha is thinking…','assistant');
    status.textContent='Connecting securely…';
    const client=getSupabaseClient();
    if(!client){
      pending.textContent='Chat service is not configured yet.';
      status.textContent='';
      sending=false;
      if(sendBtn)sendBtn.disabled=false;
      return;
    }
    try{
      const {data,error}=await client.functions.invoke('ask-to-aisha',{body:{message,history}});
      if(error)throw error;
      const answer=data?.answer||'Sorry, I could not prepare a reply.';
      pending.textContent=answer;
      history.push({role:'user',content:message},{role:'assistant',content:answer});
      history=history.slice(-12);
      try{localStorage.setItem(historyKey,JSON.stringify(history))}catch(_){}
      status.textContent=data?.mode==='verified_fallback'?'Verified portfolio facts · AI temporarily busy':'ASK TO AISHA · Portfolio assistant';
    }catch(_){
      pending.textContent='Aisha abhi busy hai. Thodi der baad dobara try kijiye.';
      status.textContent='ASK TO AISHA · Temporary connection issue';
    }finally{
      sending=false;
      if(sendBtn)sendBtn.disabled=false;
    }
  }
  $('#aishaChips')?.addEventListener('click',e=>{
    const chip=e.target.closest('[data-aisha-q]');
    if(chip)askQuestion(chip.dataset.aishaQ);
  });
  form.addEventListener('submit',e=>{
    e.preventDefault();
    askQuestion(input.value.trim());
  });
})();
