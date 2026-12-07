# ACL Academy Portal

Admin and student portal for ACL Academy. Next.js 15 (App Router), TypeScript, Tailwind CSS v4, lucide-react, PostgreSQL (from Phase 1).

Requirements and plan: [docs/SPEC.md](docs/SPEC.md). Developer notes: [CLAUDE.md](CLAUDE.md). Environments and deployment: [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Getting started

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. In Phase 0 the home page links to the admin shell, the student shell, the public registration shell and the UI kit (`/admin/ui-kit`).

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

CI runs all four on every pull request.
