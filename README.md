# Campus Aid Clinic Management System

**Live application:** https://campus-aid-clinic-management-system.vercel.app

A Vite and React web application for campus clinic workflows, including student, nurse, doctor, pharmacy, laboratory, receptionist, counselor, and administrator experiences.

## Requirements

- Node.js 20 or newer
- npm
- Firebase project configuration for the services you enable

## Local development

1. Copy `.env.example` to `.env.local` and fill in the values required for your environment.
2. Install dependencies with `npm ci`.
3. Run `npm run dev` for the web app. Run `npm run dev:with-proxy` to also start the local AI proxy.

## Build and checks

- `npm run build` creates the production site in `dist/`.
- `npm run lint` runs ESLint.

## Deployment

Production: https://campus-aid-clinic-management-system.vercel.app

The main web app is configured for Vercel in `vercel.json`. Configure production environment variables in the Vercel project settings; do not commit `.env` files, service-account JSON, API keys, or user exports. The AI proxy has its own configuration under `proxy-server/` and requires `NVIDIA_API_KEY` to be set in its deployment environment.

## Security

- Keep Firebase service-account credentials and API keys out of Git and deployment source bundles.
- Use `.env.example` only as a placeholder template; provide real values through local ignored environment files or hosting-provider settings.
- Administrative scripts in `scripts/` are for controlled maintenance and require appropriate credentials.
