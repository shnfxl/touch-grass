#!/usr/bin/env bash
set -Eeuo pipefail

usage() {
  cat <<'EOF'
Usage:
  script/deploy.sh deploy <ssh_target> [app_dir]
  script/deploy.sh enable-ssl <ssh_target> [domain] [www_domain] [app_dir]

Examples:
  script/deploy.sh deploy root@your-server-ip
  script/deploy.sh enable-ssl root@your-server-ip touchgrass.gdn www.touchgrass.gdn

Notes:
  - Set DEPLOY_REPO if the app is not already cloned on the server.
  - .env must exist on the server and include RAILS_MASTER_KEY.
  - Set CERTBOT_EMAIL to register SSL with an email address.
EOF
}

if [ "${1:-}" = "" ]; then
  usage
  exit 1
fi

MODE="$1"
SSH_TARGET="${2:-}"
APP_DIR="${3:-/opt/touch-grass}"
DOMAIN="${3:-touchgrass.gdn}"
WWW_DOMAIN="${4:-www.touchgrass.gdn}"
SSL_APP_DIR="${5:-/opt/touch-grass}"

if [ -z "${SSH_TARGET}" ]; then
  usage
  exit 1
fi

deploy_app() {
  ssh "$SSH_TARGET" "APP_DIR='$APP_DIR' DEPLOY_REPO='${DEPLOY_REPO:-}' bash -se" <<'REMOTE'
set -Eeuo pipefail

if [ ! -d "$APP_DIR" ]; then
  if [ -z "${DEPLOY_REPO}" ]; then
    echo "ERROR: $APP_DIR does not exist and DEPLOY_REPO is not set."
    exit 1
  fi
  git clone "$DEPLOY_REPO" "$APP_DIR"
fi

cd "$APP_DIR"

if [ -d .git ]; then
  git fetch --all --prune
  git pull --ff-only origin main
fi

if [ ! -f .env ]; then
  echo "ERROR: Missing $APP_DIR/.env (must include RAILS_MASTER_KEY)."
  exit 1
fi

docker compose up -d --build

sudo cp nginx-initial.conf /etc/nginx/sites-available/touchgrass
sudo ln -sf /etc/nginx/sites-available/touchgrass /etc/nginx/sites-enabled/touchgrass
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl reload nginx

curl -fsS http://127.0.0.1:3001/up >/dev/null
echo "Deploy complete: app healthy on :3001 and nginx-initial is active."
REMOTE
}

enable_ssl() {
  ssh "$SSH_TARGET" "APP_DIR='$SSL_APP_DIR' DOMAIN='$DOMAIN' WWW_DOMAIN='$WWW_DOMAIN' CERTBOT_EMAIL='${CERTBOT_EMAIL:-}' bash -se" <<'REMOTE'
set -Eeuo pipefail

cd "$APP_DIR"

if [ -n "${CERTBOT_EMAIL}" ]; then
  sudo certbot --nginx -d "$DOMAIN" -d "$WWW_DOMAIN" --non-interactive --agree-tos --email "$CERTBOT_EMAIL"
else
  sudo certbot --nginx -d "$DOMAIN" -d "$WWW_DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email
fi
sudo cp nginx.conf /etc/nginx/sites-available/touchgrass
sudo ln -sf /etc/nginx/sites-available/touchgrass /etc/nginx/sites-enabled/touchgrass
sudo nginx -t
sudo systemctl reload nginx

curl -fsS "https://$DOMAIN/up" >/dev/null
echo "SSL enabled and verified at https://$DOMAIN/up"
REMOTE
}

case "$MODE" in
  deploy)
    deploy_app
    ;;
  enable-ssl)
    enable_ssl
    ;;
  *)
    usage
    exit 1
    ;;
esac
