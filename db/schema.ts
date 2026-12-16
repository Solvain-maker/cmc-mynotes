import { boolean, doublePrecision, integer, pgTable, serial, text } from 'drizzle-orm/pg-core'

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  nom: text('nom').notNull(),
  groupe: text('groupe').default(''),
  password: text('password').notNull(),
  role: text('role').notNull().default('stagiaire'),
  mustChangePassword: boolean('must_change_password').notNull().default(false),
})

export const modules = pgTable('modules', {
  id: serial('id').primaryKey(),
  nom: text('nom').notNull().unique(),
  coef: doublePrecision('coef').notNull().default(1),
})

export const notes = pgTable('notes', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
  moduleId: integer('module_id').notNull().references(() => modules.id, { onDelete: 'cascade' }),
  typeExam: text('type_exam').notNull().default('Contrôle continu'),
  note: doublePrecision('note').notNull(),
  remarque: text('remarque').default(''),
  dateExam: text('date_exam').default(''),
})
