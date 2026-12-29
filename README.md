# GL Finanças

Sistema de controle financeiro pessoal: contas, cartões e faturas, parcelas, contas fixas, vencimentos, limites por
categoria, relatórios e importação de extrato. Funciona no computador e no celular.

O sistema vem **vazio**: só uma conta "Carteira" com saldo zero e uma lista de categorias comuns, que você pode mudar.

## 1. Testar no seu computador

Precisa do [Node.js](https://nodejs.org) (versão 22 ou mais nova).

1. Aqui no GitHub: **Code → Download ZIP** e abra a pasta (ou use `git clone`).
2. No terminal, dentro da pasta:

```bash
npm install
```

```bash
npm run dev
```

3. Abra <http://localhost:3000>.

Assim os dados ficam **só naquele navegador**. Se limpar os dados do navegador, eles somem. Para usar no celular e
não perder nada, faça a parte 2.

## 2. Guardar na nuvem e usar no celular

### Supabase (onde os dados ficam)

1. Crie uma conta e um projeto em [supabase.com](https://supabase.com).
2. Em **SQL Editor**, cole tudo de [`supabase/1-instalar.sql`](supabase/1-instalar.sql) e clique em **Run**.
3. Em **Authentication → Users → Add user → Create new user**, crie seu login (e o de quem for usar com você).
4. No **SQL Editor**, rode [`supabase/2-ligar-usuarios.sql`](supabase/2-ligar-usuarios.sql). Tem que aparecer uma linha por pessoa.
5. Em **Authentication → Sign In / Providers**, desligue o cadastro de novos usuários, para ninguém mais criar conta.

Todos os usuários ligados veem e mexem nos **mesmos** dados.

### Vercel (o site)

1. Coloque o código num repositório seu no GitHub (pode ser privado).
2. Em [vercel.com](https://vercel.com), **Add New → Project** e escolha o repositório.
3. Em **Environment Variables**, preencha:

| Variável | De onde vem |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase, endereço do projeto |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase → API Keys, chave pública |
| `SUPABASE_SECRET_KEY` | Supabase → API Keys, chave secreta. **Nunca publique** |
| `CRON_SECRET` | invente uma senha longa |
| `WEBHOOK_SEGREDO` | invente outra senha longa |

4. Clique em **Deploy** e entre com o login que você criou.
5. No Supabase, em **Authentication → URL Configuration**, coloque o endereço do site em **Site URL** e
   `https://seu-site/entrar` em **Redirect URLs** (é o que faz o "Esqueci minha senha" funcionar).
6. No celular, abra o site e escolha **Adicionar à Tela de Início**.

Para usar a nuvem também no computador, copie `.env.example` para `.env.local` e preencha com os mesmos valores.

## 3. Opcionais

O sistema funciona sem nada disto. Cada item usa as variáveis do [`.env.example`](.env.example).

- **Importar extrato:** já funciona com a nuvem ligada. Aceita OFX de qualquer banco e o PDF do app do Sicoob.
- **Notificação no celular:** gere as chaves com `npx web-push generate-vapid-keys`. Para o lembrete de contas a vencer,
  rode também [`supabase/3-lembretes-opcional.sql`](supabase/3-lembretes-opcional.sql).
- **Extrato automático do banco:** conta na [Pluggy](https://pluggy.ai).
- **Robô no WhatsApp:** conexão no Zapbot, ou em outro serviço com as mesmas rotas do Z-API (`ZAPBOT_API_URL`).

## Bom saber

- Gasto que alguém vai te devolver: use a tag **Reembolso** na despesa e a categoria **Reembolso** na entrada. Assim
  ele não consome os limites do mês.
- Backup: **Configurações → Dados e backup**.
- Nome do app: procure por "GL Finanças" no código. O logo fica em `src/components/Shell.tsx` e os ícones em `src/app`.

Para conferir o código: `npm test`, `npm run lint` e `npm run build`.
