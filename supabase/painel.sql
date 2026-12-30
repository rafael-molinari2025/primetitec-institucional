-- ============================================================
-- PAINEL DE CONTATOS (www.primetitec.com.br/painel)
-- Libera a leitura dos contatos somente para a conta indicada abaixo.
-- Antes: crie a conta em Authentication > Users > Add user > Create new user,
-- com "Auto Confirm User" marcado. A senha é definida lá, nunca neste arquivo.
-- Pode ser executado mais de uma vez. Não apaga nenhum contato.
-- ============================================================
BEGIN;

-- Lista de quem pode abrir o painel. Fica fora do schema "public",
-- por isso o site não consegue ler nem alterar.
CREATE SCHEMA IF NOT EXISTS privado;
REVOKE ALL ON SCHEMA privado FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS privado.painel_acesso (
  user_id    UUID        PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);
ALTER TABLE privado.painel_acesso ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON privado.painel_acesso FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.painel_liberado()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (SELECT 1 FROM privado.painel_acesso WHERE user_id = auth.uid());
$$;
REVOKE ALL ON FUNCTION public.painel_liberado() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.painel_liberado() TO authenticated;

-- Estar logado não basta: qualquer pessoa pode criar conta pela API do Supabase.
DROP POLICY IF EXISTS "auth_all_leads"         ON public.leads;
DROP POLICY IF EXISTS "auth_all_newsletter"    ON public.newsletter;
DROP POLICY IF EXISTS "auth_all_page_views"    ON public.page_views;
DROP POLICY IF EXISTS "painel_le_leads"        ON public.leads;
DROP POLICY IF EXISTS "painel_marca_leads"     ON public.leads;
DROP POLICY IF EXISTS "painel_le_newsletter"   ON public.newsletter;

CREATE POLICY "painel_le_leads"
  ON public.leads FOR SELECT TO authenticated
  USING ((SELECT public.painel_liberado()));

CREATE POLICY "painel_marca_leads"
  ON public.leads FOR UPDATE TO authenticated
  USING ((SELECT public.painel_liberado()))
  WITH CHECK ((SELECT public.painel_liberado()));

CREATE POLICY "painel_le_newsletter"
  ON public.newsletter FOR SELECT TO authenticated
  USING ((SELECT public.painel_liberado()));

-- O painel só consulta e marca como lido: não edita textos nem apaga contatos.
REVOKE ALL ON public.leads, public.newsletter, public.page_views FROM authenticated;
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT ON public.leads, public.newsletter TO authenticated;
GRANT UPDATE (lido) ON public.leads TO authenticated;

-- Conta que terá acesso. Se usou outro e-mail ao criar a conta, troque aqui.
DO $$
DECLARE
  email_do_painel TEXT := 'comercial@primetitec.com.br';
  conta UUID;
BEGIN
  SELECT id INTO conta FROM auth.users
  WHERE lower(email) = lower(btrim(email_do_painel)) AND email_confirmed_at IS NOT NULL;

  IF conta IS NULL THEN
    RAISE EXCEPTION 'Não há conta confirmada com o e-mail %. Crie em Authentication > Users e rode de novo.', email_do_painel;
  END IF;

  INSERT INTO privado.painel_acesso (user_id) VALUES (conta) ON CONFLICT DO NOTHING;
END $$;

COMMIT;

-- Resultado esperado: o seu e-mail, e nenhum outro
SELECT u.email AS acesso_ao_painel
FROM privado.painel_acesso p JOIN auth.users u ON u.id = p.user_id;
