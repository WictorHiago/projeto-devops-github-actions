![Banner Mini UptimeRobot](./assets/banner.jpeg)

# Mini UptimeRobot

[![Linux](https://img.shields.io/badge/Linux-Debian%2013-A81D33?style=for-the-badge&logo=debian&logoColor=white)](https://www.debian.org/)
[![Node.js](https://img.shields.io/badge/Node.js-24-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![Bash Script](https://img.shields.io/badge/Scripts-Bash-4EAA25?style=for-the-badge&logo=gnubash&logoColor=white)](./scripts)
[![Docker Hub](https://img.shields.io/badge/Docker%20Hub-Registry-2496ED?style=for-the-badge&logo=docker&logoColor=white)](https://hub.docker.com/)
[![GitHub Actions](https://img.shields.io/badge/GitHub%20Actions-Automation-2088FF?style=for-the-badge&logo=githubactions&logoColor=white)](./.github/workflows)
[![CI/CD](https://img.shields.io/badge/CI%2FCD-Pipeline-0A66C2?style=for-the-badge&logo=github&logoColor=white)](./.github/workflows)
[![Nginx](https://img.shields.io/badge/Nginx-Reverse%20Proxy-009639?style=for-the-badge&logo=nginx&logoColor=white)](./frontend/nginx.conf)
[![SSH](https://img.shields.io/badge/Deploy-SSH-4D4D4D?style=for-the-badge&logo=openssh&logoColor=white)](./.github/workflows/cd-deploy.yaml)
[![VPS](https://img.shields.io/badge/VPS-Cloud%20Server-6B4FBB?style=for-the-badge&logo=linux&logoColor=white)](./docker-compose.yaml)

Monitor de disponibilidade (**uptime**) e latência de serviços web e APIs, construído como laboratório prático de **Git, GitHub Actions, CI/CD, Docker, Docker Hub, Scripts Bash e Deploy automatizado via SSH em VPS Linux**.

---

## Dashboard (Frontend)

![Dashboard Mini UptimeRobot](./assets/dashboard.png)

---

## O que o projeto faz

- **Monitoramento periódico:** verifica automaticamente as URLs cadastradas a cada 30 segundos, registrando status (`UP` / `DOWN`), código HTTP e latência em milissegundos.
- **Dashboard em tema claro:** exibe cards de resumo (Total de URLs, Online, Offline e Latência Média), barra visual de histórico recente, cadastro com validação de duplicidade e histórico recente de quedas.
- **Simulação de quedas reais (`mock-api`):** container Nginx interno (`http://mock-api:80`) para testar indisponibilidade real com `docker stop mini-uptime-mock-api`.
- **Persistência leve:** banco **SQLite** usando `node:sqlite` nativo do Node.js 24, persistido em volume Docker (`uptime_data`).

---

## Arquitetura & Stack

- **Frontend (`frontend/`):** React + Vite + Tailwind CSS servido por Nginx (`nginx:1.27-alpine`) com proxy reverso para `/api/` usando `resolver 127.0.0.11` (DNS interno do Docker) e validação `nginx -t` no build.
- **Backend (`backend/`):** API REST em Node.js 24 + Express + `node:sqlite` + `node-cron`, com testes unitários e cobertura V8 via **Jest**.
- **Orquestração (`docker-compose.yaml`):** gerencia `backend`, `frontend` e `mock-api` com *healthchecks* e limites de memória otimizados para VPS (4 GB RAM / 1 vCPU).

---

## Esteira CI/CD & Automação

| Arquivo | Função |
| --- | --- |
| [`ci-pr.yaml`](./.github/workflows/ci-pr.yaml) | Roda em Pull Requests: testes Jest, build Vite, `docker compose config -q`, `docker build` e `actionlint`. |
| [`cd-deploy.yaml`](./.github/workflows/cd-deploy.yaml) | Roda na `main`: build/push no Docker Hub (tags `sha-xxxxxxx`, SemVer e `latest`), deploy via SSH, `health-check.sh`, **rollback automático** (`.last_good_tag`) e alerta no Discord. |
| [`scheduled-maintenance.yaml`](./.github/workflows/scheduled-maintenance.yaml) | Manutenção semanal via SSH: `docker image prune -f`, checagem de disco, `health-check.sh` e alerta no Discord. |
| [`scripts/health-check.sh`](./scripts/health-check.sh) | Valida `HTTP 200` com tentativas automáticas após o deploy. |
| [`scripts/notify.sh`](./scripts/notify.sh) | Envia alertas de sucesso/falha para webhook do Discord. |
| [`scripts/bump-version.sh`](./scripts/bump-version.sh) | Incrementa versão SemVer nos `package.json` e cria tag Git. |

---

## Estrutura de Pastas

```text
projeto-devops-github-actions/
├── .github/
│   ├── pull_request_template.md
│   └── workflows/
│       ├── ci-pr.yaml
│       ├── cd-deploy.yaml
│       └── scheduled-maintenance.yaml
├── assets/
├── backend/
├── frontend/
├── scripts/
│   ├── bump-version.sh
│   ├── health-check.sh
│   └── notify.sh
├── .env.example
├── .gitignore
└── docker-compose.yaml
```

---

## Como rodar localmente

### Com Docker Compose
```bash
docker compose up -d --build
```
Acesse no navegador: `http://localhost:8080`

### Testes do Backend (Jest + Coverage V8)
```bash
cd backend
npm install
npm run test:cov
```

---

## Deploy em VPS (Nginx + Certbot + Domínio HTTPS)

> **Nota:** toda a configuração de **DNS, UFW, Nginx e Certbot** abaixo é feita **apenas 1 vez** no setup inicial da VPS. Nos deploys seguintes via GitHub Actions, apenas os containers são atualizados atrás da porta interna `127.0.0.1:8080`, mantendo o domínio e o certificado SSL intactos (com renovação automática).

### Comparação: Domínio HTTPS (atual) vs Apenas IP Público (sem SSL)

Caso você queira subir o projeto **apenas pelo IP público em HTTP** (sem domínio e sem instalar Nginx/Certbot na VPS), basta usar estas configurações da **Opção B**:

#### Opção A — Com Domínio + HTTPS (configuração atual)
- **`docker-compose.yaml`** (`frontend` exposto só localmente para o Nginx da VPS):
  ```yaml
  ports:
    - "127.0.0.1:8080:80"
  ```
- **`.github/workflows/cd-deploy.yaml`** e **`scheduled-maintenance.yaml`**:
  ```bash
  bash scripts/health-check.sh http://localhost:8080/api/health 12 5
  ```

#### Opção B — Apenas IP Público via HTTP (sem domínio/SSL)
- **`docker-compose.yaml`** (`frontend` publicado direto na porta definida por `FRONTEND_PORT`):
  ```yaml
  ports:
    - "${FRONTEND_PORT:-8080}:80"
  ```
- **`.github/workflows/cd-deploy.yaml`**:
  ```bash
  export FRONTEND_PORT='80'
  # ...
  bash scripts/health-check.sh http://localhost/api/health 12 5
  ```
- **`.github/workflows/scheduled-maintenance.yaml`**:
  ```bash
  bash ~/mini-uptime/scripts/health-check.sh http://localhost/api/health 5 3
  ```
  *(Nesse modo não é necessário instalar Nginx nem Certbot na VPS; basta liberar `80/tcp` no UFW e acessar por `http://<IP_PUBLICO_DA_VPS>`).*

---

### Este passo a passo da configuração é feito uma única vez na VPS, com Domínio + HTTPS

### 1. Apontamento DNS
Crie um registro DNS do tipo **`A`** no seu provedor de domínio apontando o subdomínio desejado (ex.: `miniuptimerobot.wictorh.com.br`) para o IP público da VPS.

### 2. Portas e Firewall (UFW)
- No `docker-compose.yaml`, o container `frontend` expõe apenas `127.0.0.1:8080:80`, deixando as portas `80` e `443` da VPS livres para o Nginx do sistema (e mantendo `http://localhost:8080/api/health` disponível para o `health-check.sh`).
- Libere as portas necessárias no firewall da VPS:
```bash
sudo ufw allow 22/tcp
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

### 3. Proxy Reverso com Nginx na VPS
Instale o Nginx e o Certbot:
```bash
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
```

Crie o arquivo `/etc/nginx/sites-available/miniuptimerobot`:
```nginx
server {
    listen 80;
    server_name miniuptimerobot.wictorh.com.br;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Ative a configuração, valide a sintaxe e recarregue o Nginx:
```bash
sudo ln -s /etc/nginx/sites-available/miniuptimerobot /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### 4. Certificado SSL (HTTPS) com Certbot
Emita o certificado e configure o redirecionamento automático de HTTP para HTTPS:
```bash
sudo certbot --nginx -d miniuptimerobot.wictorh.com.br
```

Teste a renovação automática em segundo plano:
```bash
sudo certbot renew --dry-run
```

