# KrishiHaat Server

Backend API for KrishiHaat, a farm-to-home harvest pre-order platform connecting buyers with verified farmer groups in Bangladesh.

## Live Application

- Frontend: https://krishihaat-client-blush.vercel.app
- Backend API: https://krishihaat-server-ux2l.onrender.com
- Health Check: https://krishihaat-server-ux2l.onrender.com/health

## Technology

- Node.js and Express 5
- TypeScript
- MongoDB and Mongoose
- Better Auth and JWT
- Zod validation
- CORS and dotenv
- SSLCommerz Sandbox integration

## Features

- Buyer, operator and admin authentication
- Role-based API authorization
- Crop management
- Harvest batch creation and management
- Buyer order management
- Payment initiation and validation
- Stock management
- Operator verification and admin management
- Database seeding and admin bootstrap scripts

## Project Structure

- `src/config` — Database and authentication configuration
- `src/middlewares` — Authentication and authorization middleware
- `src/modules/crop` — Crop APIs
- `src/modules/batch` — Harvest batch APIs
- `src/modules/order` — Order APIs
- `src/modules/payment` — Payment APIs
- `src/modules/user` — User APIs
- `src/scripts` — Database seed and admin bootstrap scripts

## Requirements

- Node.js 20 or later
- npm
- MongoDB database

## Installation

```bash
npm install
```

Copy `.env.example` to `.env` and configure the required environment variables.

## Environment Variables

| Variable | Description |
|---|---|
| PORT | Backend server port |
| CLIENT_URL | Frontend application URL |
| MONGODB_URI | MongoDB connection string |
| BETTER_AUTH_URL | Backend authentication URL |
| BETTER_AUTH_SECRET | Authentication secret |
| SSLCOMMERZ_STORE_ID | SSLCommerz sandbox store ID |
| SSLCOMMERZ_STORE_PASSWORD | SSLCommerz sandbox password |
| SSLCOMMERZ_IS_LIVE | Payment environment setting |

## Available Scripts

```bash
npm run dev
npm run build
npm start
npm run seed
npm run admin:bootstrap
```

## Payment Configuration

Configure SSLCommerz sandbox credentials in the backend environment before testing payment integration. Never expose payment credentials in frontend code.

## Security

- Keep `.env` out of Git.
- Store production secrets in deployment environment variables.
- Do not expose authentication or payment secrets publicly.

## GitHub Repository

https://github.com/arafat11223/krishihaat-server

## Deployment

https://krishihaat-server-ux2l.onrender.com