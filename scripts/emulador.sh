#!/usr/bin/env bash
# Prueba MundoAzul en el celular virtual de la PC (emulador de Android), sin cable.
#
#   pnpm emulador            levanta todo y abre la app
#   pnpm emulador --instalar recompila el APK y lo reinstala (tras cambiar librerías nativas)
#   pnpm emulador --parar    apaga API, Metro y emulador
#
# Levanta: Postgres (Docker), la API, Metro (el servidor de la app) y el emulador
# "MundoAzul". Los cambios de código se ven al instante en el emulador.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export ANDROID_HOME="${ANDROID_HOME:-$HOME/Android/Sdk}"
ADB="$ANDROID_HOME/platform-tools/adb"
EMULATOR="$ANDROID_HOME/emulator/emulator"
AVD="${AVD:-MundoAzul}"
APP_ID="pe.veyon.mundoazul"
API_PORT=3100
METRO_PORT="${METRO_PORT:-8096}"   # 8081 suele estar ocupado; el emulador lo ve como 8081
LOGS="$ROOT/.dev-logs"
APK="$ROOT/apps/mobile/android/app/build/outputs/apk/debug/app-debug.apk"
mkdir -p "$LOGS"

say() { printf '\033[1;34m▸\033[0m %s\n' "$*"; }
listening() { ss -ltn "( sport = :$1 )" | grep -q LISTEN; }
emulator_serial() { "$ADB" devices | awk '/^emulator-[0-9]+\tdevice$/ {print $1; exit}'; }

if [[ "${1:-}" == "--parar" ]]; then
  say "Apagando emulador, Metro y API…"
  serial="$(emulator_serial || true)"
  [[ -n "$serial" ]] && "$ADB" -s "$serial" emu kill >/dev/null 2>&1 || true
  for port in "$METRO_PORT" "$API_PORT"; do
    pid="$(ss -ltnp "( sport = :$port )" | grep -oE 'pid=[0-9]+' | head -1 | cut -d= -f2 || true)"
    [[ -n "$pid" ]] && kill "$pid" 2>/dev/null || true
  done
  say "Listo. La base de datos sigue en Docker (pnpm dev:db para manejarla)."
  exit 0
fi

[[ -f "$ROOT/.env" ]] || { echo "Falta .env: cp .env.example .env"; exit 1; }

say "Base de datos…"
docker compose -f "$ROOT/infra/compose/compose.dev.yaml" up -d --wait >/dev/null 2>&1
(cd "$ROOT/apps/api" && npx tsx --env-file=../../.env src/db/migrate.ts >/dev/null)

if ! listening "$API_PORT"; then
  say "API en http://localhost:$API_PORT…"
  (cd "$ROOT/apps/api" && nohup npx tsx --env-file=../../.env src/main.ts >"$LOGS/api.log" 2>&1 &)
fi

if ! listening "$METRO_PORT"; then
  say "Metro en el puerto $METRO_PORT…"
  (cd "$ROOT/apps/mobile" && EXPO_PUBLIC_API_URL="http://localhost:$API_PORT" \
    nohup npx expo start --port "$METRO_PORT" </dev/null >"$LOGS/metro.log" 2>&1 &)
fi

if [[ -z "$(emulator_serial)" ]]; then
  say "Encendiendo el celular virtual \"$AVD\"…"
  nohup "$EMULATOR" -avd "$AVD" -gpu host -no-boot-anim -no-snapshot-save >"$LOGS/emulator.log" 2>&1 &
  until [[ -n "$(emulator_serial)" ]]; do sleep 2; done
fi
SERIAL="$(emulator_serial)"
until [[ "$("$ADB" -s "$SERIAL" shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')" == "1" ]]; do sleep 2; done

if [[ "${1:-}" == "--instalar" || ! -f "$APK" ]]; then
  say "Compilando el APK (la primera vez tarda varios minutos)…"
  (cd "$ROOT/apps/mobile" && npx expo prebuild --platform android --no-install >/dev/null)
  (cd "$ROOT/apps/mobile/android" && ./gradlew assembleDebug -PreactNativeArchitectures=arm64-v8a,x86_64 -q)
fi
if [[ "${1:-}" == "--instalar" ]] || ! "$ADB" -s "$SERIAL" shell pm path "$APP_ID" >/dev/null 2>&1; then
  say "Instalando MundoAzul en el emulador…"
  "$ADB" -s "$SERIAL" install -r "$APK" >/dev/null
fi

# La app del emulador busca Metro en su localhost:8081 y la API en localhost:3100;
# los dos se reenvían a la PC. Por defecto el emulador buscaría Metro en 10.0.2.2:8081
# (el 8081 de la PC, que suele estar ocupado), así que se le indica localhost:8081.
"$ADB" -s "$SERIAL" reverse tcp:8081 "tcp:$METRO_PORT" >/dev/null
"$ADB" -s "$SERIAL" reverse "tcp:$API_PORT" "tcp:$API_PORT" >/dev/null
"$ADB" -s "$SERIAL" shell am force-stop "$APP_ID"
printf '%s\n' "<?xml version='1.0' encoding='utf-8' standalone='yes' ?>" \
  '<map><string name="debug_http_host">localhost:8081</string></map>' |
  "$ADB" -s "$SERIAL" shell "run-as $APP_ID sh -c 'mkdir -p shared_prefs && cat > shared_prefs/${APP_ID}_preferences.xml'"

until curl -s "localhost:$METRO_PORT/status" | grep -q running; do sleep 1; done
"$ADB" -s "$SERIAL" shell monkey -p "$APP_ID" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
say "MundoAzul abierto en el emulador. Registros en .dev-logs/ · Para apagar: pnpm emulador --parar"
