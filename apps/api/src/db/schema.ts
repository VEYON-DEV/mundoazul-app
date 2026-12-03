import { sql } from 'drizzle-orm';
import { boolean, date, index, integer, jsonb, pgTable, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';
import type { ActivityId, AvatarConfig, IslandId } from '@mundoazul/shared';

const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp('updated_at', { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

/* ---------- Tablas de Better Auth (núcleo + plugin de teléfono) ---------- */

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  /** Correo temporal que Better Auth exige; la persona entra solo con su celular. */
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').notNull().default(false),
  image: text('image'),
  phoneNumber: text('phone_number').unique(),
  phoneNumberVerified: boolean('phone_number_verified'),
  /** Cuenta creada al abrir la app, sin número todavía (plugin anónimo). */
  isAnonymous: boolean('is_anonymous').default(false),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('session_user_id_idx').on(t.userId)],
);

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('account_user_id_idx').on(t.userId)],
);

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
);

/* ---------- MundoAzul ---------- */

export const profiles = pgTable('profiles', {
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  /** Cómo quiere que Pico le llame. */
  nickname: text('nickname'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Solo la lista de piezas. Nunca se guarda una foto. */
export const avatars = pgTable('avatars', {
  revision: integer('revision').notNull().default(1),
  userId: text('user_id')
    .primaryKey()
    .references(() => user.id, { onDelete: 'cascade' }),
  config: jsonb('config').$type<AvatarConfig>().notNull(),
  /** "manual" o "fotos" (cuando la IA propuso las piezas). */
  source: text('source').notNull().default('manual'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Registro histórico: cada aceptación o retiro es una fila nueva. */
export const consents = pgTable(
  'consents',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    version: text('version').notNull(),
    accepted: boolean('accepted').notNull(),
    channel: text('channel').notNull().default('app'),
    createdAt: createdAt(),
  },
  (t) => [index('consents_user_kind_idx').on(t.userId, t.kind, t.createdAt)],
);

/* ---------- Juego: evaluación, actividades, agenda y tienda ----------
 * Todas estas tablas tienen Row Level Security: la API las usa con el rol
 * mundoazul_app y app.user_id de la persona (ver db/as-user.ts y la migración
 * 0003). Los días se guardan en hora de Lima.
 */

const userRef = () =>
  text('user_id')
    .notNull()
    .references(() => user.id, { onDelete: 'cascade' });

/** Evaluación inicial (sección 20) y la ruta personalizada que sale de ella. */
export const assessments = pgTable('assessments', {
  userId: userRef().primaryKey(),
  lastOperationId: uuid('last_operation_id'),
  answers: jsonb('answers').$type<Record<string, string>>().notNull(),
  interests: jsonb('interests').$type<string[]>().notNull(),
  music: jsonb('music').$type<string[]>().notNull(),
  goals: jsonb('goals').$type<string[]>().notNull(),
  route: jsonb('route').$type<IslandId[]>().notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

/** Cada actividad terminada. counted=false cuando ya pasó el máximo del día (no suma). */
export const activityLog = pgTable(
  'activity_log',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: userRef(),
    activityId: text('activity_id').notNull(),
    island: text('island').$type<IslandId>().notNull(),
    day: date('day').notNull(),
    energy: smallint('energy').notNull(),
    credits: smallint('credits').notNull(),
    score: smallint('score'),
    data: jsonb('data').$type<Record<string, string | number | boolean>>(),
    counted: boolean('counted').notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('activity_log_user_day_idx').on(t.userId, t.day), index('activity_log_user_activity_idx').on(t.userId, t.activityId, t.day)],
);

/** Resumen por persona, para leer el progreso de un vistazo (se actualiza al completar). */
export const stats = pgTable('stats', {
  userId: userRef().primaryKey(),
  /** Energía Azul por isla. */
  energy: jsonb('energy').$type<Partial<Record<IslandId, number>>>().notNull().default({}),
  credits: integer('credits').notNull().default(0),
  streak: smallint('streak').notNull().default(0),
  lastDay: date('last_day'),
  updatedAt: updatedAt(),
});

/** Bonos ya cobrados: "dia:2026-10-20", "mision:semana-activa:2026-10-19", "logro:yo-puedo". */
export const rewards = pgTable(
  'rewards',
  {
    userId: userRef(),
    key: text('key').notNull(),
    credits: integer('credits').notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.key] })],
);

/**
 * Misiones que crea tu personaje (herramienta crear_mision) cuando la persona acepta. Se cumplen
 * solas con actividades contadas antes de due_at y acreditan una vez credits (premio ia:<id>).
 */
export const avatarMissions = pgTable(
  'avatar_missions',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: userRef(),
    number: integer('number').notNull(),
    operation: uuid('operation').notNull(),
    title: text('title').notNull(),
    island: text('island').$type<IslandId>().notNull(),
    activities: text('activities').array().$type<ActivityId[]>().notNull(),
    /** actividad: se cumple sola con la app; charla: la da por cumplida tu personaje (task dice qué conversar). */
    kind: text('kind').$type<'actividad' | 'charla'>().notNull().default('actividad'),
    task: text('task'),
    count: text('count').$type<'dias' | 'veces'>().notNull(),
    target: smallint('target').notNull(),
    credits: integer('credits').notNull(),
    dueAt: timestamp('due_at', { withTimezone: true }).notNull(),
    state: text('state').$type<'active' | 'completed' | 'cancelled'>().notNull().default('active'),
    createdAt: createdAt(),
    completedAt: timestamp('completed_at', { withTimezone: true }),
  },
  (t) => [index('avatar_missions_user_state_idx').on(t.userId, t.state, t.dueAt)],
);

/** El token de Firebase de cada celular con sesión; recibe los avisos de esa persona (migración 0038). */
export const pushDevices = pgTable(
  'push_devices',
  {
    token: text('token').primaryKey(),
    userId: userRef(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index('push_devices_user_idx').on(t.userId)],
);

/** Avisos que programa tu personaje (programar_aviso): una vez o cada día, a la hora de Lima pedida. */
export const avatarNotices = pgTable(
  'avatar_notices',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: userRef(),
    number: integer('number').notNull(),
    operation: uuid('operation').notNull(),
    text: text('text').notNull(),
    open: text('open').notNull().default('casa'),
    nextAt: timestamp('next_at', { withTimezone: true }).notNull(),
    daily: boolean('daily').notNull().default(false),
    state: text('state').$type<'pending' | 'sent' | 'missed' | 'cancelled'>().notNull().default('pending'),
    sendingAt: timestamp('sending_at', { withTimezone: true }),
    lastSentAt: timestamp('last_sent_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
);

/** Contadores del día: vasos de agua, minutos caminados. */
export const dayCounters = pgTable(
  'day_counters',
  {
    userId: userRef(),
    day: date('day').notNull(),
    key: text('key').notNull(),
    value: smallint('value').notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.day, t.key] })],
);

/** Agenda de la Torre del Tiempo: medicinas (con horas), citas y fechas especiales. */
export const reminders = pgTable(
  'reminders',
  {
    id: uuid('id').primaryKey().default(sql`gen_random_uuid()`),
    userId: userRef(),
    kind: text('kind').$type<'medicina' | 'cita' | 'fecha'>().notNull(),
    title: text('title').notNull(),
    times: jsonb('times').$type<string[]>(),
    date: date('date'),
    time: text('time'),
    notes: text('notes'),
    createdAt: createdAt(),
  },
  (t) => [index('reminders_user_idx').on(t.userId)],
);

/** Lo que compró en la tienda (cada cosa una sola vez). */
export const purchases = pgTable(
  'purchases',
  {
    userId: userRef(),
    itemId: text('item_id').notNull(),
    price: smallint('price').notNull(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.itemId] })],
);

export const schema = {
  user,
  session,
  account,
  verification,
  profiles,
  avatars,
  consents,
  assessments,
  activityLog,
  stats,
  rewards,
  dayCounters,
  reminders,
  purchases,
  avatarMissions,
};
