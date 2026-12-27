# tomato-backend
#  Tomato Backend

Tomato is a restaurant food ordering and delivery backend built using Node.js, Express, TypeScript, and PostgreSQL.

The main goal of this project is to manage the complete order delivery process, starting from placing an order to assigning a delivery rider and tracking the order status.

I built this project to understand how real-world backend systems work, especially how different services communicate and handle orders, payments, riders, and delivery updates.

##  Features

- **User Authentication:** Secure login and registration with role-based access for customers, restaurants, and riders.
- **Order Management:** Create orders, manage order status, and handle order cancellations.
- **Restaurant Management:** Allow restaurants to manage and update customer orders.
- **Rider Management:** Manage rider profiles, availability, and live location updates.
- **Automatic Rider Assignment:** Find nearby available riders and send delivery offers.
- **Order Tracking:** Track order status and receive real-time updates using Server-Sent Events (SSE).
- **Payment Webhooks:** Handle payment updates securely and prevent duplicate webhook processing.
- **Background Jobs:** Use BullMQ and Redis to process delivery assignments in the background.
- **Support System:** Provide responses to common customer queries.
- **API Documentation:** Explore and test APIs using Swagger UI.

## Tech Stack

| Technology | Purpose |
|---|---|
| Node.js | Backend runtime |
| Express.js | API development |
| TypeScript | Type-safe development |
| PostgreSQL | Database |
| Prisma ORM | Database management |
| Redis | Caching and location management |
| BullMQ | Background job processing |
| JWT | Authentication |
| Swagger | API documentation |

##  Project Structure

```text
Backend/
├── prisma/             # Database schema and migrations
├── scripts/            # Utility scripts
├── src/
│   ├── config/         # Database, Redis and Swagger configuration
│   ├── middleware/     # Authentication, roles and error handling
│   ├── module/
│   │   ├── auth/
│   │   ├── orders/
│   │   ├── restaurant/
│   │   ├── riders/
│   │   ├── dispatch/
│   │   ├── payments/
│   │   ├── tracking/
│   │   └── support/
│   ├── queues/         # Background job queues
│   ├── services/       # Common services
│   ├── utils/          # Helper functions
│   ├── app.ts
│   └── server.ts
├── tests/              # Test files
├── .env                # Environment variables (not committed)
├── package.json
└── tsconfig.json
```

##  Getting Started

Follow these steps to run the project locally.

### 1. Clone the repository

```bash
git clone https://github.com/Vandu01/tomato-backend.git
cd tomato-backend
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root and add the required configuration.

```env
PORT=5000
DATABASE_URL="your_postgresql_connection_string"
REDIS_URL="your_redis_connection_string"
JWT_SECRET="your_jwt_secret"
```

Add any other environment variables required by the project.

### 4. Set up the database

```bash
npx prisma migrate deploy
npx prisma generate
```

### 5. Start the development server

```bash
npm run dev
```

The server will start at:

`http://localhost:5000`

##  API Documentation

Once the server is running, open:

`http://localhost:5000/docs`

You can explore the available API endpoints and test them using Swagger UI.

## Type Checking and Build

To check TypeScript errors:

```bash
npx tsc --noEmit
```

To build the project:

```bash
npm run build
```

##  What I Learned

While working on this project, I got practical experience with:

- Building REST APIs using Express and TypeScript.
- Designing database models and relationships using Prisma.
- Working with PostgreSQL and Redis.
- Implementing authentication and role-based access.
- Handling background jobs and asynchronous processing.
- Managing rider assignments and delivery workflows.
- Implementing real-time order tracking.
- Handling errors, API validation, and payment webhooks.

---

**Tomato Backend** – A project focused on building a practical restaurant ordering and delivery system.
