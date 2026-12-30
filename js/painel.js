/* RM PrimeTI Tecnologia — painel.js
   Painel de contatos: login e consulta. Quem pode ler é decidido no banco
   (supabase/painel.sql); esconder a tela aqui não protege nada sozinho. */

(function () {
  'use strict';

  const POR_PAGINA = 50;
  const ORIGENS = { orcamento_rapido: 'Orçamento Rápido', formulario_site: 'Formulário de contato' };
  const $ = function (id) { return document.getElementById(id); };
  const dataBr = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo',
  });

  /* storageKey própria: com a padrão, os formulários do site passariam a enviar
     como usuário logado, que não tem permissão de inserir contatos */
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { storageKey: 'primetitec_painel', detectSessionInUrl: false },
  });

  let aba = 'novos';
  let ultimaData = null;
  let pedido = 0; /* descarta respostas de uma consulta que já foi trocada */

  iniciar();

  async function iniciar() {
    $('formLogin').addEventListener('submit', entrar);
    $('sair').addEventListener('click', sair);
    $('atualizar').addEventListener('click', function () { carregar(true); });
    $('mais').addEventListener('click', function () { carregar(false); });
    $('formBusca').addEventListener('submit', function (e) { e.preventDefault(); carregar(true); });

    let espera;
    $('busca').addEventListener('input', function () {
      clearTimeout(espera);
      espera = setTimeout(function () { carregar(true); }, 350);
    });

    document.querySelectorAll('[data-aba]').forEach(function (botao) {
      botao.addEventListener('click', function () {
        aba = botao.dataset.aba;
        document.querySelectorAll('[data-aba]').forEach(function (b) {
          b.setAttribute('aria-pressed', String(b === botao));
        });
        carregar(true);
      });
    });

    /* sessão expirada ou encerrada em outra aba */
    db.auth.onAuthStateChange(function (evento) {
      if (evento === 'SIGNED_OUT') mostrarLogin();
    });

    const { data } = await db.auth.getSession();
    if (data.session) await abrirPainel(); else mostrarLogin();
  }

  /* ---- login ---- */
  async function entrar(e) {
    e.preventDefault();
    const botao = e.target.querySelector('button');
    const email = $('email').value.trim();
    const senha = $('senha').value;
    if (!email || !senha) { aviso('avisoLogin', 'Preencha o e-mail e a senha.', 'error'); return; }

    botao.disabled = true;
    botao.textContent = 'Entrando...';
    aviso('avisoLogin', '');
    try {
      const { error } = await db.auth.signInWithPassword({ email: email, password: senha });
      if (error) aviso('avisoLogin', textoDoErroDeLogin(error), 'error');
      else await abrirPainel();
    } finally {
      botao.disabled = false;
      botao.textContent = 'Entrar';
    }
  }

  function textoDoErroDeLogin(error) {
    if (error.code === 'invalid_credentials') return 'E-mail ou senha incorretos.';
    if (error.code === 'email_not_confirmed') return 'Esta conta ainda não foi confirmada no Supabase.';
    if (error.status === 429) return 'Muitas tentativas. Aguarde alguns minutos e tente de novo.';
    return 'Não foi possível entrar agora. Confira a internet e tente de novo.';
  }

  async function abrirPainel() {
    const { data: liberado, error } = await db.rpc('painel_liberado');
    if (error || !liberado) {
      const falta = error && error.code === 'PGRST202';
      /* falha de rede: mantém a sessão para tentar de novo ao recarregar */
      if (!error || falta) await db.auth.signOut({ scope: 'local' });
      mostrarLogin();
      aviso('avisoLogin', !error ? 'Esta conta não tem acesso ao painel.'
        : falta ? 'O painel ainda não foi ativado no banco. Rode o arquivo painel.sql no Supabase.'
        : 'Não foi possível abrir o painel agora. Recarregue a página e tente de novo.', 'error');
      return;
    }
    $('formLogin').reset();
    aviso('avisoLogin', '');
    $('telaLogin').hidden = true;
    $('telaPainel').hidden = false;
    $('sair').hidden = false;
    await carregar(true);
  }

  function mostrarLogin() {
    pedido++;
    $('lista').replaceChildren();
    $('totalNovos').textContent = '';
    $('busca').value = '';
    $('mais').hidden = true;
    $('telaPainel').hidden = true;
    $('sair').hidden = true;
    $('telaLogin').hidden = false;
  }

  async function sair() {
    await db.auth.signOut({ scope: 'local' });
    mostrarLogin();
    $('email').focus();
  }

  /* ---- consulta ---- */
  async function carregar(doInicio) {
    const meu = ++pedido;
    const daNewsletter = aba === 'newsletter';
    const digitado = $('busca').value.trim();
    /* estes caracteres têm significado no filtro da API, mesmo entre aspas */
    const termo = digitado.replace(/[\\"%*_]/g, ' ').trim();

    if (doInicio) {
      ultimaData = null;
      aviso('avisoPainel', 'Carregando...');
    }
    $('mais').disabled = true;

    let consulta = db.from(daNewsletter ? 'newsletter' : 'leads')
      .select(daNewsletter ? 'id,email,created_at' : 'id,nome,email,telefone,servico,mensagem,origem,lido,created_at')
      .order('created_at', { ascending: false })
      .limit(POR_PAGINA);
    if (daNewsletter) consulta = consulta.eq('ativo', true);
    if (aba === 'novos') consulta = consulta.not('lido', 'is', true);
    if (ultimaData) consulta = consulta.lt('created_at', ultimaData);
    if (termo) {
      const campos = daNewsletter ? ['email'] : ['nome', 'email', 'telefone', 'servico', 'mensagem'];
      consulta = consulta.or(campos.map(function (c) { return c + '.ilike."*' + termo + '*"'; }).join(','));
    }

    const { data, error } = await consulta;
    if (meu !== pedido) return;
    $('mais').disabled = false;

    if (error) {
      console.error('[PrimeTI] Erro ao consultar:', error);
      aviso('avisoPainel', 'Não foi possível carregar. Toque em Atualizar para tentar de novo.', 'error');
      return;
    }

    if (doInicio) $('lista').replaceChildren();
    data.forEach(function (item) {
      $('lista').append(daNewsletter ? montarInscrito(item) : montarContato(item));
    });
    if (data.length) ultimaData = data[data.length - 1].created_at;
    $('mais').hidden = data.length < POR_PAGINA;
    aviso('avisoPainel', $('lista').children.length ? '' : textoVazio(digitado));
    contarNovos();
  }

  function textoVazio(termo) {
    if (termo) return 'Nada encontrado para "' + termo + '".';
    if (aba === 'novos') return 'Nenhum contato novo. Os já lidos estão em Todos.';
    if (aba === 'todos') return 'Ainda não chegou nenhum contato pelo site.';
    return 'Ainda não há inscritos na newsletter.';
  }

  async function contarNovos() {
    const { count, error } = await db.from('leads')
      .select('id', { count: 'exact', head: true }).not('lido', 'is', true);
    if (!error && !$('telaPainel').hidden) $('totalNovos').textContent = '(' + count + ')';
  }

  /* ---- montagem: sempre textContent, porque os textos vêm de visitantes ---- */
  function el(tag, classe, texto) {
    const no = document.createElement(tag);
    if (classe) no.className = classe;
    if (texto != null) no.textContent = texto;
    return no;
  }

  function quando(iso) {
    const no = el('time', '', dataBr.format(new Date(iso)));
    no.dateTime = iso;
    return no;
  }

  function link(texto, href) {
    const a = el('a', '', texto);
    a.href = href;
    if (href.startsWith('https:')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    return a;
  }

  function montarContato(c) {
    const li = el('li');
    const cabeca = el('div', 'contato-cabeca');
    const nome = el('h2', '', c.nome);
    const selo = el('span', 'contato-novo', 'Novo');
    nome.append(selo);
    cabeca.append(nome, quando(c.created_at));

    const origem = ORIGENS[c.origem] || c.origem;
    const texto = (c.mensagem || '').trim();
    li.append(
      cabeca,
      el('p', 'contato-origem', [c.servico, origem].filter(Boolean).join(' · ')),
      el('p', 'contato-texto' + (texto ? '' : ' vazio'), texto || 'Não escreveu mensagem.')
    );

    const dados = el('div', 'contato-dados');
    if (c.telefone) dados.append(link(c.telefone, 'tel:' + c.telefone.replace(/[^\d+]/g, '')));
    if (c.email) dados.append(link(c.email, 'mailto:' + encodeURIComponent(c.email).replace('%40', '@')));
    li.append(dados);

    const acoes = el('div', 'contato-acoes');
    const whats = numeroWhatsApp(c.telefone);
    if (whats) acoes.append(link('Responder no WhatsApp', 'https://wa.me/' + whats));
    const marcar = el('button', 'painel-botao');
    marcar.type = 'button';
    acoes.append(marcar);
    li.append(acoes);

    function pintar() {
      selo.hidden = !!c.lido;
      marcar.textContent = c.lido ? 'Marcar como não lido' : 'Marcar como lido';
    }
    pintar();

    /* o contato continua na tela depois de marcado, para dar para desfazer */
    marcar.addEventListener('click', async function () {
      marcar.disabled = true;
      const { data, error } = await db.from('leads').update({ lido: !c.lido }).eq('id', c.id).select('lido');
      marcar.disabled = false;
      if (error || !data.length) {
        marcar.textContent = 'Não salvou. Tentar de novo';
        return;
      }
      c.lido = data[0].lido;
      pintar();
      contarNovos();
    });
    return li;
  }

  function montarInscrito(i) {
    const li = el('li', 'inscrito');
    li.append(el('span', '', i.email), quando(i.created_at));
    return li;
  }

  /* mesma regra do aviso por e-mail: número brasileiro com DDD recebe o 55 */
  function numeroWhatsApp(telefone) {
    const bruto = (telefone || '').trim();
    let n = bruto.replace(/\D/g, '').replace(/^0+/, '');
    if ((n.length === 10 || n.length === 11) && !bruto.startsWith('+')) n = '55' + n;
    return n.length >= 10 && n.length <= 15 ? n : null;
  }

  function aviso(id, texto, tipo) {
    $(id).className = 'form-status' + (tipo ? ' ' + tipo : '');
    $(id).textContent = texto;
  }
})();
