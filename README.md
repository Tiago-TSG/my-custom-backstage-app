# My Custom Backstage App — Laboratório de Platform Engineering

Portal Interno de Desenvolvedores (IDP) construído com [Backstage](https://backstage.io) (`v1.57.0`) no laboratório de **Platform Engineering (PUC Minas)**. O projeto reúne, em um único repositório, a evolução completa de um portal corporativo:

- **Software Catalog** (entidades locais, grupos, APIs, recursos e repositórios remotos no GitHub)
- **Software Templates (Scaffolder)** para criação automatizada de microsserviços Python (FastAPI)
- **TechDocs** integrado com MkDocs e busca indexada
- **Observabilidade Kubernetes** conectada a um cluster Minikube local com RBAC somente leitura
- **Plugins customizados** de frontend e backend (`status-ambientes`) usando o *New Frontend System* e o *New Backend System*
- **Servidor MCP (Model Context Protocol)** via `@backstage/plugin-mcp-actions-backend` integrado ao **Antigravity** para consulta e operação assistida por agentes de IA

---

## Sumário

- [Pré-requisitos](#pré-requisitos)
- [Variáveis de ambiente e segurança](#variáveis-de-ambiente-e-segurança)
- [Passo a passo detalhado do laboratório](#passo-a-passo-detalhado-do-laboratório)
  - [1. Instalação e personalização inicial do Backstage](#1-instalação-e-personalização-inicial-do-backstage)
  - [2. Modelagem e registro do Software Catalog](#2-modelagem-e-registro-do-software-catalog)
  - [3. Criação e registro do Software Template (`python-microservice`)](#3-criação-e-registro-do-software-template-python-microservice)
  - [4. Publicação de documentação com TechDocs](#4-publicação-de-documentação-com-techdocs)
  - [5. Integração com Kubernetes (Minikube)](#5-integração-com-kubernetes-minikube)
  - [6. Desenvolvimento de plugins customizados (`status-ambientes`)](#6-desenvolvimento-de-plugins-customizados-status-ambientes)
  - [7. Exposição de ferramentas via MCP (`mcp-actions-backend`)](#7-exposição-de-ferramentas-via-mcp-mcp-actions-backend)
  - [8. Conexão do Antigravity ao MCP do projeto](#8-conexão-do-antigravity-ao-mcp-do-projeto)
  - [9. Cenários executados com o agente via MCP](#9-cenários-executados-com-o-agente-via-mcp)
- [Arquivo `app-config.local.yaml` consolidado](#arquivo-app-configlocalyaml-consolidado)
- [Troubleshooting](#troubleshooting)
- [Comandos úteis](#comandos-úteis)
- [Estrutura do repositório](#estrutura-do-repositório)

---

## Pré-requisitos

| Ferramenta | Versão / Observação | Utilizada em |
| :--- | :--- | :--- |
| **Node.js** | `^24.15.0` ou `^26.13.0` (definido em `package.json`) | Backstage frontend e backend |
| **Yarn** | `4.13.0` (gerenciado via `.yarn/` / Corepack) | Instalação, build e execução |
| **Docker** | Daemon em execução | Geração local de TechDocs (`runIn: docker`) e driver do Minikube |
| **Minikube** e **kubectl** | Driver Docker recomendado | Laboratório de Kubernetes |
| **OpenSSL** | Qualquer versão recente | Geração do token estático `MCP_TOKEN` |
| **GitHub PAT** | Personal Access Token com permissão `repo` | Leitura de repositórios privados e ação `publish:github` do Scaffolder |
| **Antigravity** | Extensão no VS Code ou App Desktop | Consumo das ferramentas MCP |

---

## Variáveis de ambiente e segurança

Todas as variáveis abaixo precisam estar exportadas **no mesmo terminal** onde você executará `yarn start`:

| Variável | Como obter / gerar | Onde é usada |
| :--- | :--- | :--- |
| `GITHUB_TOKEN` | Personal Access Token do GitHub (escopo `repo`) | `app-config.yaml` (`integrations.github`) |
| `MCP_TOKEN` | `export "MCP_TOKEN=$(openssl rand -hex 24)"` | `app-config.local.yaml` (`backend.auth.externalAccess`) e `.agents/plugins/backstage/mcp_config.json` |
| `K8S_URL` | Extraída do `kubectl` após subir o Minikube (etapa 5) | `app-config.local.yaml` (`kubernetes.clusterLocatorMethods`) |
| `K8S_SA_TOKEN` | Gerada com `kubectl create token` (válida por 24h, etapa 5) | `app-config.local.yaml` (`kubernetes.clusterLocatorMethods`) |

Defina as variáveis iniciais antes de avançar para a etapa do Kubernetes:

```bash
export GITHUB_TOKEN="<SEU_GITHUB_PAT>"
export "MCP_TOKEN=$(openssl rand -hex 24)"
```

Você pode consultar o valor gerado em `MCP_TOKEN` com `echo "$MCP_TOKEN"` para reutilizá-lo na configuração do Antigravity (etapa 8).

> **Segurança:** nunca faça commit de tokens reais. Os arquivos `*.local.yaml` e o diretório `.agents/` já estão protegidos no `.gitignore`.

---

## Passo a passo detalhado do laboratório

### 1. Instalação e personalização inicial do Backstage

1. Instale as dependências do monorepo (`packages/*` e `plugins/*`):

   ```bash
   yarn install
   ```

2. As principais configurações base estão em `app-config.yaml`:
   - **Identidade do portal:** `app.title: My Custom Backstage App` e `organization.name: TSG Tech Solutions`.
   - **Página inicial:** o catálogo é montado na raiz (`/`) via `app.extensions` (`page:catalog`).
   - **CORS local do backend:** `backend.cors.origin` libera `http://localhost:3000` e `http://127.0.0.1:3000` para evitar bloqueios ao acessar via localhost reencaminhado.
   - **Banco de dados local:** `better-sqlite3` com `connection: ':memory:'` (ideal para desenvolvimento local; dados dinâmicos não persistem após reiniciar o processo).
   - **Autenticação e permissões:** provedor `guest` habilitado (`auth.providers.guest`) e `permission.enabled: true` acompanhado do módulo `@backstage/plugin-permission-backend-module-allow-all-policy` em `packages/backend/src/index.ts`.
   - **Integração GitHub:** lê o token a partir de `${GITHUB_TOKEN}` em `integrations.github`.

---

### 2. Modelagem e registro do Software Catalog

Foi modelado um domínio fictício de checkout distribuído nos arquivos da pasta `catalog/`:

| Arquivo | Entidades definidas | Descrição |
| :--- | :--- | :--- |
| `catalog/groups.yaml` | `Group`: `time-backend`, `time-frontend` | Times responsáveis pelos serviços e interfaces |
| `catalog/services.yaml` | `System`: `checkout-system`<br>`Resource`: `payments-db` (`database`)<br>`API`: `payments-api` (`openapi` 3.0.0, endpoint `POST /payments`)<br>`Component`: `payment-api` (`service`, `production`)<br>`Component`: `checkout-web` (`website`, `experimental`) | Relacionamentos completos: `checkout-web` consome `payments-api`, fornecida por `payment-api`, que depende de `payments-db` |
| `catalog/all-components.yaml` | `Location`: `local-catalog` | Arquivo agregador que aponta para `./groups.yaml` e `./services.yaml` |

#### Relacionamento entre as entidades do domínio `checkout-system`

```text
group:default/time-frontend ──owns──▶ component:default/checkout-web (website)
                                              │
                                         consumesApi
                                              ▼
group:default/time-backend  ──owns──▶ api:default/payments-api (openapi)
                            ──owns──▶ component:default/payment-api (service) ──providesApi──▶ payments-api
                                              │
                                          dependsOn
                                              ▼
                            ──owns──▶ resource:default/payments-db (database)
```

#### Registro no `app-config.yaml`

Em `catalog.locations` (lembrando que caminhos locais são relativos a `packages/backend`), foram registradas tanto a localização agregadora local quanto um repositório remoto no GitHub (`my-first-go-app`):

```yaml
catalog:
  rules:
    - allow: [Component, System, API, Resource, Location]
  locations:
    # Catálogo local do laboratório
    - type: file
      target: ../../catalog/all-components.yaml
      rules:
        - allow: [Component, System, API, Resource, Location, Group, User]

    # Repositório remoto no GitHub
    - type: url
      target: https://github.com/tiago-tsg/my-first-go-app/blob/main/catalog-info.yaml
```

> **Detalhe importante:** a regra global `catalog.rules` não inclui `Group` nem `User` por padrão. Por isso, a location `all-components.yaml` define explicitamente `rules: allow: [..., Group, User]` para permitir a ingestão de `catalog/groups.yaml`.

---

### 3. Criação e registro do Software Template (`python-microservice`)

Em `templates/python-service/` foi criado o template `python-microservice` (`apiVersion: scaffolder.backstage.io/v1beta3`) para padronizar a criação de microsserviços Python com FastAPI.

#### Estrutura do template

```text
templates/python-service/
├── template.yaml                  # Definição de parâmetros, validações, steps e outputs
└── skeleton/                      # Arquivos-modelo renderizados com Nunjucks (${{ values.* }})
    ├── Dockerfile                 # Imagem python:3.12-slim expondo porta 8000 (uvicorn)
    ├── README.md                  # Documentação inicial do novo serviço
    ├── catalog-info.yaml          # Component (type: service, lifecycle: experimental)
    ├── requirements.txt           # fastapi==0.115.0 e uvicorn[standard]==0.30.6
    └── src/
        └── main.py                # Aplicação FastAPI com endpoint GET /health
```

#### Parâmetros e validações configurados em `template.yaml`

| Parâmetro | Obrigatório | Widget UI | Validação (`pattern` / filtro) |
| :--- | :---: | :--- | :--- |
| `name` | Sim | Input texto | `^[a-z][a-z0-9-]{2,30}$` (minúsculas, números e hífens; 3–31 chars, iniciando por letra) |
| `description` | Sim | Input texto | `type: string` |
| `owner` | Sim | `OwnerPicker` | `catalogFilter: { kind: Group }` |
| `repoUrl` | Sim | `RepoUrlPicker` | `allowedHosts: [github.com]` e `^github\.com\?owner=[^&]+&repo=[a-z][a-z0-9-]{2,30}$` |

#### Pipeline de execução (`steps`)

1. **`fetch-base` (`fetch:template`):** renderiza os arquivos de `./skeleton` substituindo `name`, `description` e `owner`.
2. **`listar` (`debug:log`):** imprime os arquivos gerados no workspace temporário (`listWorkspace: true`) para auditoria nos logs.
3. **`publish` (`publish:github`):** cria um repositório **privado** (`repoVisibility: private`) no GitHub com branch padrão `main` e envia o commit inicial. Requer `@backstage/plugin-scaffolder-backend-module-github` registrado em `packages/backend/src/index.ts` e `GITHUB_TOKEN` exportado.
4. **`register` (`catalog:register`):** registra automaticamente o `/catalog-info.yaml` do repositório recém-criado no Software Catalog.

Ao final, o bloco `output.links` exibe links diretos para o repositório criado no GitHub e para a entidade recém-registrada no catálogo.

#### Registro no `app-config.yaml`

```yaml
    - type: file
      target: ../../templates/python-service/template.yaml
      rules:
        - allow: [Template]
```

---

### 4. Publicação de documentação com TechDocs

A documentação do serviço `payment-api` segue o modelo *docs-like-code* dentro de `catalog/payment-api/`:

```text
catalog/payment-api/
├── mkdocs.yml
└── docs/
    ├── index.md           # Página "Início" (visão geral e contatos do time-backend)
    └── architecture.md    # Página "Arquitetura" (fluxo checkout-web -> payment-api -> payments-db)
```

1. **`catalog/payment-api/mkdocs.yml`:**

   ```yaml
   site_name: Payment API
   site_description: Documentação do serviço de pagamentos
   nav:
     - Início: index.md
     - Arquitetura: architecture.md
   plugins:
     - techdocs-core
   ```

2. **Vínculo com a entidade em `catalog/services.yaml`:**

   ```yaml
   metadata:
     name: payment-api
     annotations:
       backstage.io/techdocs-ref: dir:./payment-api
   ```

3. **Configuração do gerador em `app-config.yaml`:**
   - `techdocs.builder: 'local'`
   - `techdocs.generator.runIn: 'docker'` (executa o build do MkDocs em container — o Docker precisa estar rodando)
   - `techdocs.publisher.type: 'local'`
   - A indexação na busca global é feita pelo módulo `@backstage/plugin-search-backend-module-techdocs` já registrado em `packages/backend/src/index.ts`.

4. **Como validar:** ao abrir o componente `payment-api` no Backstage e acessar a aba **Docs**, o TechDocs compila o site automaticamente e exibe as páginas **Início** e **Arquitetura**.

---

### 5. Integração com Kubernetes (Minikube)

Esta etapa conecta o Backstage a um cluster local para exibir Pods, Deployments, ReplicaSets, Services e métricas diretamente na página do componente `payment-api`.

#### 5.1. Manifestos Kubernetes (`k8s/`)

- **`k8s/backstage-rbac.yaml`:** cria o `ServiceAccount` `backstage` (namespace `default`), a `ClusterRole` `backstage-read-only` com permissões estritamente de leitura (`get`, `list`, `watch`) em recursos do cluster (`pods`, `pods/log`, `deployments`, `replicasets`, `services`, `configmaps`, `horizontalpodautoscalers`, `jobs`, `cronjobs`, `ingresses`, `statefulsets`, `daemonsets`, `limitranges`, `resourcequotas`) e em `metrics.k8s.io/pods`, vinculando tudo via `ClusterRoleBinding`.
- **`k8s/payment-api.yaml`:** cria o namespace `pagamentos`, o `Deployment` `payment-api` (2 réplicas da imagem `nginx:1.27-alpine`, porta `80`) e o `Service` `ClusterIP` `payment-api`, todos marcados com o label `backstage.io/kubernetes-id: payment-api`.

#### 5.2. Subir o cluster e aplicar os manifestos

```bash
minikube start -p backstage-lab --cpus=2 --memory=4096 --driver=docker
minikube addons enable metrics-server -p backstage-lab
kubectl config use-context backstage-lab
kubectl config current-context
kubectl apply -f k8s/backstage-rbac.yaml
kubectl apply -f k8s/payment-api.yaml
```

Confirme que `kubectl config current-context` retorna `backstage-lab` antes de aplicar os manifestos. Para verificar se os pods subiram corretamente:

```bash
kubectl -n pagamentos get pods,deploy,svc
```

#### 5.3. Gerar `K8S_URL` e `K8S_SA_TOKEN`

No mesmo terminal onde `GITHUB_TOKEN` e `MCP_TOKEN` foram exportadas:

```bash
export K8S_URL="$(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}')"
export K8S_SA_TOKEN="$(kubectl create token backstage -n default --duration=24h)"
```

#### 5.4. Configurar o cluster em `app-config.local.yaml`

```yaml
kubernetes:
  serviceLocatorMethod:
    type: 'multiTenant'
  clusterLocatorMethods:
    - type: 'config'
      clusters:
        - name: minikube-backstage-lab
          url: ${K8S_URL}
          authProvider: 'serviceAccount'
          skipTLSVerify: true
          serviceAccountToken: ${K8S_SA_TOKEN}
```

#### 5.5. Annotations na entidade `payment-api` (`catalog/services.yaml`)

O plugin `@backstage/plugin-kubernetes-backend` (registrado em `packages/backend/src/index.ts`) localiza os objetos do cluster usando estas annotations:

```yaml
annotations:
  backstage.io/kubernetes-id: payment-api
  backstage.io/kubernetes-namespace: pagamentos
```

#### 5.6. Iniciar o Backstage (e renovar o token após 24h)

Com `GITHUB_TOKEN`, `MCP_TOKEN`, `K8S_URL` e `K8S_SA_TOKEN` exportadas no mesmo terminal, inicie a aplicação:

```bash
yarn start
```

- Frontend: `http://localhost:3000`
- Backend: `http://localhost:7007`

O token do Kubernetes expira em 24 horas. Quando expirar, pare o Backstage (`Ctrl+C`), garanta o contexto `backstage-lab`, gere outro token no mesmo terminal (mantendo `GITHUB_TOKEN` e `MCP_TOKEN` exportadas) e inicie novamente:

```bash
kubectl config use-context backstage-lab
export K8S_URL="$(kubectl config view --minify -o jsonpath='{.clusters[0].cluster.server}')"
export K8S_SA_TOKEN="$(kubectl create token backstage -n default --duration=24h)"
yarn start
```

---

### 6. Desenvolvimento de plugins customizados (`status-ambientes`)

Foram criados dois plugins internos (que podem ser gerados originalmente com `yarn new`) demonstrando comunicação completa entre frontend e backend na arquitetura mais recente do Backstage.

#### 6.1. Plugin de Backend (`plugins/status-ambientes-backend/`)

- **`src/plugin.ts`:** cria o plugin com `createBackendPlugin({ pluginId: 'status-ambientes' })`, injetando `coreServices.httpRouter` e `coreServices.logger`.
- **`src/router.ts`:** expõe o endpoint `GET /status` (montado pelo Backstage em `GET /api/status-ambientes/status`), registrando um log informativo e retornando o payload JSON:

  ```json
  {
    "items": [
      { "nome": "Produção", "status": "degradado", "versao": "v2.4.1" },
      { "nome": "Staging", "status": "degradado", "versao": "v2.5.0-rc1" },
      { "nome": "Dev", "status": "ok", "versao": "v2.5.0-dev" }
    ]
  }
  ```

- **Registro no backend:** dependência `@internal/backstage-plugin-status-ambientes-backend` adicionada em `packages/backend/package.json` e carregada em `packages/backend/src/index.ts`:

  ```ts
  backend.add(import('@internal/backstage-plugin-status-ambientes-backend'));
  ```

#### 6.2. Plugin de Frontend (`plugins/status-ambientes/`)

- **`src/plugin.tsx`:** usa `createFrontendPlugin` + `PageBlueprint.make` para registrar a rota `/status-ambientes` com título `Status Ambientes` e ícone `DashboardIcon`. Como `packages/app/src/modules/nav/Sidebar.tsx` renderiza `{nav.rest({ sortBy: 'title' })}`, o item aparece automaticamente no menu lateral.
- **`src/components/StatusPage/StatusPage.tsx`:** utiliza `useApi(fetchApiRef)` para chamar o backend pela URI interna `plugin://status-ambientes/status` (que injeta automaticamente o token de autenticação do usuário do Backstage), trata carregamento (`Progress`) e falhas (`ResponseErrorPanel`) e renderiza um `InfoCard` por ambiente com destaque de cor (`ok` em verde, `degradado` em laranja, `fora` em vermelho).
- **Registro no app:** dependência `@internal/backstage-plugin-status-ambientes` adicionada em `packages/app/package.json` e registrada em `packages/app/src/App.tsx`:

  ```ts
  import statusAmbientesPlugin from '@internal/backstage-plugin-status-ambientes';

  export default createApp({
    features: [
      catalogPlugin,
      statusAmbientesPlugin,
      navModule,
      homeModule,
    ],
  });
  ```

- **Como validar:** acesse `http://localhost:3000/status-ambientes` no navegador e verifique os cards de Produção, Staging e Dev carregados a partir do backend.

---

### 7. Exposição de ferramentas via MCP (`mcp-actions-backend`)

O plugin `@backstage/plugin-mcp-actions-backend` (registrado em `packages/backend/src/index.ts`) expõe actions de outros plugins do Backstage como ferramentas no padrão **MCP (Streamable HTTP)** no endpoint `http://localhost:7007/api/mcp-actions/v1`.

1. **Adicione** ao mesmo `app-config.local.yaml` (mantendo o bloco `kubernetes:` da etapa 5 — veja o [arquivo consolidado abaixo](#arquivo-app-configlocalyaml-consolidado)):

   ```yaml
   app:
     baseUrl: http://localhost:3000

   backend:
     baseUrl: http://localhost:7007
     actions:
       pluginSources:
         - auth
         - catalog
         - scaffolder
         - kubernetes
         - techdocs
         - search
     auth:
       externalAccess:
         - type: static
           options:
             token: ${MCP_TOKEN}
             subject: mcp-clients
           accessRestrictions:
             - plugin: mcp-actions
             - plugin: catalog
             - plugin: scaffolder
             - plugin: kubernetes
             - plugin: techdocs
             - plugin: search

   mcpActions:
     namespacedToolNames: false
   ```

   **O que cada bloco faz:**
   - `backend.actions.pluginSources`: define quais plugins têm suas actions publicadas no servidor MCP (sobrescreve a lista menor do `app-config.yaml`).
   - `backend.auth.externalAccess`: habilita autenticação por token estático (`Bearer ${MCP_TOKEN}`) com `accessRestrictions` limitando o escopo apenas aos plugins necessários.
   - `mcpActions.namespacedToolNames: false`: mantém nomes curtos e limpos para as ferramentas (ex.: `query-catalog-entities` em vez de prefixos longos internos).

2. Reinicie o Backstage (`yarn start`) com `MCP_TOKEN` exportado e valide o handshake JSON-RPC via `curl`:

   ```bash
   curl -i -X POST http://localhost:7007/api/mcp-actions/v1 \
     -H "Content-Type: application/json" \
     -H "Accept: application/json, text/event-stream" \
     -H "Authorization: Bearer ${MCP_TOKEN}" \
     -d '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-03-26","capabilities":{},"clientInfo":{"name":"test","version":"1.0"}}}'
   ```

   - **`200 OK`** com `protocolVersion` e `capabilities`: servidor MCP operante.
   - **`401 Unauthorized`**: o token enviado não corresponde ao `MCP_TOKEN` carregado pelo Backstage.
   - **`Connection refused`**: o backend não está rodando na porta `7007`.

   > **Opcional (inspeção visual fora do Antigravity):** execute `npx @modelcontextprotocol/inspector`, selecione transporte **Streamable HTTP**, informe `http://localhost:7007/api/mcp-actions/v1` e adicione o header `Authorization: Bearer <SEU_TOKEN_ESTATICO_MCP>` para listar e testar cada ferramenta interativamente.

---

### 8. Conexão do Antigravity ao MCP do projeto

No Antigravity, servidores MCP podem ser configurados de duas formas:
- **Global:** em `~/.gemini/config/mcp_config.json` (vale para todos os projetos).
- **Local do projeto (usado neste laboratório):** empacotado como um **plugin local** em `.agents/plugins/<nome>/` com um arquivo `plugin.json` obrigatório. Um `.agents/mcp_config.json` solto na raiz de `.agents/` **não** é descoberto automaticamente.

```text
.agents/
└── plugins/
    └── backstage/
        ├── plugin.json
        └── mcp_config.json
```

1. Crie `.agents/plugins/backstage/plugin.json`:

   ```json
   {
     "name": "backstage",
     "description": "Backstage MCP server local do projeto"
   }
   ```

2. Crie `.agents/plugins/backstage/mcp_config.json`, substituindo `<SEU_TOKEN_ESTATICO_MCP>` pelo **mesmo valor literal** gerado em `MCP_TOKEN` (`echo "$MCP_TOKEN"`):

   ```json
   {
     "mcpServers": {
       "backstage": {
         "url": "http://localhost:7007/api/mcp-actions/v1",
         "headers": {
           "Authorization": "Bearer <SEU_TOKEN_ESTATICO_MCP>"
         }
       }
     }
   }
   ```

3. Recarregue a janela do VS Code (`Ctrl+Shift+P` → `Developer: Reload Window`) ou abra uma nova conversa no Antigravity.

4. Peça ao agente para listar os servidores MCP ativos. O servidor aparecerá como **`backstage_backstage`** com **16 ferramentas**:

   | Domínio | Ferramentas expostas |
   | :--- | :--- |
   | **Catalog (7)** | `get-catalog-model-description`, `get-catalog-entity`, `query-catalog-entities`, `validate-entity`, `register-entity`, `unregister-entity`, `refresh-catalog-entity` |
   | **Scaffolder (5)** | `list-scaffolder-actions`, `list-scaffolder-tasks`, `get-scaffolder-task-logs`, `dry-run-template`, `execute-template` |
   | **Kubernetes (2)** | `get-kubernetes-clusters`, `get-kubernetes-resources-for-entity` |
   | **TechDocs (1)** | `get-techdocs-metadata` |
   | **Search (1)** | `query` |

---

### 9. Cenários executados com o agente via MCP

Com o servidor MCP conectado, foram executados cinco exercícios ponta a ponta no chat do Antigravity:

1. **Exploração do Catálogo e teste negativo (`query-catalog-entities`, `get-catalog-entity`)**
   - Listagem de todos os componentes (`checkout-web`, `example-website`, `my-first-go-app`, `payment-api`) e seus donos.
   - Verificação do recurso `payments-db` (dono `group:default/time-backend`, consumido apenas por `payment-api`).
   - Verificação das APIs consumidas por `checkout-web` (`api:default/payments-api`, fornecida por `payment-api`).
   - Consulta intencional por serviço inexistente (`cobranca-api`), validando que o agente reporta ausência no catálogo em vez de alucinar.

2. **TechDocs e busca unificada (`get-techdocs-metadata`, `query`)**
   - Inspeção do site `Payment API` e de suas páginas (**Início** e **Arquitetura**).
   - Busca textual por `"pagamentos"` retornando 9 resultados combinados entre Software Catalog (`payment-api`, `payments-api`, `payments-db`) e seções indexadas do TechDocs.

3. **Geração e validação de manifesto de entidade (`validate-entity`)**
   - Criação de um `catalog-info.yaml` para o serviço fictício `estoque-api` (`type: service`, `lifecycle: experimental`, `owner: group:time-backend`, `system: checkout-system`).
   - Validação sintática e semântica via `validate-entity` (`isValid: true`, `isValidYaml: true`, `errors: []`) e gravação em `estoque-api.yaml` na raiz do projeto.

4. **Execução segura de Software Template com aprovação humana (`get-catalog-entity`, `execute-template`, `get-scaffolder-task-logs`)**
   - Leitura do template `template:default/python-microservice` para inspecionar parâmetros obrigatórios e regex.
   - Montagem de tabela de revisão (normalizando `"Estoque API"` para o slug `estoque-api` e `github.com?owner=tiago-tsg&repo=estoque-api`), aguardando confirmação explícita (`confirmo`) antes da execução.
   - Execução do template e acompanhamento dos logs passo a passo (`fetch-base` → `listar` → `publish` → `register`) até `status: completed`, criando o repositório privado no GitHub e registrando o serviço no catálogo.
   - *Nota:* como o ambiente local usa SQLite em memória (`connection: ':memory:'` em `app-config.yaml`), entidades registradas dinamicamente via `catalog:register` não persistem ao reiniciar o Backstage, a menos que também sejam adicionadas em `catalog.locations`.

5. **Observabilidade Kubernetes em tempo real (`get-kubernetes-clusters`, `get-kubernetes-resources-for-entity`)**
   - Inspeção inicial do `payment-api` no cluster `minikube-backstage-lab` (namespace `pagamentos`: `2/2` réplicas `Running` e `Ready`).
   - Escalonamento ao vivo do Deployment:

     ```bash
     kubectl -n pagamentos scale deployment/payment-api --replicas=4
     ```

   - Nova consulta via MCP refletindo imediatamente os **4 pods** (`4/4` `Running` e `Ready`, com IPs, contagem de restarts e status do Deployment atualizados).

---

## Arquivo `app-config.local.yaml` consolidado

Para evitar sobrescrever configurações entre as etapas 5 e 7, abaixo está o conteúdo completo esperado para `app-config.local.yaml` (não versionado no Git):

```yaml
app:
  baseUrl: http://localhost:3000

backend:
  baseUrl: http://localhost:7007
  actions:
    pluginSources:
      - auth
      - catalog
      - scaffolder
      - kubernetes
      - techdocs
      - search
  auth:
    externalAccess:
      - type: static
        options:
          token: ${MCP_TOKEN}
          subject: mcp-clients
        accessRestrictions:
          - plugin: mcp-actions
          - plugin: catalog
          - plugin: scaffolder
          - plugin: kubernetes
          - plugin: techdocs
          - plugin: search

mcpActions:
  namespacedToolNames: false

kubernetes:
  serviceLocatorMethod:
    type: 'multiTenant'
  clusterLocatorMethods:
    - type: 'config'
      clusters:
        - name: minikube-backstage-lab
          url: ${K8S_URL}
          authProvider: 'serviceAccount'
          skipTLSVerify: true
          serviceAccountToken: ${K8S_SA_TOKEN}
```

---

## Troubleshooting

| Sintoma | Causa provável | Solução |
| :--- | :--- | :--- |
| Antigravity não lista nenhuma ferramenta MCP | Arquivo salvo solto em `.agents/mcp_config.json` ou janela não recarregada | Mover para `.agents/plugins/backstage/mcp_config.json` junto com `plugin.json` e executar `Developer: Reload Window` |
| `401 Unauthorized` ao chamar `/api/mcp-actions/v1` | Token no `mcp_config.json` difere do `MCP_TOKEN` exportado no terminal do Backstage | Conferir `echo "$MCP_TOKEN"`, atualizar `.agents/plugins/backstage/mcp_config.json` e reiniciar se necessário |
| Aba Kubernetes ou `get-kubernetes-resources-for-entity` retorna erro de autenticação | Token `K8S_SA_TOKEN` expirou (24h) ou contexto do `kubectl` estava incorreto | Rodar `kubectl config use-context backstage-lab`, regerar `K8S_URL` e `K8S_SA_TOKEN` e reiniciar `yarn start` no mesmo terminal |
| Erro ao abrir TechDocs do `payment-api` | Docker daemon parado (`generator.runIn: docker`) | Iniciar o serviço Docker e recarregar a aba **Docs** |
| Falha no passo `publish:github` do Scaffolder | `GITHUB_TOKEN` ausente, expirado ou sem escopo `repo` | Exportar um PAT válido em `GITHUB_TOKEN` no terminal do Backstage e reiniciar `yarn start` |
| Entidade criada pelo Scaffolder sumiu após reiniciar o Backstage | Banco local SQLite configurado em `:memory:` no `app-config.yaml` | Registrar a URL do `catalog-info.yaml` em `catalog.locations` se quiser que ela persista entre reinicializações |

---

## Comandos úteis

```bash
yarn install        # Instala dependências do monorepo
yarn start          # Inicia frontend (3000) e backend (7007)
yarn tsc            # Verifica tipos TypeScript
yarn build:all      # Compila todos os pacotes e plugins
yarn test           # Executa testes unitários
yarn new            # Assistente do Backstage CLI para criar novos plugins
```

---

## Estrutura do repositório

```text
.
├── app-config.yaml                  # Configuração principal do Backstage
├── app-config.local.yaml            # Overrides locais (Kubernetes e MCP) — ignorado no Git
├── backstage.json                   # Versão do Backstage (1.57.0)
├── catalog/                         # Entidades do catálogo e TechDocs do payment-api
│   ├── all-components.yaml
│   ├── groups.yaml
│   ├── services.yaml
│   └── payment-api/
│       ├── mkdocs.yml
│       └── docs/
├── templates/
│   └── python-service/              # Template python-microservice e skeleton FastAPI
├── k8s/                             # Manifestos Kubernetes (payment-api e RBAC)
│   ├── backstage-rbac.yaml
│   └── payment-api.yaml
├── plugins/
│   ├── status-ambientes/            # Plugin customizado de frontend (/status-ambientes)
│   └── status-ambientes-backend/    # Plugin customizado de backend (/api/status-ambientes/status)
├── packages/
│   ├── app/                         # Aplicação frontend (New Frontend System)
│   └── backend/                     # Aplicação backend (New Backend System)
├── estoque-api.yaml                 # Entidade de exemplo validada via MCP (validate-entity)
└── .agents/                         # Plugin local de MCP para Antigravity — ignorado no Git
    └── plugins/backstage/
        ├── plugin.json
        └── mcp_config.json
```
