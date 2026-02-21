# BlackRock Self-Saving Retirement System

Automated retirement savings API through expense-based micro-investments. The system rounds up expenses to the nearest 100, applies temporal investment rules (q/p/k periods), calculates compound interest returns across NPS and Index Fund vehicles, and provides inflation-adjusted projections with tax benefit calculations.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────┐
│                        Client (curl / UI)                       │
└──────────────────────────────┬──────────────────────────────────┘
                               │ HTTP Request
                               ▼
┌─────────────────────────────────────────────────────────────────┐
│                     Express Middleware Stack                     │
│  ┌──────────┐  ┌────────────┐  ┌──────────┐  ┌──────────────┐  │
│  │  Helmet   │→│ JSON Parser │→│  Logger  │→│ Route Match   │  │
│  │ (security)│  │ (50mb limit)│  │(timing) │  │              │  │
│  └──────────┘  └────────────┘  └──────────┘  └──────┬───────┘  │
└─────────────────────────────────────────────────────┬───────────┘
                                                      │
                    ┌─────────────────────────────────┼────────────┐
                    │           Route Handlers         │            │
                    │  ┌──────────────────────────────┐│            │
                    │  │ :parse  :validator  :filter  ││            │
                    │  │ :nps    :index     :compare  ││            │
                    │  │ /performance       /health   ││            │
                    │  └──────────┬───────────────────┘│            │
                    └─────────────┼────────────────────┘            │
                                  │                                 │
          ┌───────────────────────┼───────────────────────┐        │
          ▼                       ▼                       ▼        │
┌──────────────────┐ ┌──────────────────┐ ┌──────────────────┐     │
│  Transaction     │ │    Period        │ │   Investment     │     │
│  Service         │ │    Service       │ │   Service        │     │
│                  │ │                  │ │                  │     │
│ • ceiling calc   │ │ • q period rules │ │ • compound       │     │
│ • duplicate      │ │ • p period rules │ │   interest       │     │
│   detection      │ │ • k grouping     │ │ • inflation adj  │     │
│ • expense parse  │ │ • binary search  │ │ • NPS / Index    │     │
└──────────────────┘ └──────────────────┘ └────────┬─────────┘     │
                                                   │               │
                                          ┌────────▼─────────┐     │
                                          │   Tax Service    │     │
                                          │                  │     │
                                          │ • slab calc      │     │
                                          │ • NPS tax benefit│     │
                                          └──────────────────┘     │
                                                                   │
                                          ┌────────────────────┐   │
                                          │ Validation Service │◄──┘
                                          │                    │
                                          │ • date format      │
                                          │ • numeric checks   │
                                          │ • period structure  │
                                          └────────────────────┘
```

## Transaction Processing Pipeline

```
  Expense: ₹375                     Expense: ₹620
      │                                  │
      ▼                                  ▼
┌─────────────┐                   ┌─────────────┐
│ Ceiling     │                   │ Ceiling     │
│ ⌈375/100⌉  │                   │ ⌈620/100⌉  │
│ = ₹400     │                   │ = ₹700     │
└──────┬──────┘                   └──────┬──────┘
       │                                 │
       ▼                                 ▼
┌─────────────┐                   ┌─────────────┐
│ Remanent    │                   │ Remanent    │
│ 400 - 375   │                   │ 700 - 620   │
│ = ₹25       │                   │ = ₹80       │
└──────┬──────┘                   └──────┬──────┘
       │                                 │
       ▼                                 ▼
┌─────────────────────────────────────────────┐
│           Period Rules (q → p)              │
│                                             │
│  q period match? ──YES──▶ remanent = fixed  │
│       │                                     │
│      NO                                     │
│       │                                     │
│       ▼                                     │
│  p period match? ──YES──▶ remanent += extra │
│       │                                     │
│      NO → keep original remanent            │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────┐
│     k Period Grouping (Binary Search)       │
│                                             │
│  k1: [Jan─────────────Dec]  amount = ₹145  │
│  k2: [Mar────────Nov]       amount = ₹75   │
│                                             │
│  Transactions sorted → prefix sum →         │
│  binary search per k range                  │
└──────────────────────┬──────────────────────┘
                       │
                       ▼
              Savings by Dates
```

## Investment Return Calculation

```
                    Savings Amount (per k period)
                              │
                ┌─────────────┴──────────────┐
                ▼                             ▼
       ┌────────────────┐           ┌────────────────┐
       │      NPS       │           │   Index Fund   │
       │   Rate: 7.11%  │           │  Rate: 14.49%  │
       └───────┬────────┘           └───────┬────────┘
               │                            │
               ▼                            ▼
       ┌────────────────┐           ┌────────────────┐
       │ Investment     │           │ Investment     │
       │ Years          │           │ Years          │
       │                │           │                │
       │ age < 60:      │           │ age < 60:      │
       │   60 - age     │           │   60 - age     │
       │ age >= 60:     │           │ age >= 60:     │
       │   5 (minimum)  │           │   5 (minimum)  │
       └───────┬────────┘           └───────┬────────┘
               │                            │
               ▼                            ▼
       ┌────────────────┐           ┌────────────────┐
       │ Compound       │           │ Compound       │
       │ Interest       │           │ Interest       │
       │                │           │                │
       │ P × (1+r)^n    │           │ P × (1+r)^n    │
       └───────┬────────┘           └───────┬────────┘
               │                            │
               ▼                            ▼
       ┌────────────────┐           ┌────────────────┐
       │ Inflation      │           │ Inflation      │
       │ Adjustment     │           │ Adjustment     │
       │                │           │                │
       │ FV / (1+i)^n   │           │ FV / (1+i)^n   │
       └───────┬────────┘           └───────┬────────┘
               │                            │
               ▼                            ▼
       ┌────────────────┐           ┌────────────────┐
       │ Tax Benefit    │           │ No Tax         │
       │                │           │ Benefit        │
       │ Deduction =    │           │                │
       │ min(invested,  │           │ taxBenefit = 0 │
       │  10% income,   │           │                │
       │  ₹2,00,000)    │           │                │
       └───────┬────────┘           └───────┬────────┘
               │                            │
               ▼                            ▼
       ┌─────────────────────────────────────────┐
       │         /returns:compare                │
       │                                         │
       │  NPS total  vs  Index total             │
       │  (profit + taxBenefit) vs (profit)      │
       │                                         │
       │  recommendation: higher wins            │
       └─────────────────────────────────────────┘
```

## Request Flow Example

```
POST /returns:nps
         │
         ▼
┌─────────────────┐    ┌─────────────────┐
│ Input Validation │──▶│ Return 400 if   │
│                  │ ✗ │ invalid fields   │
│ • age > 0?      │    └─────────────────┘
│ • wage > 0?     │
│ • dates valid?  │
│ • amounts numeric│
└────────┬────────┘
         │ ✓
         ▼
┌─────────────────┐
│ Filter Negatives │──▶ removed (amount < 0)
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Remove Duplicates│──▶ removed (same date + amount)
│ (keep first)     │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ For each valid   │
│ transaction:     │
│                  │
│ ceiling = ⌈amt/100⌉×100
│ remanent = ceiling - amt
│ apply q rules    │
│ apply p rules    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Group by k       │
│ periods          │
│ (binary search)  │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Per k group:     │
│ • compound       │
│   interest       │
│ • inflation adj  │
│ • tax benefit    │
└────────┬────────┘
         │
         ▼
┌─────────────────┐
│ Response JSON    │
│                  │
│ totalTxnAmount   │
│ totalCeiling     │
│ savingsByDates[] │
└─────────────────┘
```

## Tech Stack

- **Runtime**: Node.js 20
- **Framework**: Express.js
- **Security**: Helmet.js (security headers)
- **Testing**: Node.js built-in test runner (`node:test`)
- **Container**: Docker (Alpine-based, non-root)

## Project Structure

```
blackrock/
├── Dockerfile
├── .dockerignore
├── package.json
├── README.md
├── DESIGN.md
├── src/
│   ├── index.js                        # Server entry point (port 5477), graceful shutdown
│   ├── app.js                          # Express app, middleware, route mounting
│   ├── routes/
│   │   └── handlers.js                 # All endpoint handlers
│   └── services/
│       ├── transactionService.js       # Ceiling/remanent calculation, duplicate detection
│       ├── periodService.js            # q, p, k period processing (binary search optimized)
│       ├── investmentService.js        # Compound interest, inflation adjustment
│       ├── taxService.js               # Tax slab calculation, NPS benefit
│       └── validationService.js        # Input validation (dates, numbers, periods)
└── test/
    ├── services.test.js                # Unit tests for all service functions
    ├── parse.test.js                   # /transactions:parse endpoint tests
    ├── validator.test.js               # /transactions:validator endpoint tests
    ├── filter.test.js                  # /transactions:filter endpoint tests
    ├── returns.test.js                 # /returns:nps and /returns:index tests
    ├── performance.test.js             # /performance endpoint tests
    ├── validation.test.js              # Input validation and large input tests
    └── production.test.js              # Health, security, error handling, compare tests
```

## Quick Start

### Local Development

```bash
npm install

npm start

npm test
```

### Docker

```bash
docker build -t blk-hacking-ind-amit-anand .

docker run -d -p 5477:5477 blk-hacking-ind-amit-anand

curl http://localhost:5477/blackrock/challenge/v1/health
```

## API Endpoints

All endpoints are under the base path `/blackrock/challenge/v1`.

| # | Method | Endpoint | Description |
|---|--------|----------|-------------|
| 1 | POST | `/transactions:parse` | Parse expenses into transactions with ceiling/remanent |
| 2 | POST | `/transactions:validator` | Validate transactions (negative amount check) |
| 3 | POST | `/transactions:filter` | Apply q/p/k period rules, detect duplicates |
| 4 | POST | `/returns:nps` | Calculate NPS returns (7.11% annual) with tax benefit |
| 5 | POST | `/returns:index` | Calculate Index Fund returns (14.49% annual, NIFTY 50) |
| 6 | POST | `/returns:compare` | NPS vs Index side-by-side comparison with recommendation |
| 7 | GET | `/performance` | System uptime, memory usage, thread count |
| 8 | GET | `/health` | Health check with uptime and timestamp |

### Example: Calculate NPS Returns

```bash
curl -X POST http://localhost:5477/blackrock/challenge/v1/returns:nps \
  -H "Content-Type: application/json" \
  -d '{
    "age": 29,
    "wage": 50000,
    "inflation": 5.5,
    "q": [{"fixed": 0, "start": "2023-07-01 00:00:00", "end": "2023-07-31 23:59:59"}],
    "p": [{"extra": 25, "start": "2023-10-01 08:00:00", "end": "2023-12-31 19:59:59"}],
    "k": [
      {"start": "2023-01-01 00:00:00", "end": "2023-12-31 23:59:59"},
      {"start": "2023-03-01 00:00:00", "end": "2023-11-31 23:59:59"}
    ],
    "transactions": [
      {"date": "2023-02-28 15:49:20", "amount": 375},
      {"date": "2023-07-01 21:59:00", "amount": 620},
      {"date": "2023-10-12 20:15:30", "amount": 250},
      {"date": "2023-12-17 08:09:45", "amount": 480},
      {"date": "2023-12-17 08:09:45", "amount": -10}
    ]
  }'
```

### Example: Compare NPS vs Index Fund

```bash
curl -X POST http://localhost:5477/blackrock/challenge/v1/returns:compare \
  -H "Content-Type: application/json" \
  -d '{
    "age": 29,
    "wage": 50000,
    "inflation": 5.5,
    "q": [],
    "p": [],
    "k": [{"start": "2023-01-01 00:00:00", "end": "2023-12-31 23:59:59"}],
    "transactions": [
      {"date": "2023-06-15 12:00:00", "amount": 250}
    ]
  }'
```

## Testing

```bash
npm test
```

95 tests across 30 suites covering:

- **Unit tests** — ceiling calculation, duplicate detection, period logic, tax slabs, compound interest, inflation adjustment
- **Integration tests** — all endpoint request/response validation
- **Validation tests** — malformed dates, missing fields, wrong types, invalid periods
- **Large input tests** — 10,000 transactions processed within performance thresholds
- **Production tests** — health check, security headers, error handling, compare endpoint

## Production Features

- **Helmet** — security headers (X-Content-Type-Options, X-Frame-Options, etc.)
- **Global error handler** — catches unhandled errors, returns 400 for malformed JSON, 500 for unexpected failures
- **Health check endpoint** — `/health` returns status, uptime, and timestamp
- **Graceful shutdown** — handles SIGTERM/SIGINT with 10s drain timeout
- **Request logging** — logs method, path, status code, and response time for every request
- **Input validation** — validates date formats, numeric types, required fields, period structures
- **Docker hardening** — non-root user, `npm ci`, HEALTHCHECK directive

## Performance Optimizations

- **Binary search** for k-period grouping — reduces O(n*k) to O(n*log(n) + k*log(n))
- **Prefix sum array** for efficient range-sum queries across sorted transactions
- **Handles up to 10^6 transactions** within acceptable response times

## Dependencies

- **express** `^4.21.0` — HTTP server framework
- **helmet** `^8.1.0` — security headers middleware
- **Node.js** `>=18` — required for built-in test runner (`node:test`)

No database or external services required. The API is fully stateless.
