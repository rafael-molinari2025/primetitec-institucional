/* RM PrimeTI Tecnologia — main.js */

function t(key, fallback) {
  return window.i18n ? window.i18n.t(key, fallback) : fallback;
}

const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ============================================================
   CENA DO HERÓI — a hora controla o céu, o sol e as janelas
   ============================================================ */
(function initHeroScene() {
  const scene = document.getElementById('heroScene');
  if (!scene) return;
  const input = document.getElementById('sceneHour');
  const clock = document.getElementById('sceneClock');
  const msg   = document.getElementById('sceneMsg');
  const sky   = scene.querySelector('.sky');
  const sun   = scene.querySelector('.sun');
  const far   = scene.querySelector('.far');
  const tech  = scene.querySelector('.tech');
  const wins  = [...scene.querySelectorAll('.win[data-off]')].map(el => ({ el, off: Number(el.dataset.off) }));

  const START = 16, END = 20, DURATION = 7000;
  const SKY = [[15, [168,214,222]], [17, [250,205,160]], [18.3, [240,132,96]], [20, [70,58,104]], [22, [34,34,72]]];
  const FAR = [[15, [120,172,180]], [18.3, [176,92,84]], [20, [44,42,82]], [22, [22,26,56]]];

  let hour = END, frame = 0, lastMsg = '';

  function ramp(stops) {
    let i = 0;
    while (i < stops.length - 2 && hour > stops[i + 1][0]) i++;
    const [h0, a] = stops[i], [h1, b] = stops[i + 1];
    const k = Math.min(1, Math.max(0, (hour - h0) / (h1 - h0)));
    return 'rgb(' + a.map((v, n) => Math.round(v + (b[n] - v) * k)).join(',') + ')';
  }

  function message() {
    if (hour < 17)   return t('scene.day',   'Sua equipe está trabalhando. O chamado pode ser aberto a qualquer hora.');
    if (hour < 18)   return t('scene.late',  'Chamados abertos até as 17h têm retorno até as 20h.');
    if (hour < 18.5) return t('scene.dusk',  'O escritório esvazia e o atendimento remoto começa.');
    return t('scene.night', 'Atendimento remoto até as 22h e visitas com hora marcada.');
  }

  function render(h) {
    hour = h;
    const mins = Math.floor(h * 4 + .001) * 15;
    const sep  = document.documentElement.lang === 'en' ? ':' : 'h';
    const text = Math.floor(mins / 60) + sep + String(mins % 60).padStart(2, '0');
    sky.style.fill = ramp(SKY);
    far.style.fill = ramp(FAR);
    sun.style.transform = `translateY(${Math.round((h - 15) * 110)}px)`;
    wins.forEach(w => w.el.classList.toggle('off', h >= w.off));
    tech.classList.toggle('on', h >= 18);
    clock.textContent = text;
    input.value = h;
    input.setAttribute('aria-valuetext', text);
    const next = message();
    if (next !== lastMsg) { msg.textContent = next; lastMsg = next; }
  }

  function stop() { cancelAnimationFrame(frame); frame = 0; }

  function play() {
    let t0;
    const step = now => {
      t0 = t0 ?? now;
      const k = Math.min(1, (now - t0) / DURATION);
      render(START + (END - START) * k);
      frame = k < 1 ? requestAnimationFrame(step) : 0;
    };
    render(START);
    frame = requestAnimationFrame(step);
  }

  input.addEventListener('input', () => { stop(); render(Number(input.value)); });
  document.addEventListener('primetitec:langchange', () => render(hour));
  reduceMotion.addEventListener('change', () => { if (reduceMotion.matches && frame) { stop(); render(END); } });

  if (reduceMotion.matches) render(END); else play();
})();

/* ============================================================
   LUZES — telas do portfólio, horários e prédios do rodapé
   acendem quando entram na tela. Sem JS ou com movimento
   reduzido, tudo já aparece aceso.
   ============================================================ */
(function initLights() {
  const groups = document.querySelectorAll('.work-grid li, .hours-chart, .skyline');
  if (reduceMotion.matches || !('IntersectionObserver' in window)) return;
  const io = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.remove('unlit');
      io.unobserve(entry.target);
    });
  }, { threshold: .3 });
  groups.forEach(el => { el.classList.add('unlit'); io.observe(el); });
})();

/* ============================================================
   COOKIE BANNER + ANALYTICS CONSENT
   ============================================================ */
(function initCookies() {
  const banner  = document.getElementById('cookieBanner');
  if (!banner) return;

  const stored = localStorage.getItem('primetiti_cookies');
  if (stored === 'yes')  { banner.classList.add('hidden'); loadAnalytics(); return; }
  if (stored === 'no')   { banner.classList.add('hidden'); return; }

  // First visit — show after 2s
  setTimeout(() => banner.classList.add('visible'), 2000);

  document.getElementById('cookieAccept')?.addEventListener('click', () => {
    localStorage.setItem('primetiti_cookies', 'yes');
    banner.classList.remove('visible');
    setTimeout(() => banner.classList.add('hidden'), 500);
    if (typeof window.gtag === 'function') {
      window.gtag('consent', 'update', {
        ad_storage: 'granted', ad_user_data: 'granted',
        ad_personalization: 'granted', analytics_storage: 'granted'
      });
    }
    loadAnalytics();
  });

  document.getElementById('cookieDecline')?.addEventListener('click', () => {
    localStorage.setItem('primetiti_cookies', 'no');
    banner.classList.remove('visible');
    setTimeout(() => banner.classList.add('hidden'), 500);
  });
})();

function loadAnalytics() {
  // ── Google Analytics 4 ──────────────────────────────────
  // O GA4 (G-61905KJ0HR) já é carregado no <head> com o modo de consentimento.
  // Deixe este ID como 'G-XXXXXXXXXX' para não carregar a tag duas vezes.
  const GA_ID = 'G-XXXXXXXXXX';
  if (GA_ID !== 'G-XXXXXXXXXX') {
    const s = document.createElement('script');
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
    s.async = true;
    document.head.appendChild(s);
    window.dataLayer = window.dataLayer || [];
    function gtag(){dataLayer.push(arguments);}
    gtag('js', new Date());
    gtag('config', GA_ID);
  }

  // ── Microsoft Clarity ───────────────────────────────────
  // Substitua 'XXXXXXXXXX' pelo seu Project ID
  // Obtido em: clarity.microsoft.com → seu projeto → Settings
  const CLARITY_ID = 'XXXXXXXXXX';
  if (CLARITY_ID !== 'XXXXXXXXXX') {
    (function(c,l,a,r,i,t,y){
      c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
      t=l.createElement(r);t.async=1;t.src='https://www.clarity.ms/tag/'+i;
      y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
    })(window,document,'clarity','script',CLARITY_ID);
  }
}

/* ============================================================
   BACK TO TOP
   ============================================================ */
(function initBackToTop() {
  const btn = document.getElementById('backToTop');
  if (!btn) return;
  window.addEventListener('scroll', () => {
    btn.classList.toggle('visible', window.scrollY > 450);
  }, { passive: true });
  btn.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
  });
})();

/* ============================================================
   FAQ ACCORDION
   ============================================================ */
(function initFaq() {
  document.querySelectorAll('.faq-q').forEach(btn => {
    btn.addEventListener('click', function() {
      const item   = this.closest('.faq-item');
      const isOpen = item.classList.contains('open');
      // close others
      document.querySelectorAll('.faq-item.open').forEach(i => {
        i.classList.remove('open');
        i.querySelector('.faq-q').setAttribute('aria-expanded', 'false');
        i.querySelector('i').className = 'fas fa-plus';
      });
      if (!isOpen) {
        item.classList.add('open');
        this.setAttribute('aria-expanded', 'true');
        this.querySelector('i').className = 'fas fa-minus';
      }
    });
  });
})();

/* ============================================================
   QUICK QUOTE FORM
   ============================================================ */
(function initQuickQuote() {
  const form   = document.getElementById('quickQuoteForm');
  const status = document.getElementById('qqStatus');
  const btn    = document.getElementById('qqSubmitBtn');
  if (!form) return;

  form.addEventListener('submit', async function(e) {
    e.preventDefault();
    const nome     = form.querySelector('#qq-nome').value.trim();
    const telefone = form.querySelector('#qq-whats').value.trim();
    const servico  = form.querySelector('#qq-servico').value;
    const mensagem = form.querySelector('#qq-descricao').value.trim();

    if (!nome || !telefone || !servico) {
      showQQStatus('error', t('js.qqRequired', 'Preencha os campos obrigatórios (*).'));
      return;
    }

    btn.disabled = true;
    btn.querySelector('span').textContent = t('js.sending', 'Enviando…');

    try {
      // sem cliente ou com erro no insert, cai no WhatsApp: nunca confirmar um pedido que não foi salvo
      if (!window.primetiDb) throw new Error('Supabase indisponível');
      const { error } = await window.primetiDb.from('leads').insert({
        nome, telefone, servico,
        mensagem: mensagem || 'Orçamento rápido via site',
        origem: 'orcamento_rapido'
      });
      if (error) throw error;
      showQQStatus('success', t('js.qqSuccess', '✓ Solicitação recebida! Entraremos em contato em breve.'));
      form.reset();
    } catch (err) {
      console.error('[PrimeTI] Erro ao salvar orçamento:', err);
      // fallback: open WhatsApp
      const txt = encodeURIComponent('Olá! Sou ' + nome + ', tenho interesse em: ' + servico + '. ' + mensagem);
      if (window.primetiConversaoWhatsApp) window.primetiConversaoWhatsApp('orcamento_rapido');
      const url = 'https://wa.me/5531990656645?text=' + txt;
      // se o navegador bloquear a nova aba, abre na mesma
      if (!window.open(url, '_blank')) window.location.href = url;
      showQQStatus('success', t('js.qqRedirect', '✓ Redirecionando para o WhatsApp…'));
    } finally {
      btn.disabled = false;
      btn.querySelector('span').textContent = t('qq.submit', 'Solicitar Orçamento Grátis');
    }
  });

  function showQQStatus(type, msg) {
    if (!status) return;
    status.className = 'form-status ' + (type === 'success' ? 'status-ok' : 'status-err');
    status.textContent = msg;
    if (type === 'success') setTimeout(() => { status.textContent = ''; status.className = 'form-status'; }, 6000);
  }
})();

/* ============================================================
   NAVBAR — scroll & active link
   ============================================================ */
(function initNavbar() {
  const navbar  = document.getElementById('navbar');
  const toggle  = document.getElementById('navToggle');
  const menu    = document.getElementById('navMenu');
  const links   = document.querySelectorAll('.nav-link');

  window.addEventListener('scroll', () => {
    navbar.classList.toggle('scrolled', window.scrollY > 50);
    setActive();
  });

  function setActive() {
    let current = '';
    document.querySelectorAll('section[id]').forEach(sec => {
      if (window.scrollY >= sec.offsetTop - 130) current = sec.id;
    });
    links.forEach(l => {
      l.classList.toggle('active', l.getAttribute('href') === '#' + current);
    });
  }

  /* mobile toggle */
  toggle.addEventListener('click', () => {
    const open = menu.classList.toggle('open');
    toggle.setAttribute('aria-expanded', open);
    const [s1, s2, s3] = toggle.querySelectorAll('span');
    if (open) {
      s1.style.transform = 'rotate(45deg) translate(5px,5px)';
      s2.style.opacity   = '0';
      s3.style.transform = 'rotate(-45deg) translate(5px,-5px)';
    } else {
      s1.style.transform = s3.style.transform = '';
      s2.style.opacity = '';
    }
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu.classList.contains('open')) { toggle.click(); toggle.focus(); }
  });

  links.forEach(l => l.addEventListener('click', () => {
    menu.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
    const [s1, s2, s3] = toggle.querySelectorAll('span');
    s1.style.transform = s3.style.transform = '';
    s2.style.opacity = '';
  }));
})();

/* ============================================================
   SMOOTH SCROLL (anchor links)
   ============================================================ */
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', function (e) {
    const target = document.querySelector(this.getAttribute('href'));
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
  });
});

/* ============================================================
   FOOTER YEAR
   ============================================================ */
const yearEl = document.getElementById('year');
if (yearEl) yearEl.textContent = new Date().getFullYear();
