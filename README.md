# 🚀 LaserFlow API

API REST do LaserFlow, destinada ao suporte dos fluxos de autenticação, administração de usuários, cadastro de pacientes e acompanhamento de sessões.

## Visão geral

Esta API foi estruturada para atender ao backend da aplicação LaserFlow com foco em estabilidade operacional, clareza contratual e compatibilidade com consumidores HTTP desacoplados.

## Tecnologias utilizadas

- Node.js
- Express
- JWT
- Swagger UI
- Mocha
- Chai
- Supertest

## Autenticação e autorização

A API adota autenticação baseada em token JWT para proteção dos endpoints restritos.

Fluxo de autenticação:

- A autenticação é realizada por meio do endpoint `POST /api/auth/login`
- A resposta de autenticação retorna `accessToken`, `tokenType`, `expiresIn` e os dados do usuário autenticado
- O acesso aos endpoints protegidos exige o envio do header `Authorization: Bearer <token>`
- O endpoint `GET /api/auth/me` permite consultar os dados do usuário autenticado a partir do token informado

Perfis de acesso suportados:

- `administrador`
- `medico`
- `secretaria`

## Instalação

Para instalar as dependências do projeto, execute:

```bash
npm install
```

## Execução da aplicação

### Ambiente de desenvolvimento

```bash
npm run dev
```

### Ambiente de execução padrão

```bash
npm start
```

Na ausência de configuração explícita, a API é iniciada na porta `8080`.

## Variáveis de ambiente

O projeto aceita configuração por meio de arquivo `.env`.

Exemplo:

```env
PORT=8080
```

Diretrizes de configuração:

- A ausência do arquivo `.env` não impede a execução da aplicação
- Na ausência da variável `PORT`, a API utiliza a porta `8080`
- O arquivo `.env.example` deve ser utilizado como referência de configuração

## Execução dos testes

Execução padrão da suite automatizada:

```bash
npm test
```

Execução com exibição detalhada no terminal:

```bash
npm run test:api:spec
```

Execução com geração de relatório HTML:

```bash
npm run test:api
```

## Documentação Swagger

Com a API em execução, a documentação pode ser acessada pelos endereços:

- `http://localhost:8080/docs`
- `http://localhost:8080/docs.json`

## Endpoints principais

### Autenticação

- `POST /api/auth/login`: autentica um usuário
- `GET /api/auth/me`: retorna os dados do usuário autenticado

### Usuários

- `POST /api/users`: cadastra um novo usuário
- `GET /api/users`: lista os usuários cadastrados

### Pacientes

- `POST /api/patients`: cadastra uma nova paciente
- `GET /api/patients`: lista pacientes com suporte a filtros e paginação
- `GET /api/patients/:patientId`: retorna os detalhes de uma paciente
- `POST /api/patients/:patientId/desistance`: registra a desistência de uma paciente
- `GET /api/patients/:patientId/sessions`: retorna o histórico de sessões da paciente

### Sessões

- `GET /api/sessions/:sessionId`: retorna os detalhes de uma sessão
- `PATCH /api/sessions/:sessionId/status`: atualiza o status operacional da sessão

## Regras de negócio

- Os usuários podem possuir perfil `administrador`, `medico` ou `secretaria`
- Apenas usuários autenticados podem acessar endpoints protegidos
- O controle de permissão é aplicado de acordo com o perfil do usuário autenticado
- Toda paciente cadastrada inicia com status `indicada`
- O cadastro de uma paciente gera automaticamente 3 sessões vinculadas
- As sessões criadas inicialmente assumem o status `pendente_agendamento`
- Os status operacionais das sessões seguem regras controladas de transição
- Os status `pre_agendada`, `confirmada` e `concluida` exigem data informada
- O status da paciente evolui automaticamente conforme a conclusão das sessões
- Ao registrar desistência, sessões não concluídas são canceladas automaticamente

## Estrutura principal do projeto

- `src/app.js`: configuração da aplicação e definição das rotas
- `src/server.js`: inicialização do servidor HTTP
- `src/data/store.js`: armazenamento em memória e regras de suporte
- `test/`: testes automatizados da API
- `docs/`: arquivos de documentação Swagger

## Observações importantes

- Os contratos da API devem ser preservados para manter compatibilidade total com o frontend desacoplado
- Os arquivos da pasta `docs/` não devem ser alterados manualmente neste fluxo de manutenção

## 🚧 Status do Projeto

Em desenvolvimento
