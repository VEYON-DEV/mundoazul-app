# Mundo Azul

Aplicación de celular que acompaña a personas mayores en el cuidado diario de su salud. La persona tiene un
personaje en 3D hecho a su imagen que le habla, conversa con ella y la guía por un mundo de islas con
actividades de ejercicio, medicinas y citas, alimentación, memoria, uso seguro del celular y lectura y escritura.

## Estructura

```
apps/
  mobile/   Aplicación móvil (Expo 58, React Native 0.88, Expo Router; mundo 3D con Three.js y React Three Fiber)
            modules/  módulos nativos de Android en Kotlin (cámara, acompañante, voz, caminata)
  api/      Servidor (NestJS 11 sobre Fastify 5, Better Auth, Drizzle ORM, PostgreSQL)
  ops/      Consola web de operación (React y Vite)
packages/
  shared/   Reglas y catálogos compartidos por la app y el servidor
infra/
  compose/  Docker Compose para desarrollo y producción
  nginx/    Configuración del servidor web
  postgres/ Script inicial de la base de datos (pgvector)
scripts/    Herramientas de desarrollo
tools/      Hojas del personaje
```

## Requisitos

- Node.js 22.22 (`.nvmrc`) y pnpm 11
- Docker (PostgreSQL 17 con pgvector)
- Para la app: Android 7.0 o superior

## Arrancar en desarrollo

```bash
pnpm install
cp .env.example .env            # cambia BETTER_AUTH_SECRET por `openssl rand -base64 32`
pnpm dev:db                     # PostgreSQL en localhost:5442
pnpm db:migrate
pnpm dev:api                    # http://localhost:3100/api
pnpm dev:mobile                 # Expo: abre en Android, iOS o web (tecla w)
```

En desarrollo, el código de 6 dígitos para entrar con el número de celular no se envía: aparece en el registro
del servidor (`OTP_DELIVERY=consola`). Para probar en un celular físico, pon en `apps/mobile/.env` la IP de tu PC:
`EXPO_PUBLIC_API_URL=http://192.168.x.x:3100`.

### Celular virtual

```bash
pnpm emulador              # base de datos + API + Metro + emulador "MundoAzul", y abre la app
pnpm emulador --instalar   # recompila e instala el APK (después de agregar librerías nativas)
pnpm emulador --parar      # apaga todo menos la base de datos
```

El emulador es un Pixel 7 con Android 15 (AVD `MundoAzul`). Los cambios de código se ven al instante; solo hay
que reinstalar con `--instalar` cuando cambian librerías nativas. Los registros quedan en `.dev-logs/`.

## Producción

- API: `https://apimundoazul.veyon.dev` (rutas `/api/*`, incluida la autenticación).
- Landing: `https://mundoazul.veyon.dev`, reservada para el sitio público.

```bash
cp infra/compose/prod.env.example .env.prod
cp apps/mobile/production.env.example apps/mobile/.env.production
```

Completa los valores vacíos de `.env.prod` antes de desplegar. La app toma `EXPO_PUBLIC_API_URL` al generar su
paquete de producción; cambiar esta URL requiere generar uno nuevo.

En el VPS compartido, añade `-f infra/compose/compose.shared.yaml`: inicia solo API y Postgres, con la API en
`127.0.0.1:18380` detrás del Nginx del host. Su vhost está en `infra/nginx/apimundoazul.conf` y requiere emitir
primero el certificado de ese dominio. `MUNDOAZUL_RELEASE` identifica la imagen del release; guárdala también en
el archivo de entorno usado por Compose para que los comandos de logs, parada y reversión resuelvan la misma
imagen. El Compose base, usado sin este override, incluye Caddy para un VPS dedicado.

Las claves de los proveedores de inteligencia artificial, voz y avisos se configuran solo en el servidor. Sin la
clave de voz, la app usa la voz del celular.

## Revisiones

```bash
pnpm typecheck
pnpm test --exclude apps/api/test/rls.test.ts   # pruebas locales sin base ni proveedores
```
