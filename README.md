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


## Revisiones

```bash
pnpm typecheck
pnpm test --exclude apps/api/test/rls.test.ts   # pruebas locales sin base ni proveedores
```

## Licencia
Licencia Propietaria Cerrada - Distribución Freemium

## Contacto
Proyecto desarrollado para INNOVACARE- INNOVACIÓN Y CIENCIA AL CUIDADO Y RESPALDO DE LA SOCIEDAD - INNOVARE
