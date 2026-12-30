/**
 * RM PrimeTI Tecnologia — Configuração Supabase
 *
 * COMO CONFIGURAR:
 * 1. Acesse https://supabase.com e crie um projeto gratuito
 * 2. Em Settings > API, copie "Project URL" e a chave "publishable" (ou "anon public")
 * 3. Substitua os valores abaixo
 * 4. Execute o arquivo supabase/schema.sql no SQL Editor do Supabase
 *
 * A chave "publishable" (ou "anon") é segura para expor no front-end
 * (protegida por Row Level Security no Supabase)
 */

const SUPABASE_URL      = 'https://xhnhhgijftdckpdxoyti.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_mWc4copQxNx6vz16iLD6kA_8ST9gwTg';

/**
 * EmailJS — e-mail de confirmação da newsletter
 *
 * Como configurar (5 minutos, grátis):
 * 1. Crie conta em https://www.emailjs.com
 * 2. "Email Services" → "Add New Service" → Gmail → conecte comercial@primetitec.com.br
 *    Anote o Service ID gerado (ex: service_abc123)
 * 3. "Email Templates" → "Create New Template"
 *    Preencha os campos:
 *      To Email  → {{to_email}}
 *      Subject   → Confirmação de inscrição — RM PrimeTI Tecnologia
 *      Content   → (use o HTML do arquivo emailjs_template.html deste projeto)
 *    Anote o Template ID gerado (ex: template_xyz789)
 * 4. "Account" → "General" → copie a Public Key
 * 5. Substitua os três valores abaixo e faça git push
 */
const EMAILJS_PUBLIC_KEY  = 'SUA_PUBLIC_KEY';    // Account → General → Public Key
const EMAILJS_SERVICE_ID  = 'SUA_SERVICE_ID';    // Email Services → Service ID
const EMAILJS_TEMPLATE_ID = 'SUA_TEMPLATE_ID';   // Email Templates → Template ID
