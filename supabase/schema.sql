-- ============================================================
-- RM PrimeTI Tecnologia — Supabase Schema (idempotente)
-- Pode ser executado múltiplas vezes sem erros.
-- Como usar: SQL Editor do Supabase → cole tudo → Run
-- ============================================================

-- ============================================================
-- TABELAS
-- ============================================================

CREATE TABLE IF NOT EXISTS leads (
  id         UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  nome       TEXT        NOT NULL,
  email      TEXT,
  telefone   TEXT,
  servico    TEXT,
  mensagem   TEXT,
  origem     TEXT        DEFAULT 'formulario_site',
  lido       BOOLEAN     DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- O orçamento rápido pede só WhatsApp, então o e-mail é opcional
-- (necessário para bancos criados antes desta mudança)
ALTER TABLE leads ALTER COLUMN email DROP NOT NULL;

CREATE TABLE IF NOT EXISTS newsletter (
  id         UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  email      TEXT        UNIQUE NOT NULL,
  ativo      BOOLEAN     DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS page_views (
  id         UUID        DEFAULT gen_random_uuid() PRIMARY KEY,
  pagina     TEXT        NOT NULL DEFAULT '/',
  referrer   TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- ROW LEVEL SECURITY
-- ============================================================

ALTER TABLE leads      ENABLE ROW LEVEL SECURITY;
ALTER TABLE newsletter ENABLE ROW LEVEL SECURITY;
ALTER TABLE page_views ENABLE ROW LEVEL SECURITY;

-- Remove políticas antigas (para reexecução segura)
DROP POLICY IF EXISTS "anon_insert_leads"       ON leads;
DROP POLICY IF EXISTS "anon_insert_newsletter"  ON newsletter;
DROP POLICY IF EXISTS "anon_insert_page_views"  ON page_views;
DROP POLICY IF EXISTS "auth_all_leads"          ON leads;
DROP POLICY IF EXISTS "auth_all_newsletter"     ON newsletter;
DROP POLICY IF EXISTS "auth_all_page_views"     ON page_views;

-- Visitantes anônimos: somente INSERT
CREATE POLICY "anon_insert_leads"
  ON leads FOR INSERT TO anon WITH CHECK (true);

CREATE POLICY "anon_insert_newsletter"
  ON newsletter FOR INSERT TO anon WITH CHECK (true);

CREATE POLICY "anon_insert_page_views"
  ON page_views FOR INSERT TO anon WITH CHECK (true);

-- Projetos novos do Supabase podem não dar esta permissão por padrão
GRANT INSERT ON leads, newsletter, page_views TO anon;

-- Usuários autenticados (admin): acesso total
CREATE POLICY "auth_all_leads"
  ON leads FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_newsletter"
  ON newsletter FOR ALL TO authenticated USING (true) WITH CHECK (true);

CREATE POLICY "auth_all_page_views"
  ON page_views FOR ALL TO authenticated USING (true) WITH CHECK (true);

-- ============================================================
-- ÍNDICES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_leads_email      ON leads(email);
CREATE INDEX IF NOT EXISTS idx_leads_created    ON leads(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_leads_lido       ON leads(lido);
CREATE INDEX IF NOT EXISTS idx_newsletter_email ON newsletter(email);
CREATE INDEX IF NOT EXISTS idx_pv_created       ON page_views(created_at DESC);

-- ============================================================
-- VIEWS ÚTEIS
-- ============================================================

CREATE OR REPLACE VIEW v_leads_novos WITH (security_invoker = true) AS
  SELECT id, nome, email, telefone, servico, mensagem, origem, created_at
  FROM   leads
  WHERE  lido = FALSE
  ORDER  BY created_at DESC;

CREATE OR REPLACE VIEW v_visitas_por_dia WITH (security_invoker = true) AS
  SELECT DATE(created_at) AS dia,
         COUNT(*)          AS total
  FROM   page_views
  GROUP  BY DATE(created_at)
  ORDER  BY dia DESC;

CREATE OR REPLACE VIEW v_newsletter_ativos WITH (security_invoker = true) AS
  SELECT COUNT(*) AS total
  FROM   newsletter
  WHERE  ativo = TRUE;

-- Sem security_invoker, a visão ignora o RLS das tabelas e qualquer visitante,
-- com a chave pública do site, conseguiria ler os leads.
REVOKE ALL ON v_leads_novos, v_visitas_por_dia, v_newsletter_ativos FROM anon;

-- ============================================================
-- AVISO POR E-MAIL A CADA NOVO LEAD (Resend)
-- Antes: guarde a chave da Resend em Integrations > Vault, com o nome
-- resend_api_key. Nunca escreva a chave neste arquivo.
-- Sem domínio verificado, a Resend só entrega no e-mail dono da conta,
-- por isso a conta precisa ser criada com comercial@primetitec.com.br.
-- ============================================================

CREATE EXTENSION IF NOT EXISTS pg_net WITH SCHEMA extensions;

CREATE OR REPLACE FUNCTION public.avisar_novo_lead()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  chave    TEXT;
  digitos  TEXT;
  origem   TEXT;
  assunto  TEXT;
  corpo    TEXT := '';
  whats    TEXT := '';
  campo    RECORD;
  pedido   JSONB;
BEGIN
  SELECT decrypted_secret INTO chave
  FROM vault.decrypted_secrets WHERE name = 'resend_api_key';

  IF chave IS NULL THEN
    RAISE WARNING 'Aviso de lead não enviado: resend_api_key não está no Vault';
    RETURN NEW;
  END IF;

  origem := CASE NEW.origem
    WHEN 'orcamento_rapido' THEN 'Orçamento Rápido'
    WHEN 'formulario_site'  THEN 'Formulário de contato'
    ELSE NEW.origem END;

  -- Os textos vêm de visitantes: escapar antes de colocar no HTML
  FOR campo IN
    SELECT rotulo,
           replace(replace(replace(replace(left(valor, 20000),
             '&', '&amp;'), '<', '&lt;'), '>', '&gt;'), '"', '&quot;') AS valor
    FROM (VALUES
      (1, 'Nome',        NEW.nome),
      (2, 'WhatsApp',    NEW.telefone),
      (3, 'E-mail',      NEW.email),
      (4, 'Serviço',     NEW.servico),
      (5, 'Solicitação', NEW.mensagem),
      (6, 'Origem',      origem),
      (7, 'Recebido em', to_char(NEW.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI'))
    ) AS c(ordem, rotulo, valor)
    WHERE btrim(coalesce(valor, '')) <> ''
    ORDER BY ordem
  LOOP
    corpo := corpo || '<p style="margin:0 0 14px"><strong>' || campo.rotulo
      || '</strong><br><span style="white-space:pre-wrap">'
      || replace(campo.valor, E'\n', '<br>') || '</span></p>';
  END LOOP;

  -- Link do WhatsApp: número brasileiro com DDD recebe o 55
  digitos := ltrim(regexp_replace(coalesce(NEW.telefone, ''), '\D', '', 'g'), '0');
  IF length(digitos) IN (10, 11) AND btrim(NEW.telefone) NOT LIKE '+%' THEN
    digitos := '55' || digitos;
  END IF;
  IF length(digitos) BETWEEN 10 AND 15 THEN
    whats := '<p style="margin:20px 0"><a href="https://wa.me/' || digitos
      || '" style="background:#176b45;color:#ffffff;padding:12px 18px;border-radius:6px;'
      || 'text-decoration:none;font-weight:bold">Responder no WhatsApp</a></p>';
  END IF;

  assunto := 'Novo contato do site: '
    || left(btrim(regexp_replace(NEW.nome, '\s+', ' ', 'g')), 80)
    || coalesce(' - ' || left(nullif(btrim(regexp_replace(NEW.servico, '\s+', ' ', 'g')), ''), 80), '');

  pedido := jsonb_build_object(
    'from',    'Site PrimeTI <onboarding@resend.dev>',
    'to',      jsonb_build_array('comercial@primetitec.com.br'),
    'subject', assunto,
    'html',    '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#1f2937">'
               || corpo || whats || '</div>'
  );

  -- Um reply_to inválido faria a Resend recusar o aviso inteiro
  IF NEW.email ~ '^[A-Za-z0-9_%+-]+(\.[A-Za-z0-9_%+-]+)*@([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$' THEN
    pedido := pedido || jsonb_build_object('reply_to', NEW.email);
  END IF;

  PERFORM net.http_post(
    url                  := 'https://api.resend.com/emails',
    body                 := pedido,
    headers              := jsonb_build_object(
                              'Content-Type',    'application/json',
                              'Authorization',   'Bearer ' || btrim(chave, E' \t\r\n'),
                              'Idempotency-Key', 'lead-' || NEW.id),
    timeout_milliseconds := 10000
  );
  RETURN NEW;

EXCEPTION WHEN OTHERS THEN
  -- Falha no aviso nunca pode impedir o contato de ser salvo
  RAISE WARNING 'Aviso de lead não enviado: %', SQLERRM;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.avisar_novo_lead() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_avisar_novo_lead ON public.leads;
CREATE TRIGGER trg_avisar_novo_lead
  AFTER INSERT ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.avisar_novo_lead();
