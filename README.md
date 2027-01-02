# KrishiHaat Server

Backend REST API for the KrishiHaat farm-to-home harvest pre-order platform.

## Live API
https://krishihaat-server-ux2l.onrender.com

## Technology
- Node.js and Express
- TypeScript
- MongoDB and Mongoose
- Better Auth and JWT
- SSLCommerz payment gateway

## Features

### Authentication and Authorization
- JWT token verification.
- Role-based access for buyers, operators and admins.
- Operator verification middleware.

### Harvest Batches
- Create, update and manage batches.
- Search, filter, sort and paginate batches.
- Retrieve batch details and operator information.
- Validate harvest availability and minimum order quantity.

### Orders
- Create buyer pre-orders.
- Retrieve buyer order history.
- Filter orders by status.
- Retrieve orders belonging to an operator's batches.

### Payments
- SSLCommerz sandbox payment initiation.
- Payment success, failure and cancellation callbacks.
- Transaction validation before confirming payment.
- Payment history for buyers.
- Atomic stock updates to prevent overselling.

### Admin
- Dashboard statistics and revenue aggregation.
- Manage users and operator verification.
- Crop management.
- All-batch listing and filtering.
- Payment transaction listing and status filtering.

### Harvest Assistant
- Database-powered assistant for crop and batch information.
- Provides available crop and harvest batch information.

## Project Structure
- `src/config` - Database and application configuration.
- `src/middlewares` - Authentication and authorization.
- `src/modules/admin` - Admin APIs.
- `src/modules/ai` - Harvest assistant.
- `src/modules/batch` - Harvest batch APIs.
- `src/modules/crop` - Crop management.
- `src/modules/order` - Order management.
- `src/modules/payment` - Payment processing.
- `src/scripts` - Administrative and seed scripts.

## Requirements
- Node.js 20 or later
- npm
- MongoDB database

## Installation
Run `npm install`.

Create `.env` using `.env.example` and configure the required environment variables.

## Environment Variables
- `PORT`
- `CLIENT_URL`
- `MONGODB_URI`
- `BETTER_AUTH_URL`
- `BETTER_AUTH_SECRET`
- `SSLCOMMERZ_STORE_ID`
- `SSLCOMMERZ_STORE_PASSWORD`
- `SSLCOMMERZ_IS_LIVE`

Keep all credentials private. Use sandbox mode for payment testing.

## Development
Run `npm run dev`.

## Build
Run `npm run build`.

## Production
Run `npm start`.

## Admin Bootstrap
Run `npm run admin:bootstrap`.

## Seed
Run `npm run seed` only when database seeding is intended.

## Testing Note
An automated test suite is not currently configured. The `npm test` script is a placeholder.

## GitHub
https://github.com/arafat11223/krishihaat-server

## Frontend
https://krishihaat-client-blush.vercel.app