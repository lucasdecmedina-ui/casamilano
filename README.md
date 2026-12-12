# Casa Milano

Painel de cadastro, fichas de consulta por QR Code e impressão de lotes em A4. As 100 etiquetas estão reservadas de MIL-001 a MIL-100. Em **Cadastrar novo**, informe o nome da peça e digite o código da etiqueta ou cole o link do QR. Tipo de móvel, fabricante, modelo, medidas, código do preço e observações são opcionais. A ficha aceita uma foto principal, três fotos adicionais e uma foto por cor.

## Demonstração

Rode **node preview.mjs** e abra http://127.0.0.1:4173. O catálogo começa vazio e salva as fichas de teste no navegador. Use **Etiquetas** para gerar de um a cem QRs. Clique num QR da folha para abrir a ficha em outra aba do mesmo navegador. A demonstração não compartilha cadastros entre aparelhos.

**Ver sofá** e **Ver mesa** abrem duas fichas de demonstração com a troca interativa de acabamento. Esses exemplos não ocupam etiquetas.

## Conectar ao Supabase

1. Crie um projeto e execute [supabase/schema.sql](supabase/schema.sql) no SQL Editor.
2. Em **Authentication → Users**, crie a conta de edição com e-mail e senha. Conceda permissão a essa conta com a consulta abaixo, substituindo EMAIL_DO_EDITOR.

       update auth.users
       set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
         || '{"milano_editor": true}'::jsonb
       where email = 'EMAIL_DO_EDITOR';

3. Em [dist/config.js](dist/config.js), preencha **supabaseUrl** e **supabasePublishableKey** com a URL e a chave pública do projeto. Mantenha as chaves secretas e senhas fora desse arquivo. Os cadastros da demonstração ficam no navegador. A operação começa com o banco vazio.
4. Publique a pasta **dist**. Para abrir fichas sem conta, o endereço hospedado precisa permitir visitantes sem autenticação. Use o endereço definitivo e teste pelo celular antes de imprimir o lote. Se precisar gerar os QRs de outro endereço, configure **catalogUrl** com a URL definitiva.

O QR abre uma ficha de consulta pelo número da etiqueta e expõe os dados cadastrados, incluindo o preço no formato de código. A consulta não exige conta na aplicação. O cadastro exige acesso de edição.
