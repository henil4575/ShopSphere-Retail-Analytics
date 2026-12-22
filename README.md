# ShopSphere

An online grocery store: a storefront people can shop in, and a back office the store can run on.

![The ShopSphere home page, with fruit tumbling past the headline](docs/shop.jpg)

**For shoppers:** seven aisles and 47 products, search, filters, recipes that fill the basket, delivery windows with real capacity, checkout, live order tracking, refunds, saved products and one-tap reorders.

**For the store:** sales charts, a packing list for each order, van loads, refunds, stock counts, products with photo upload, customer access and a spreadsheet export.

![The store dashboard, with orders to pack, the next vans and sales](docs/dashboard.jpg)

Built with React 19, Tailwind CSS 4, Express 5, MongoDB and Stripe.

## Run it

You need [Node.js 22 or newer](https://nodejs.org).

```sh
npm install
npm run dev
```

Open <http://localhost:5173>. With nothing set up, it starts a temporary database, fills it with a demo shop and takes practice payments. The first start downloads MongoDB, so give it a minute. The temporary database is emptied when you stop.

| Sign in as | Email | Password |
| --- | --- | --- |
| The store | `admin@shopsphere.example` | `shopsphere-demo` |
| A shopper | `casey@shopsphere.example` | `shopsphere-demo` |

Or with Docker, keeping its data between runs, on <http://localhost:8080>:

```sh
docker compose up --build
```

## Settings

Copy `.env.example` to `.env`. Every setting is explained there and all of them are optional on your own machine. A production server refuses to start without a database and its own sign-in secrets, and refuses live Stripe keys unless you say so.

### Taking Stripe test payments

1. Put your test keys from <https://dashboard.stripe.com/test/apikeys> in `.env` as `STRIPE_SECRET_KEY` and `STRIPE_PUBLISHABLE_KEY`.
2. Install the [Stripe CLI](https://docs.stripe.com/stripe-cli) and run `stripe listen --forward-to localhost:4000/api/webhooks/stripe`. Put the `whsec_…` value it prints in `STRIPE_WEBHOOK_SECRET`.
3. Restart. The practice card form is replaced by Stripe's own.

`npm run payments:check` puts 120 orders through checkout, with declined cards, partial refunds and cancellations, and checks that the money adds up. It uses practice payments until the keys are set, then Stripe's test mode.

## Commands

| | |
| --- | --- |
| `npm run dev` | API on port 4000 and the site on 5173, both reloading as you edit |
| `npm test` | API tests against a real MongoDB, and client unit tests |
| `npm run e2e` | Playwright buys groceries and runs the store, on desktop and phone sizes, with accessibility checks. Run `npx playwright install chromium` once first |
| `npm run payments:check` | The 120-order payments run |
| `npm run lint` | ESLint |
| `npm run build` | Builds the site into `client/dist` |
| `npm run seed` | Fills the database in `MONGODB_URI` with the demo shop. Refuses if it already holds orders |

## How it fits together

```
client/   React storefront and dashboard
  src/pages/        what shoppers see
  src/admin/        what the store sees, downloaded only by admins
  src/components/   shelves, price tickets, basket, the tumbling fruit
server/   Express API
  src/routes/       checks the request, calls a service, shapes the answer
  src/services/     checkout, payments, orders, slots, sales figures
  src/payments/     Stripe, and a stand-in that behaves the same without keys
  src/models/       the six collections
e2e/      browser tests
tools/photos/       the Blender scenes the product photos are rendered from
```

### Data

| Collection | Holds | Points to |
| --- | --- | --- |
| `users` | People, their role, addresses, saved products and signed-in devices | products |
| `categories` | The aisles | |
| `products` | What is on the shelf: price, pack size, stock, season, allergens | categories |
| `carts` | One basket for each signed-in shopper | users, products |
| `orders` | What was bought at what price, the delivery window and every status change | users, products |
| `payments` | One for each order: the Stripe payment, its refunds and the webhook events already handled | orders, users |

Orders copy the product's name and price, so an old receipt never changes. Everything else is stored once and referenced.

### Signing in

A 15-minute access token lives in memory and a 30-day refresh token in an `HttpOnly` cookie. The refresh token changes every time it is used, and only its hash is stored. If an old one turns up again, that device is signed out. The role is read from the database on every admin request, so taking access away works at once.

### Paying

1. Checkout prices the basket from the database, holds the stock for 30 minutes and creates a Stripe payment, all or nothing.
2. The card goes from the browser straight to Stripe.
3. Only a signed webhook can mark an order as paid. Each event is applied once, however many times it arrives, and the amount has to match.
4. Unpaid orders give their stock back. If a payment lands after that, it is refunded.
5. Refunds go through the same path: asked for from the dashboard, settled by webhook.

## Tests and deploying

Every pull request and every push to `main` runs the linter, the API and unit tests, the browser tests and a full start in Docker (`.github/workflows/ci.yml`).

Deploying is written but switched off, so nothing goes public by accident. When you have a host, add its deploy hook as the secret `DEPLOY_HOOK_URL` and set the repository variable `DEPLOY_ENABLED` to `true`. After that, a push to `main` that passes everything builds both images, stores them in GitHub's registry and tells the host to pull them.

## Good to know

- The brand, products, prices and recipes are made up. The photos are 3D renders made for this project, so there is nothing to license.
- Prices are in US dollars and no sales tax is worked out. Grocery tax rules differ by state, so this needs a decision before real sales.
- The store sends no email. Order updates show on the order page.
- Uploaded photos are kept on the server's disk. A host that wipes its disk on each deploy needs a volume, or object storage.
