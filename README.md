# KrishiHaat Server

Backend API for a farm-to-home harvest pre-order platform in Bangladesh.

## Technology
- Node.js, Express 5 and TypeScript
- MongoDB and Mongoose
- Better Auth and JWT
- Zod validation
- SSLCommerz Sandbox

## Features
- Buyer, operator and admin authentication
- Crop and harvest batch management
- Buyer order management
- Payment initiation and validation
- Stock management and payment recovery
- Database seed and admin bootstrap

## Project Structure
- src/config: Database and authentication
- src/middlewares: Authentication middleware
- src/modules/crop: Crop APIs
- src/modules/batch: Batch APIs
- src/modules/order: Order APIs
- src/modules/payment: Payment APIs
- src/modules/user: User APIs
- src/scripts: Database scripts

## Setup

npm install

Copy .env.example to .env and configure the required variables.

## Development

npm run dev

## Build

npm run build

## Production

npm start

## Deployment

https://krishihaat-server-ux2l.onrender.com

Configure all production secrets in Render Environment Variables.
Never commit .env or production credentials.