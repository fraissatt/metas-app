import 'dotenv/config'
import { defineConfig } from 'prisma/config'

// Prisma 7 no longer reads the connection URL from schema.prisma, nor .env on
// its own (hence dotenv/config, which never overrides a variable already set,
// such as the one dotenv-cli passes for the test database).
// process.env rather than env(): env() throws when the variable is missing,
// and `prisma generate` (postinstall) runs in CI without a database.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  datasource: { url: process.env.DATABASE_URL },
})
