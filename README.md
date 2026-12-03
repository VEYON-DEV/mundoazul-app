# Mundo Azul - Acompañante de Salud para Personas Mayores

Mundo Azul es una aplicación de celular que acompaña a personas mayores en el cuidado diario de su salud. La
persona tiene un personaje en 3D hecho a su imagen que le habla, conversa con ella y la guía por un mundo de islas
con actividades de ejercicio, medicinas y citas, alimentación, memoria, uso seguro del celular y lectura y
escritura.

## Características

- **Personaje a su imagen**: se arma con 128 piezas propias a partir de una foto de la cara y otra de cuerpo
  entero. Las fotos no se guardan.
- **Conversación por voz**: la persona habla como lo haría con alguien de confianza. El personaje responde con
  su propia voz y puede anotar una medicina o una cita, abrir una actividad o guardar una nota.
- **Mundo de islas**: un mundo 3D de nueve islas, con cielo y luz según la hora de Lima. En lugar de menús, el
  personaje propone el siguiente paso del día.
- **Ejercicios acompañados**: más de 40 movimientos animados. La detección de postura cuenta las repeticiones
  en el propio celular.
- **Cámara y pantalla**: lee una caja de medicina o una receta que la persona le muestra y, en Android, la
  acompaña dentro de otras apps como WhatsApp.
- **Diseño accesible**: botones de 72 y 64 dp, texto de 18 dp o más, tipografía Atkinson Hyperlegible, una sola
  acción principal por pantalla y sin menús desplegables.
- **Hecho para el Perú**: soles, alimentos y platos peruanos, las estafas más comunes en el país y voz en español
  con frases grabadas que funcionan aunque falle la red.

## Requisitos

- Node.js 22.22 (`.nvmrc`) y pnpm 11
- Docker (PostgreSQL 17 con pgvector)
- Para la app: Android 7.0 o superior

## Instalación

1. Clonar el repositorio:

```bash
git clone https://github.com/VEYON-DEV/mundoazul-app.git
cd mundoazul-app
```

2. Instalar dependencias:

```bash
pnpm install
```

3. Configurar variables de entorno:

```bash
cp .env.example .env            # cambia BETTER_AUTH_SECRET por `openssl rand -base64 32`
```

4. Levantar la base de datos, el servidor y la app:

```bash
pnpm dev:db                     # PostgreSQL en localhost:5442
pnpm db:migrate
pnpm dev:api                    # http://localhost:3100/api
pnpm dev:mobile                 # Expo: abre en Android, iOS o web (tecla w)
```

## Uso

La persona instala la app en su celular, crea su personaje y llega a Hoy: el personaje la saluda por su nombre y
le propone el siguiente paso. Toca «Empezar» o lo pide hablando; el personaje camina hasta la actividad y la
explica con voz. Al terminar, celebra, suma Energía Azul y la isla crece.

## Estructura del Proyecto

```
├── apps/
│   ├── mobile/          # Aplicación móvil (Expo 58, React Native 0.88; mundo 3D con Three.js)
│   │   └── modules/     # Módulos nativos de Android en Kotlin (cámara, acompañante, voz, caminata)
│   ├── api/             # Servidor (NestJS 11 sobre Fastify 5, Better Auth, Drizzle ORM)
│   └── ops/             # Consola web de operación (React y Vite)
├── packages/
│   └── shared/          # Reglas y catálogos compartidos por la app y el servidor
├── infra/
│   ├── compose/         # Docker Compose para desarrollo y producción
│   ├── nginx/           # Configuración del servidor web
│   └── postgres/        # Script inicial de la base de datos (pgvector)
├── scripts/             # Herramientas de desarrollo
├── tools/               # Hojas del personaje
└── README.md            # Este archivo
```

## Islas de Mundo Azul

### Valle del Movimiento

- Rutina suave: ejercicios de brazos y cuerpo a su ritmo, sentado o de pie
- Caminata: 10 minutos en casa o afuera, aunque se bloquee la pantalla
- Mi prueba física: equilibrio, caminar 4 metros y levantarse de la silla

### Bosque de la Mente

- Lista del mercado: recordar los productos y luego encontrarlos
- Encuentra las parejas: voltear las tarjetas y juntar las iguales

### Ciudad Digital

- ¿Es una estafa?: reconocer mensajes falsos
- Envía un mensaje y Una foto para tu familia: el personaje acompaña en WhatsApp

### Torre del Tiempo

- Mis medicinas: confirmar que se tomó el medicamento
- Mi agenda: anotar citas, cumpleaños y fechas importantes

### Jardín de la Vida

- Meta de agua: los 8 vasos de agua del día
- Plato saludable: elegir los alimentos que hacen bien

### Reino de las Letras

- Aprender letras: una letra nueva con sus sílabas, palabras y frases
- Escribir con el dedo, Mi nombre, Lee y elige y Completa la palabra

Además, Mi ciudad conecta todas las islas; la Plaza de los Vínculos se abre al avanzar y el Camino de la
Autonomía llegará pronto.

## Límites de Seguridad

- Solo anota las medicinas y citas que la persona indica; nunca sugiere medicinas ni dosis
- El nivel de Mi prueba física se confirma en la consulta médica
- Durante los ejercicios pide una silla firme y detenerse si duele el pecho, hay mareo o falta el aire
- El personaje solo usa las acciones disponibles en cada momento y confirma únicamente lo que realmente se hizo
- Dentro de otras apps señala dónde tocar sin ver contraseñas
- Consentimientos separados y revocables para datos y fotos, según la Ley N.° 29733 de Protección de Datos
  Personales

## Revisiones

```bash
pnpm typecheck
pnpm test --exclude apps/api/test/rls.test.ts   # pruebas locales sin base ni proveedores
```

## Contribuir

No aplica.

## Licencia

Licencia Propietaria Cerrada - Distribución Freemium

## Contacto

Proyecto desarrollado para INNOVACARE - INNOVACIÓN Y CIENCIA AL CUIDADO Y RESPALDO DE LA SOCIEDAD
